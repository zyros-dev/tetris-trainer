package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"text/tabwriter"
)

func load(file string) ([]player, error) {
	in, err := os.Open(file)
	if err != nil {
		return nil, err
	}
	defer in.Close()
	var players []player
	for lines := bufio.NewScanner(in); ; {
		if !lines.Scan() {
			return players, lines.Err()
		}
		var p player
		if err := json.Unmarshal(lines.Bytes(), &p); err != nil {
			return nil, fmt.Errorf("%s line %d: %w", file, len(players)+1, err)
		}
		players = append(players, p)
	}
}

func report(file string) error {
	players, err := load(file)
	if err != nil {
		return err
	}
	out := tabwriter.NewWriter(os.Stdout, 0, 0, 2, ' ', tabwriter.AlignRight)
	styles(out, players)
	climbs(out, players)
	return out.Flush()
}

type measure struct {
	name string
	of   func(stats) float64
}

func per100(count func(stats) int) func(stats) float64 {
	return func(s stats) float64 { return 100 * float64(count(s)) / float64(s.Pieces) }
}

var measures = []measure{
	{"pieces/s", func(s stats) float64 { return float64(s.Pieces) / (s.TimeMS / 1000) }},
	{"attack/piece", func(s stats) float64 { return s.Garbage.Attack / float64(s.Pieces) }},
	{"T-doubles", per100(func(s stats) int { return s.Clears.TSpinDoubles })},
	{"T-triples", per100(func(s stats) int { return s.Clears.TSpinTriples })},
	{"T-singles", per100(func(s stats) int { return s.Clears.TSpinSingles })},
	{"quads", per100(func(s stats) int { return s.Clears.Quads })},
	{"all clears", per100(func(s stats) int { return s.Clears.AllClears })},
	{"plain 1-3", per100(func(s stats) int { return s.Clears.Singles + s.Clears.Doubles + s.Clears.Triples })},
	{"dug", func(s stats) float64 { return 100 * s.Garbage.Cleared / float64(s.Pieces) }},
	{"faults", per100(func(s stats) int { return s.Finesse.Faults })},
	{"keys/piece", func(s stats) float64 { return float64(s.Inputs) / float64(s.Pieces) }},
	{"best b2b", func(s stats) float64 { return float64(s.TopB2B) }},
	{"best combo", func(s stats) float64 { return float64(s.TopCombo) }},
}

// styles averages this week's Quick Play runs at each rank. Very short runs say
// little, and mods change the rules, so both are left out.
func styles(out *tabwriter.Writer, players []player) {
	fmt.Fprintln(out, "How each rank plays (Quick Play, clears per 100 pieces)\t")
	fmt.Fprint(out, "rank\tplayers\t")
	for _, m := range measures {
		fmt.Fprint(out, m.name, "\t")
	}
	fmt.Fprintln(out)
	for _, rank := range ranks {
		sums, weight, count := make([]float64, len(measures)), 0.0, 0
		for _, p := range players {
			q := p.QuickPlay
			if p.Now.Rank != rank || q == nil || len(q.Mods) > 0 || q.Stats.Pieces < 100 {
				continue
			}
			count++
			weight += q.Weight
			for i, m := range measures {
				sums[i] += q.Weight * m.of(q.Stats)
			}
		}
		fmt.Fprintf(out, "%s\t%d\t", rank, count)
		for _, sum := range sums {
			fmt.Fprintf(out, "%.2f\t", sum/max(weight, 1e-9))
		}
		fmt.Fprintln(out)
	}
}

// climbs starts from players who shared a rank last season and compares where the
// fast ones and the hard-hitting ones are now.
func climbs(out *tabwriter.Writer, players []player) {
	fmt.Fprintln(out, "\nWhere last season's players are now, by how they played then\t")
	fmt.Fprintln(out, "rank then\tstyle then\tplayers\tpieces/s then\tnow\tattack/piece then\tnow\tmedian TR now\tnow S or better\tnow U or better\t")
	for _, rank := range ranks {
		var group []player
		var pps, app []float64
		for _, p := range players {
			if p.Before != nil && p.Before.Rank == rank && p.Before.Games >= 30 && p.Now.Games >= 30 {
				group = append(group, p)
				pps = append(pps, p.Before.PPS)
				app = append(app, p.Before.attackPerPiece())
			}
		}
		if len(group) < 40 {
			continue
		}
		midPPS, midAPP := median(pps), median(app)
		for _, style := range []string{"fast, weaker", "slow, harder"} {
			var then, now, hitThen, hitNow, tr []float64
			s, u := 0, 0
			for _, p := range group {
				fast, hard := p.Before.PPS > midPPS, p.Before.attackPerPiece() > midAPP
				if fast == hard || fast != (style == "fast, weaker") {
					continue
				}
				then, now = append(then, p.Before.PPS), append(now, p.Now.PPS)
				hitThen, hitNow = append(hitThen, p.Before.attackPerPiece()), append(hitNow, p.Now.attackPerPiece())
				tr = append(tr, p.Now.TR)
				if at := slices.Index(ranks, p.Now.Rank); at >= slices.Index(ranks, "u") {
					s, u = s+1, u+1
				} else if at >= slices.Index(ranks, "s") {
					s++
				}
			}
			n := float64(max(len(tr), 1))
			fmt.Fprintf(out, "%s\t%s\t%d\t%.2f\t%.2f\t%.3f\t%.3f\t%.0f\t%.0f%%\t%.0f%%\t\n", rank, style, len(tr),
				median(then), median(now), median(hitThen), median(hitNow), median(tr), 100*float64(s)/n, 100*float64(u)/n)
		}
	}
}

func median(values []float64) float64 {
	if len(values) == 0 {
		return 0
	}
	sorted := slices.Sorted(slices.Values(values))
	return (sorted[(len(sorted)-1)/2] + sorted[len(sorted)/2]) / 2
}
