package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

// shardSize is how many games go in one file. Games in a shard are compressed together,
// and a shard never changes once written, so git keeps only one copy of each.
const shardSize = 100

// shard holds many games with their key presses pulled out into columns, which
// compresses to about a fifth of the separate files.
type shard struct {
	Files  []string `json:"files"`
	Games  []any    `json:"games"`  // each list of events replaced by its rarer events
	Counts []int    `json:"counts"` // key presses in each list, in reading order
	Frames []int64  `json:"frames"` // since the key press before
	Keys   text     `json:"keys"`   // one letter each, upper case when let go
	Tenths text     `json:"tenths"` // of a frame, one digit each
}

// text is written as a string rather than as numbers.
type text []byte

func (t text) MarshalText() ([]byte, error)  { return t, nil }
func (t *text) UnmarshalText(b []byte) error { *t = slices.Clone(b); return nil }

var keyLetters = map[string]byte{
	"moveLeft": 'l', "moveRight": 'r', "softDrop": 'd', "hardDrop": 'h', "rotateCW": 'c',
	"rotateCCW": 'w', "rotate180": 'f', "hold": 'o', "retry": 't', "exit": 'e',
}

// pack moves games that are not in the archive yet into new shards. Without `all`, it
// leaves the last few until there are enough for a full shard.
func pack(root, archive string, all bool) error {
	packed := map[string]bool{}
	shards, err := filepath.Glob(filepath.Join(archive, "*.json.xz"))
	if err != nil {
		return err
	}
	for _, path := range shards {
		s, err := readShard(path)
		if err != nil {
			return err
		}
		for _, file := range s.Files {
			packed[file] = true
		}
	}
	var fresh []string
	for _, kind := range []string{"matches", "replays"} {
		paths, err := filepath.Glob(filepath.Join(root, kind, "*", "*.json.gz"))
		if err != nil {
			return err
		}
		for _, path := range paths {
			file, err := filepath.Rel(root, path)
			if err != nil {
				return err
			}
			if !packed[file] {
				fresh = append(fresh, file)
			}
		}
	}
	for files := range slices.Chunk(fresh, shardSize) {
		if len(files) < shardSize && !all {
			break
		}
		if err := writeShard(root, archive, files); err != nil {
			return err
		}
		fmt.Printf("archived %d games\n", len(files))
	}
	return nil
}

func writeShard(root, archive string, files []string) error {
	s := shard{Files: files}
	originals := make([]any, len(files))
	for i, file := range files {
		game, err := readGame(filepath.Join(root, file))
		if err != nil {
			return fmt.Errorf("%s: %w", file, err)
		}
		if originals[i], err = readGame(filepath.Join(root, file)); err != nil {
			return err
		}
		s.Games = append(s.Games, s.squeeze(game))
	}
	plain, err := json.Marshal(s)
	if err != nil {
		return err
	}
	small, err := xz(plain, "-9e")
	if err != nil {
		return err
	}
	name := fmt.Sprintf("%.12x.json.xz", sha256.Sum256(small))
	path := filepath.Join(archive, name)
	if err := os.WriteFile(path+".part", small, 0o644); err != nil {
		return err
	}
	back, err := readShard(path + ".part")
	if err != nil {
		return err
	}
	if err := back.restore(); err != nil {
		return err
	}
	if !reflect.DeepEqual(back.Games, originals) {
		return fmt.Errorf("shard %s does not give back the same games", name)
	}
	return os.Rename(path+".part", path)
}

// unpack puts back every archived game that is not on disk.
func unpack(root, archive string) error {
	shards, err := filepath.Glob(filepath.Join(archive, "*.json.xz"))
	if err != nil {
		return err
	}
	restored := 0
	for _, path := range shards {
		s, err := readShard(path)
		if err != nil {
			return err
		}
		if err := s.restore(); err != nil {
			return fmt.Errorf("%s: %w", path, err)
		}
		for i, file := range s.Files {
			target := filepath.Join(root, file)
			if !filepath.IsLocal(file) {
				return fmt.Errorf("%s: unsafe path %q", path, file)
			}
			if exists(target) {
				continue
			}
			if err := saveGame(target, s.Games[i]); err != nil {
				return err
			}
			restored++
		}
	}
	fmt.Printf("restored %d games from %d shards\n", restored, len(shards))
	return nil
}

// squeeze moves the key presses of every list of events into the columns.
func (s *shard) squeeze(node any) any {
	switch node := node.(type) {
	case []any:
		for i := range node {
			node[i] = s.squeeze(node[i])
		}
	case map[string]any:
		for _, name := range sortedKeys(node) {
			events, ok := node[name].([]any)
			if name != "events" || !ok {
				node[name] = s.squeeze(node[name])
				continue
			}
			rare := []any{}
			var last int64
			count := 0
			for i, event := range events {
				frame, letter, tenth, ok := plainKey(event)
				if !ok {
					rare = append(rare, []any{i, event})
					continue
				}
				s.Frames = append(s.Frames, frame-last)
				s.Keys = append(s.Keys, letter)
				s.Tenths = append(s.Tenths, tenth)
				last = frame
				count++
			}
			s.Counts = append(s.Counts, count)
			node[name] = rare
		}
	}
	return node
}

