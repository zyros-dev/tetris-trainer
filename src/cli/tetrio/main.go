// Command tetrio samples TETR.IO players at every rank and compares how they play.
package main

import (
	"flag"
	"fmt"
	"os"
	"path/filepath"
)

func main() {
	file := flag.String("file", "../../data/tetrio.jsonl", "where the sample is kept")
	slow := flag.Bool("deep", false, "read whole leaderboards: 15 minutes instead of 5")
	each := flag.Int("each", 200, "how many replays to hold for each rank")
	flag.Usage = func() {
		fmt.Fprintln(flag.CommandLine.Output(), "usage: tetrio [flags] collect|replays|matches|report")
		flag.PrintDefaults()
	}
	flag.Parse()

	var err error
	switch flag.Arg(0) {
	case "collect":
		want := quick
		if *slow {
			want = deep
		}
		err = collect(*file, want)
	case "replays":
		err = replays(*file, *each)
	case "matches":
		err = matches(filepath.Dir(*file), *each)
	case "report":
		err = report(*file)
	default:
		flag.Usage()
		os.Exit(2)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
