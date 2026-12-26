package main

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"slices"
	"time"
)

var ranks = []string{"d", "d+", "c-", "c", "c+", "b-", "b", "b+", "a-", "a", "a+", "s-", "s", "s+", "ss", "u", "x", "x+"}

const (
	pageSize   = 100
	lastSeason = "1"
	topTR      = 25000.0
	runLowest  = 100.0
	runHighest = 3700.0
)

// depth is how much of each leaderboard to read. Pages are spread evenly, so asking
// for more than there are simply reads everything.
type depth struct {
	perRank, season, runs int
	seasonLowest          float64
}

var (
	quick = depth{perRank: 8, season: 60, runs: 80, seasonLowest: 4000}
	deep  = depth{perRank: 1000, season: 5000, runs: 200, seasonLowest: 14000}
)

type entry struct {
	ReplayID string    `json:"replayid"`
	ID       string    `json:"_id"`
	League   standing  `json:"league"` // on the current leaderboard
	standing           // on a past season's leaderboard
	At       time.Time `json:"ts"`
	User     struct {
		ID string `json:"id"`
	} `json:"user"`
	Results struct {
		Stats stats `json:"stats"`
	} `json:"results"`
	Extras struct {
		Zenith struct {
			Mods []string `json:"mods"`
		} `json:"zenith"`
	} `json:"extras"`
	Position struct {
		Primary float64 `json:"pri"`
	} `json:"p"`
}

// collect takes about 5 minutes when quick and 15 when deep. It reads pages of the
// current leaderboard, of last season's, and of this week's Quick Play runs, joined by player.
func collect(file string, want depth) error {
	start := time.Now()
	c := newChannel()
	players, err := current(c, want.perRank)
	if err != nil {
		return err
	}
	fmt.Printf("%d players on the leaderboard (%s)\n", len(players), time.Since(start).Round(time.Second))

	matched := 0
	err = c.sweep("/users/history/league/"+lastSeason, want.seasonLowest, topTR, want.season, func(e entry, _ float64) {
		if p := players[e.ID]; p != nil && p.Before == nil && e.PPS > 0 {
			p.Before = &e.standing
			matched++
		}
	})
	if err != nil {
		return err
	}
	fmt.Printf("%d of them also found last season (%s)\n", matched, time.Since(start).Round(time.Second))

	matched = 0
	err = c.sweep("/records/zenith_global", runLowest, runHighest, want.runs, func(e entry, weight float64) {
		if p := players[e.User.ID]; p != nil && p.QuickPlay == nil && e.Results.Stats.Pieces > 0 {
			p.QuickPlay = &run{ReplayID: e.ReplayID, Weight: weight, At: e.At, Mods: e.Extras.Zenith.Mods, Stats: e.Results.Stats}
			matched++
		}
	})
	if err != nil {
		return err
	}
	fmt.Printf("%d of them have a Quick Play run (%s)\n", matched, time.Since(start).Round(time.Second))
	return save(file, players)
}

// current samples pages spread across every rank. The top ranks are small enough to take whole.
func current(c *client, perRank int) (map[string]*player, error) {
	players := map[string]*player{}
	err := c.eachRank(func(_ string, low, high float64, count int) error {
		pages := perRank
		if count <= perRank*pageSize {
			pages = count // steps so small that every page starts where the last one ended
		}
		return c.sweep("/users/by/league", low, high, pages, func(e entry, _ float64) {
			if e.League.PPS > 0 && e.League.Rank != "z" {
				players[e.ID] = &player{Now: e.League}
			}
		})
	})
	return players, err
}

// eachRank visits the ranks from the top down, with the ratings each one spans now.
func (c *client) eachRank(visit func(rank string, low, high float64, count int) error) error {
	var bounds struct {
		Data map[string]json.RawMessage `json:"data"`
	}
	if err := c.get("/labs/league_ranks", &bounds); err != nil {
		return err
	}
	high := topTR
	for _, rank := range slices.Backward(ranks) {
		var edge struct {
			TR    float64
			Count int
		}
		if err := json.Unmarshal(bounds.Data[rank], &edge); err != nil {
			return fmt.Errorf("rank %s: %w", rank, err)
		}
		if err := visit(rank, edge.TR, high, edge.Count); err != nil {
			return err
		}
		high = edge.TR
	}
	return nil
}

// sweep reads pages of a leaderboard from high down to low, evenly spaced, and
// never skips back over ground it has already read. The weight it passes on is how
// much of the gap to the next page this page has to speak for.
func (c *client) sweep(board string, low, high float64, pages int, each func(entry, float64)) error {
	step := (high - low) / float64(pages)
	from := high
	for page := range pages {
		from = min(from, high-step*float64(page))
		if from <= low {
			return nil
		}
		var reply struct {
			Entries []entry `json:"entries"`
		}
		if err := c.get(fmt.Sprintf("%s?limit=%d&after=%.6f:0:0", board, pageSize, from), &reply); err != nil {
			return err
		}
		if len(reply.Entries) == 0 {
			return nil
		}
		last := reply.Entries[len(reply.Entries)-1].Position.Primary
		weight := math.Max(1, step/math.Max(from-last, 1e-6))
		for _, e := range reply.Entries {
			each(e, weight)
		}
		from = last
	}
	return nil
}

func save(file string, players map[string]*player) error {
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		return err
	}
	out, err := os.Create(file)
	if err != nil {
		return err
	}
	encoder := json.NewEncoder(out)
	for _, p := range players {
		if err := encoder.Encode(p); err != nil {
			return err
		}
	}
	return out.Close()
}
