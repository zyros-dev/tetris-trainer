package main

import (
	"compress/gzip"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand/v2"
	"os"
	"path/filepath"
	"time"
)

// replays downloads Quick Play replays of the sampled players until every rank has
// `each`. It goes round the ranks, so stopping early leaves an even set, and it skips
// what is already on disk, so running it again carries on.
func replays(file string, each int) error {
	players, err := load(file)
	if err != nil {
		return err
	}
	waiting := map[string][]string{}
	for _, p := range players {
		if q := p.QuickPlay; q != nil && len(q.Mods) == 0 && q.Stats.Pieces >= 100 {
			waiting[p.Now.Rank] = append(waiting[p.Now.Rank], q.ReplayID)
		}
	}
	for _, rank := range ranks {
		ids := waiting[rank]
		// The same shuffle every time, so that a second run picks the same replays.
		rand.New(rand.NewPCG(1, 1)).Shuffle(len(ids), func(i, j int) { ids[i], ids[j] = ids[j], ids[i] })
		fmt.Printf("%s %d, ", rank, len(ids))
	}
	fmt.Println("replays to choose from")

	c := newInoue()
	start, held, fetched := time.Now(), map[string]int{}, 0
	for busy := true; busy; {
		busy = false
		for _, rank := range ranks {
			if held[rank] >= each || len(waiting[rank]) == 0 {
				continue
			}
			busy = true
			id := waiting[rank][0]
			waiting[rank] = waiting[rank][1:]
			path := filepath.Join(filepath.Dir(file), "replays", rank, id+".json.gz")
			if !exists(path) {
				body, err := c.fetch("/replay/" + id)
				if errors.Is(err, errNotFound) {
					continue
				}
				if err != nil {
					return err
				}
				if err := saveReplay(path, body); err != nil {
					return fmt.Errorf("replay %s: %w", id, err)
				}
				if fetched++; fetched%100 == 0 {
					fmt.Printf("%d downloaded (%s)\n", fetched, time.Since(start).Round(time.Second))
				}
			}
			held[rank]++
		}
	}
	tally(held)
	return nil
}

func tally(held map[string]int) {
	for _, rank := range ranks {
		fmt.Printf("%s %d, ", rank, held[rank])
	}
	fmt.Println("replays held")
}

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// saveReplay keeps the game and drops who played it.
func saveReplay(path string, body []byte) error {
	var game struct {
		At     time.Time `json:"ts"`
		Replay struct {
			Frames  int             `json:"frames"`
			Events  json.RawMessage `json:"events"`
			Options map[string]any  `json:"options"`
			Results json.RawMessage `json:"results"`
		} `json:"replay"`
	}
	if err := json.Unmarshal(body, &game); err != nil {
		return err
	}
	if len(game.Replay.Events) == 0 {
		return errors.New("no key presses in it")
	}
	delete(game.Replay.Options, "username")
	return saveGame(path, game)
}

func saveGame(path string, game any) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	// Written under another name first, so that a file cut short never counts as held.
	out, err := os.Create(path + ".part")
	if err != nil {
		return err
	}
	defer out.Close()
	packed := gzip.NewWriter(out)
	if err := json.NewEncoder(packed).Encode(game); err != nil {
		return err
	}
	if err := packed.Close(); err != nil {
		return err
	}
	return os.Rename(path+".part", path)
}
