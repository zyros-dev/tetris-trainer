#!/usr/bin/env bash
set -u
cd "$(dirname "$0")/../../.."
each=${1:-200}
archive=data/archive
repo=${REPLAYS:-https://github.com/zyros-dev/tetris-trainer-data}
bin=data/tetrio
mkdir -p data
exec 9>data/pull.lock
flock -n 9 || { echo "already running"; exit 0; }

(cd src/cli && go build -o ../../$bin ./tetrio) || exit 1
tetrio() { "$bin" -file data/players.jsonl -archive "$archive" "$@"; }

if [ ! -e "$archive/.git" ]; then
	git clone -q "$repo" "$archive" || exit 1
fi
tetrio unpack || exit 1

save() {
	tetrio "$@" pack || return
	[ -s data/players.jsonl ] && xz -6 -c data/players.jsonl >"$archive/players.jsonl.xz"
	git -C "$archive" add -A
	git -C "$archive" diff --cached --quiet || git -C "$archive" commit -qm "Add replays"
	git -C "$archive" push -q origin HEAD:main
}
keep() { until tetrio "$@" 9>&-; do echo "$(date -u +%T) $* stopped, trying again in a minute"; sleep 60; done; }

while sleep 300; do save; done 9>&- &
saver=$!
trap 'kill $saver 2>/dev/null' EXIT
trap 'exit 143' TERM INT

while :; do
	[ -n "$(find data/players.jsonl -mmin -360 2>/dev/null)" ] || keep -deep collect
	keep -each "$each" replays
	keep -each "$each" matches
	each=$((each + 200))
	echo "$(date -u +%T) moving on to $each for each rank"
done
