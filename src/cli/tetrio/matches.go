package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"math/rand/v2"
	"path/filepath"
	"time"
)

const (
	pagesPerRank     = 4
	matchesPerPlayer = 2 // more would let the busiest players speak for their rank
)

type match struct {
	ReplayID string `json:"replayid"`
	Deleted  bool   `json:"stub"` // replays last about a week
	Extras   struct {
		League map[string][]seat `json:"league"` // before and after the match
	} `json:"extras"`
}

// seat is how one side stood when the match began. A high Doubt means the rank is still settling.
type seat struct {
	Rank   string  `json:"rank"`
	TR     float64 `json:"tr"`
	Glicko float64 `json:"glicko"`
	Doubt  float64 `json:"rd"`
}

// matches downloads this week's Tetra League matches until every rank has `each`,
// going round the ranks so that stopping early leaves an even set.
func matches(dir string, each int) error {
	channel, inoue := newChannel(), newInoue()
	folder := func(rank string) string { return filepath.Join(dir, "matches", rank) }

	waiting, held := map[string][]string{}, map[string]int{}
	err := channel.eachRank(func(rank string, low, high float64, _ int) error {
		saved, err := filepath.Glob(filepath.Join(folder(rank), "*.json.gz"))
		held[rank] = len(saved)
		if err != nil || held[rank] >= each {
			return err
		}
		return channel.sweep("/users/by/league", low, high, pagesPerRank, func(e entry, _ float64) {
			if e.League.Rank == rank {
				waiting[rank] = append(waiting[rank], e.ID)
			}
		})
	})
	if err != nil {
		return err
	}

	start, fetched := time.Now(), 0
	for busy := true; busy; {
		busy = false
		for _, rank := range ranks {
			if held[rank] >= each || len(waiting[rank]) == 0 {
				continue
			}
			busy = true
			pick := rand.IntN(len(waiting[rank]))
			id := waiting[rank][pick]
			waiting[rank] = append(waiting[rank][:pick], waiting[rank][pick+1:]...)

			var recent struct {
				Entries []match `json:"entries"`
			}
			if err := channel.get("/users/"+id+"/records/league/recent?limit=5", &recent); err != nil {
				return err
			}
			taken := 0
			for _, m := range recent.Entries {
				path := filepath.Join(folder(rank), m.ReplayID+".json.gz")
				if m.Deleted || taken == matchesPerPlayer || held[rank] >= each || exists(path) {
					continue
				}
				taken++
				body, err := inoue.fetch("/replay/" + m.ReplayID)
				if errors.Is(err, errNotFound) {
					continue
				}
				if err != nil {
					return err
				}
				game, err := anonymousMatch(m, body)
				if err != nil {
					return fmt.Errorf("match %s: %w", m.ReplayID, err)
				}
				if err := pack(path, game); err != nil {
					return err
				}
				held[rank]++
				if fetched++; fetched%100 == 0 {
					fmt.Printf("%d downloaded (%s)\n", fetched, time.Since(start).Round(time.Second))
				}
			}
		}
	}
	tally(held)
	return nil
}

type anonymousSide struct {
	Seat   int            `json:"seat"` // where to find them in Seats
	Alive  bool           `json:"alive"`
	Replay map[string]any `json:"replay"`
}

type anonymousGame struct {
	At     time.Time         `json:"ts"`
	Seats  []seat            `json:"seats"`
	Rounds [][]anonymousSide `json:"rounds"`
}

// anonymousMatch keeps the games and how each side was ranked, and drops who they were.
func anonymousMatch(m match, body []byte) (anonymousGame, error) {
	var full struct {
		At     time.Time `json:"ts"`
		Replay struct {
			Rounds [][]struct {
				ID     string         `json:"id"`
				Alive  bool           `json:"alive"`
				Replay map[string]any `json:"replay"`
			} `json:"rounds"`
		} `json:"replay"`
	}
	if err := json.Unmarshal(body, &full); err != nil {
		return anonymousGame{}, err
	}
	game := anonymousGame{At: full.At}
	seats := map[string]int{}
	for _, round := range full.Replay.Rounds {
		var sides []anonymousSide
		for _, side := range round {
			if _, known := seats[side.ID]; !known {
				standings := m.Extras.League[side.ID]
				if len(standings) == 0 {
					return game, errors.New("a player without a rank")
				}
				seats[side.ID] = len(game.Seats)
				game.Seats = append(game.Seats, standings[0])
			}
			if options, ok := side.Replay["options"].(map[string]any); ok {
				delete(options, "username")
			}
			sides = append(sides, anonymousSide{seats[side.ID], side.Alive, side.Replay})
		}
		game.Rounds = append(game.Rounds, sides)
	}
	if len(game.Rounds) == 0 {
		return game, errors.New("no rounds in it")
	}
	return game, nil
}
