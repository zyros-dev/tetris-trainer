package main

import (
	"path/filepath"
	"reflect"
	"testing"
)

func TestArchiveGivesBackTheSameGames(t *testing.T) {
	root, archive, elsewhere := t.TempDir(), t.TempDir(), t.TempDir()
	key := func(frame int, kind, name string, sub float64) any {
		return map[string]any{"frame": frame, "type": kind, "data": map[string]any{"key": name, "subframe": sub}}
	}
	game := map[string]any{"rounds": []any{[]any{
		map[string]any{"replay": map[string]any{"options": map[string]any{"seed": 7, "g": 0.02}, "events": []any{
			map[string]any{"frame": 0, "type": "start", "data": map[string]any{}},
			key(3, "keydown", "moveLeft", 0), key(3, "keyup", "moveLeft", 0.7),
			map[string]any{"frame": 4, "type": "ige", "data": map[string]any{"amt": 2}},
			key(9, "keydown", "hardDrop", 0.35),
			key(9, "keydown", "unheardOf", 0.1),
			map[string]any{"frame": 12, "type": "end", "data": map[string]any{}},
		}}},
		map[string]any{"replay": map[string]any{"events": []any{}}},
	}}}
	file := filepath.Join("matches", "s", "1.json.gz")
	if err := saveGame(filepath.Join(root, file), game); err != nil {
		t.Fatal(err)
	}
	if err := pack(root, archive, false); err != nil {
		t.Fatal(err)
	}
	if shards, _ := filepath.Glob(filepath.Join(archive, "*")); len(shards) != 0 {
		t.Fatal("packed before there was enough for a shard")
	}
	for range 2 {
		if err := pack(root, archive, true); err != nil {
			t.Fatal(err)
		}
	}
	if shards, _ := filepath.Glob(filepath.Join(archive, "*")); len(shards) != 1 {
		t.Fatalf("%d shards, want 1", len(shards))
	}
	if err := unpack(elsewhere, archive); err != nil {
		t.Fatal(err)
	}
	want, err := readGame(filepath.Join(root, file))
	if err != nil {
		t.Fatal(err)
	}
	got, err := readGame(filepath.Join(elsewhere, file))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got  %v\nwant %v", got, want)
	}
}

func TestBundleJoinsSmallFiles(t *testing.T) {
	root, archive, elsewhere := t.TempDir(), t.TempDir(), t.TempDir()
	names := []string{"1", "2", "3"}
	file := func(name string) string { return filepath.Join("matches", "s", name+".json.gz") }
	for i, name := range names {
		if err := saveGame(filepath.Join(root, file(name)), map[string]any{"seed": i}); err != nil {
			t.Fatal(err)
		}
		if err := pack(root, archive, true); err != nil {
			t.Fatal(err)
		}
	}
	count := func() int {
		paths, err := filepath.Glob(filepath.Join(archive, "*"))
		if err != nil {
			t.Fatal(err)
		}
		return len(paths)
	}
	if got := count(); got != 3 {
		t.Fatalf("%d files before joining, want 3", got)
	}
	for range 2 {
		if err := bundle(archive, 100_000); err != nil {
			t.Fatal(err)
		}
		if got := count(); got != 1 {
			t.Fatalf("%d files after joining, want 1", got)
		}
	}
	if err := pack(root, archive, true); err != nil {
		t.Fatal(err)
	}
	if got := count(); got != 1 {
		t.Fatal("packed games that were already in the joined file")
	}
	if err := unpack(elsewhere, archive); err != nil {
		t.Fatal(err)
	}
	for _, name := range names {
		want, err := readGame(filepath.Join(root, file(name)))
		if err != nil {
			t.Fatal(err)
		}
		if got, err := readGame(filepath.Join(elsewhere, file(name))); err != nil || !reflect.DeepEqual(got, want) {
			t.Errorf("%s: got %v, want %v, error %v", name, got, want, err)
		}
	}
}
