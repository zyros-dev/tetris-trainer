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

const (
	shardSize  = 100
	bundleSize = 100_000_000
)

type shard struct {
	Files  []string `json:"files"`
	Games  []any    `json:"games"`
	Counts []int    `json:"counts"`
	Frames []int64  `json:"frames"`
	Keys   text     `json:"keys"`
	Tenths text     `json:"tenths"`
}

type text []byte

func (t text) MarshalText() ([]byte, error)  { return t, nil }
func (t *text) UnmarshalText(b []byte) error { *t = slices.Clone(b); return nil }

var keyLetters = map[string]byte{
	"moveLeft": 'l', "moveRight": 'r', "softDrop": 'd', "hardDrop": 'h', "rotateCW": 'c',
	"rotateCCW": 'w', "rotate180": 'f', "hold": 'o', "retry": 't', "exit": 'e',
}

func pack(root, archive string, all bool) error {
	packed := map[string]bool{}
	shards, err := filepath.Glob(filepath.Join(archive, "*.json.xz"))
	if err != nil {
		return err
	}
	for _, path := range shards {
		err := eachShard(path, func(s *shard) error {
			for _, file := range s.Files {
				packed[file] = true
			}
			return nil
		})
		if err != nil {
			return err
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

func unpack(root, archive string) error {
	shards, err := filepath.Glob(filepath.Join(archive, "*.json.xz"))
	if err != nil {
		return err
	}
	restored := 0
	for _, path := range shards {
		err := eachShard(path, func(s *shard) error {
			if err := s.restore(); err != nil {
				return err
			}
			for i, file := range s.Files {
				target := filepath.Join(root, file)
				if !filepath.IsLocal(file) {
					return fmt.Errorf("unsafe path %q", file)
				}
				if exists(target) {
					continue
				}
				if err := saveGame(target, s.Games[i]); err != nil {
					return err
				}
				restored++
			}
			return nil
		})
		if err != nil {
			return err
		}
	}
	fmt.Printf("restored %d games from %d files\n", restored, len(shards))
	return nil
}

func bundle(archive string, limit int64) error {
	paths, err := filepath.Glob(filepath.Join(archive, "*.json.xz"))
	if err != nil {
		return err
	}
	var group []string
	var size int64
	flush := func() error {
		defer func() { group, size = nil, 0 }()
		if len(group) < 2 {
			return nil
		}
		return join(archive, group)
	}
	for _, path := range paths {
		info, err := os.Stat(path)
		if err != nil {
			return err
		}
		if info.Size() > limit/2 {
			continue
		}
		if size+info.Size() > limit {
			if err := flush(); err != nil {
				return err
			}
		}
		group = append(group, path)
		size += info.Size()
	}
	return flush()
}

func join(archive string, paths []string) error {
	part := filepath.Join(archive, "bundle.part")
	out, err := os.Create(part)
	if err != nil {
		return err
	}
	defer os.Remove(part)
	defer out.Close()
	sum := sha256.New()
	want := map[string]int{}
	games := 0
	for _, path := range paths {
		small, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		if _, err := io.MultiWriter(out, sum).Write(small); err != nil {
			return err
		}
		count, err := countShards(path, want, 1)
		if err != nil {
			return err
		}
		games += count
	}
	if err := out.Close(); err != nil {
		return err
	}
	if _, err := countShards(part, want, -1); err != nil {
		return err
	}
	for _, count := range want {
		if count != 0 {
			return fmt.Errorf("the joined file does not hold the same games")
		}
	}
	name := fmt.Sprintf("%.12x.json.xz", sum.Sum(nil))
	if err := os.Rename(part, filepath.Join(archive, name)); err != nil {
		return err
	}
	for _, path := range paths {
		if err := os.Remove(path); err != nil {
			return err
		}
	}
	fmt.Printf("joined %d files with %d games into %s\n", len(paths), games, name)
	return nil
}

func countShards(path string, counts map[string]int, by int) (int, error) {
	games := 0
	err := eachShard(path, func(s *shard) error {
		plain, err := json.Marshal(s)
		if err != nil {
			return err
		}
		counts[fmt.Sprintf("%x", sha256.Sum256(plain))] += by
		games += len(s.Files)
		return nil
	})
	return games, err
}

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
	if err != nil || digit < 0 || digit > 9 || tenthText(byte('0'+digit)) != sub {
		return 0, 0, 0, false
	}
	return frame, letter, byte('0' + digit), true
}

func tenthText(digit byte) json.Number {
	return json.Number(strconv.FormatFloat(float64(digit-'0')/10, 'f', -1, 64))
}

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
	var found shard
	err := eachShard(path, func(s *shard) error { found = *s; return nil })
	return found, err
}

func eachShard(path string, use func(*shard) error) error {
	run := exec.Command("xz", "-dc", "--", path)
	var problem strings.Builder
	run.Stderr = &problem
	out, err := run.StdoutPipe()
	if err != nil {
		return err
	}
	if err := run.Start(); err != nil {
		return err
	}
	decoder := json.NewDecoder(out)
	decoder.UseNumber()
	for {
		var s shard
		err := decoder.Decode(&s)
		if err == nil {
			err = use(&s)
		}
		if err == io.EOF {
			break
		}
		if err != nil {
			_ = run.Process.Kill()
			_ = run.Wait()
			return fmt.Errorf("%s: %w %s", path, err, problem.String())
		}
	}
	if err := run.Wait(); err != nil {
		return fmt.Errorf("%s: %w %s", path, err, problem.String())
	}
	return nil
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
