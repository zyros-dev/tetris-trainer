package main

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSavedReplayKeepsTheGameButNotThePlayer(t *testing.T) {
	path := filepath.Join(t.TempDir(), "s", "1.json.gz")
	body := `{"id":"1","ts":"2026-12-25T00:00:00Z","users":[{"id":"9","username":"somebody","country":"XX"}],
		"replay":{"frames":3,"events":[{"frame":1,"type":"keydown"}],"options":{"seed":7,"username":"somebody"},"results":{}}}`
	if err := saveReplay(path, []byte(body)); err != nil {
		t.Fatal(err)
	}
	in, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer in.Close()
	packed, err := gzip.NewReader(in)
	if err != nil {
		t.Fatal(err)
	}
	saved, err := io.ReadAll(packed)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"keydown", `"seed":7`} {
		if !strings.Contains(string(saved), want) {
			t.Errorf("lost %s: %s", want, saved)
		}
	}
	for _, private := range []string{"somebody", "XX"} {
		if strings.Contains(string(saved), private) {
			t.Errorf("kept %s: %s", private, saved)
		}
	}
}

func TestReplayWithoutKeyPressesIsRefused(t *testing.T) {
	if saveReplay(filepath.Join(t.TempDir(), "1.json.gz"), []byte(`{"replay":{}}`)) == nil {
		t.Error("an empty replay was saved")
	}
}

func TestMatchKeepsRanksButNotPlayers(t *testing.T) {
	var m match
	m.Extras.League = map[string][]seat{"aa": {{Rank: "s"}, {Rank: "s+"}}, "bb": {{Rank: "ss"}}}
	// The two sides swap places between rounds.
	game, err := anonymousMatch(m, []byte(`{"replay":{"rounds":[
		[{"id":"aa","username":"somebody","alive":true,"replay":{"options":{"seed":7,"username":"somebody"}}},{"id":"bb","replay":{}}],
		[{"id":"bb","alive":true,"replay":{}},{"id":"aa","replay":{}}]]}}`))
	if err != nil {
		t.Fatal(err)
	}
	winners := []string{game.Seats[game.Rounds[0][0].Seat].Rank, game.Seats[game.Rounds[1][0].Seat].Rank}
	if winners[0] != "s" || winners[1] != "ss" {
		t.Errorf("rounds won by %v, want s then ss", winners)
	}
	saved, err := json.Marshal(game)
	if err != nil {
		t.Fatal(err)
	}
	for _, private := range []string{"somebody", `"aa"`} {
		if strings.Contains(string(saved), private) {
			t.Errorf("kept %s: %s", private, saved)
		}
	}
}