// plainKey reads an event that is nothing but a key going down or up.
func plainKey(event any) (frame int64, letter, tenth byte, ok bool) {
	e, _ := event.(map[string]any)
	data, _ := e["data"].(map[string]any)
	if len(e) != 3 || len(data) != 2 {
		return 0, 0, 0, false
	}
	key, _ := data["key"].(string)
	letter, known := keyLetters[key]
	switch e["type"] {
	case "keydown":
	case "keyup":
		letter -= 'a' - 'A'
	default:
		return 0, 0, 0, false
	}
	at, isNumber := e["frame"].(json.Number)
	sub, hasSub := data["subframe"].(json.Number)
	if !known || !isNumber || !hasSub {
		return 0, 0, 0, false
	}
	frame, err := at.Int64()
	if err != nil {
		return 0, 0, 0, false
	}
	part, err := sub.Float64()
	digit := int(math.Round(part * 10))
	// Anything that would not come back letter for letter is kept as it is.
	if err != nil || digit < 0 || digit > 9 || tenthText(byte('0'+digit)) != sub {
		return 0, 0, 0, false
	}
	return frame, letter, byte('0' + digit), true
}

func tenthText(digit byte) json.Number {
	return json.Number(strconv.FormatFloat(float64(digit-'0')/10, 'f', -1, 64))
}

// restore undoes squeeze on every game.
func (s *shard) restore() error {
	names := map[byte]string{}
	for name, letter := range keyLetters {
		names[letter] = name
	}
	if len(s.Keys) != len(s.Frames) || len(s.Tenths) != len(s.Frames) {
		return fmt.Errorf("columns of different lengths")
	}
	lists, at := 0, 0
	var walk func(node any) (any, error)
	walk = func(node any) (any, error) {
		switch node := node.(type) {
		case []any:
			for i := range node {
				var err error
				if node[i], err = walk(node[i]); err != nil {
					return nil, err
				}
			}
		case map[string]any:
			for _, name := range sortedKeys(node) {
				rare, ok := node[name].([]any)
				if name != "events" || !ok {
					var err error
					if node[name], err = walk(node[name]); err != nil {
						return nil, err
					}
					continue
				}
				if lists >= len(s.Counts) || at+s.Counts[lists] > len(s.Frames) {
					return nil, fmt.Errorf("key presses are missing")
				}
				count := s.Counts[lists]
				lists++
				events := make([]any, 0, count+len(rare))
				var frame int64
				for len(events) < cap(events) {
					if len(rare) > 0 {
						pair := rare[0].([]any)
						if pair[0].(json.Number).String() == strconv.Itoa(len(events)) {
							events = append(events, pair[1])
							rare = rare[1:]
							continue
						}
					}
					if count == 0 {
						return nil, fmt.Errorf("events out of place")
					}
					frame += s.Frames[at]
					kind, letter := "keydown", s.Keys[at]
					if letter < 'a' {
						kind, letter = "keyup", letter+'a'-'A'
					}
					events = append(events, map[string]any{
						"frame": json.Number(strconv.FormatInt(frame, 10)), "type": kind,
						"data": map[string]any{"key": names[letter], "subframe": tenthText(s.Tenths[at])},
					})
					at++
					count--
				}
				node[name] = events
			}
		}
		return node, nil
	}
	for i := range s.Games {
		var err error
		if s.Games[i], err = walk(s.Games[i]); err != nil {
			return err
		}
	}
	return nil
}

func sortedKeys(m map[string]any) []string {
	keys := make([]string, 0, len(m))
	for key := range m {
		keys = append(keys, key)
	}
	slices.Sort(keys)
	return keys
}

func readShard(path string) (shard, error) {
	var s shard
	small, err := os.ReadFile(path)
	if err != nil {
		return s, err
	}
	plain, err := xz(small, "-d")
	if err != nil {
		return s, fmt.Errorf("%s: %w", path, err)
	}
	return s, decodeExact(bytes.NewReader(plain), &s)
}

func readGame(path string) (any, error) {
	in, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer in.Close()
	packed, err := gzip.NewReader(in)
	if err != nil {
		return nil, err
	}
	var game any
	return game, decodeExact(packed, &game)
}

// decodeExact keeps numbers as they were written.
func decodeExact(from io.Reader, into any) error {
	decoder := json.NewDecoder(from)
	decoder.UseNumber()
	return decoder.Decode(into)
}

func xz(input []byte, option string) ([]byte, error) {
	run := exec.Command("xz", option, "-c")
	run.Stdin = bytes.NewReader(input)
	var problem strings.Builder
	run.Stderr = &problem
	output, err := run.Output()
	if err != nil {
		return nil, fmt.Errorf("xz: %w %s", err, problem.String())
	}
	return output, nil
}
