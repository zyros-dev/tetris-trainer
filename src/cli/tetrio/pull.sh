#!/usr/bin/env bash
# Keeps downloading replays until every rank is full, whatever goes wrong, and pushes
# them to the tetrio-data branch as it goes. Safe to stop and start at any time.
set -u
cd "$(dirname "$0")/../../.."
each=${1:-200}
archive=data/archive
bin=data/tetrio
mkdir -p data
exec 9>data/pull.lock
flock -n 9 || { echo "already running"; exit 0; }

(cd src/cli && go build -o ../../$bin ./tetrio) || exit 1
tetrio() { "$bin" -file data/players.jsonl -archive "$archive" "$@"; }

if [ ! -e "$archive/.git" ]; then
	git worktree prune
	if git fetch -q origin tetrio-data:tetrio-data 2>/dev/null || git rev-parse -q --verify tetrio-data >/dev/null; then
		git worktree add -q "$archive" tetrio-data || exit 1
	else
		git worktree add -q --orphan -b tetrio-data "$archive" || exit 1
	fi
fi
tetrio unpack || exit 1

save() {
	tetrio "$@" pack || return
	[ -s data/players.jsonl ] && xz -6 -c data/players.jsonl >"$archive/players.jsonl.xz"
	git -C "$archive" add -A
	git -C "$archive" diff --cached --quiet || git -C "$archive" commit -qm "Add replays"
	git -C "$archive" push -q -u origin tetrio-data
}
keep() { until tetrio "$@" 9>&-; do echo "$(date -u +%T) $* stopped, trying again in a minute"; sleep 60; done; }

while sleep 300; do save; done 9>&- &
saver=$!
trap 'kill $saver 2>/dev/null' EXIT
trap 'exit 143' TERM INT

keep -each "$each" matches
keep -deep collect
keep -each "$each" replays
kill $saver; wait $saver 2>/dev/null
save -all
echo "$(date -u +%T) finished"
