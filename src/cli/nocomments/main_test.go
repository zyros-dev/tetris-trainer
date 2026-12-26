package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCheck(t *testing.T) {
	cases := []struct {
		name, text string
		want       int
	}{
		{"a.go", "package a\n\n// B is one.\nvar B = \"http://x\" /* two */\n", 2},
		{"b.go", "package a\n\nimport _ \"embed\"\n\n//go:embed x\nvar b string\n", 0},
		{"c.css", "a { color: #fff }\n/* no */\n", 1},
		{"d.sh", "#!/bin/sh\n# no\necho \"$#\"\n", 1},
		{"Makefile", "all: ## help\n", 1},
		{"e.html", "<!-- no -->\n", 1},
	}
	for _, c := range cases {
		path := filepath.Join(t.TempDir(), c.name)
		if err := os.WriteFile(path, []byte(c.text), 0o600); err != nil {
			t.Fatal(err)
		}
		found, err := check(path)
		if err != nil || len(found) != c.want {
			t.Errorf("%s: got %v, %v, want %d", c.name, found, err, c.want)
		}
	}
}
