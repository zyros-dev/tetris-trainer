package main

import (
	"fmt"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var patterns = map[string]*regexp.Regexp{
	".css":     regexp.MustCompile(`/\*`),
	".html":    regexp.MustCompile(`<!--`),
	".sh":      regexp.MustCompile(`(^|\s)#([^!]|$)`),
	".yml":     regexp.MustCompile(`(^|\s)#`),
	".yaml":    regexp.MustCompile(`(^|\s)#`),
	".service": regexp.MustCompile(`^\s*[#;]`),
	".mod":     regexp.MustCompile(`//`),
	".sql":     regexp.MustCompile(`--|/\*`),
	"Makefile": regexp.MustCompile(`(^|\s)#`),
}

func check(path string) ([]string, error) {
	if filepath.Ext(path) == ".go" {
		return checkGo(path)
	}
	kind := filepath.Ext(path)
	if kind == "" {
		kind = filepath.Base(path)
	}
	pattern, ok := patterns[kind]
	if !ok {
		return nil, nil
	}
	text, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var found []string
	for i, line := range strings.Split(string(text), "\n") {
		if pattern.MatchString(line) {
			found = append(found, fmt.Sprintf("%s:%d", path, i+1))
		}
	}
	return found, nil
}

func checkGo(path string) ([]string, error) {
	files := token.NewFileSet()
	file, err := parser.ParseFile(files, path, nil, parser.ParseComments)
	if err != nil {
		return nil, err
	}
	var found []string
	for _, group := range file.Comments {
		for _, comment := range group.List {
			if !strings.HasPrefix(comment.Text, "//go:") {
				found = append(found, files.Position(comment.Pos()).String())
			}
		}
	}
	return found, nil
}

func main() {
	failed := false
	for _, path := range os.Args[1:] {
		found, err := check(path)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			failed = true
		}
		for _, place := range found {
			fmt.Printf("%s: comments are not allowed\n", place)
			failed = true
		}
	}
	if failed {
		os.Exit(1)
	}
}
