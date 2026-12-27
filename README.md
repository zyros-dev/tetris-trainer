# Zyros Tetris Trainer

A trainer for people who play TETR.IO and have hit a wall. Run 40 lines, and a skill tree fills in with grades. Tick what you want to work on, and it takes you through short puzzles: slowly with the answer shown, then on your own, then ten fast ones for a grade. Every few sets you run 40 lines again.

Made for a keyboard. Progress is kept in your browser; there is no account.

## Work on it

    make setup                         # install
    make check                         # static analysis, which also rejects any comment in the code
    make test                          # plays every exercise from start to finish
    cd src/frontend && npm run dev     # run it locally

Pushing to `main` publishes the site to GitHub Pages.

## Where things are

- `src/frontend/src/engine` game rules and the searches behind the puzzles
- `src/frontend/src/train` the skill tree, endless puzzles, practice sets, measured runs and grades
- `src/frontend/src/ui` pages, board, input, sound
- `src/cli/nocomments` fails the build when code has comments
- `src/cli/tetrio` studies how TETR.IO players differ from rank to rank
- `src/frontend/src/sync` optional saving to an account, for a server that does not exist yet

## The rank study

    cd src/cli
    go run ./tetrio -deep collect      # stats of every ranked player, 15 minutes
    go run ./tetrio report             # how each rank plays, and who climbed
    go run ./tetrio -each 200 matches  # this week's Tetra League replays, evenly by rank
    go run ./tetrio -each 200 replays  # this week's Quick Play replays, evenly by rank

`src/cli/tetrio/pull.sh` does the downloading unattended: it restarts what fails, packs the games to about a fifth of their size and pushes them to a private repository, `tetris-trainer-data` (set `REPLAYS` to use another). On another machine it picks up from there; `tetrio-pull.service` runs it under systemd:

    mkdir -p ~/.config/systemd/user
    sed "s|@REPO@|$PWD|" src/cli/tetrio/tetrio-pull.service > ~/.config/systemd/user/tetrio-pull.service
    systemctl --user enable --now tetrio-pull && loginctl enable-linger

The downloader saves 100 games to a file. `go run ./tetrio bundle` joins those into files of up to 50 MB, the most GitHub recommends, and checks that every game survived before it removes the small ones.

Everything lands in `data/`, which is not committed to this branch, without names, account IDs or countries. Replays last about a week on TETR.IO. Stopped downloads carry on where they left off.

Replays come from [inoue.szy.lol](https://inoue.szy.lol/api/), an unofficial service that TETR.IO has not approved, so keep to its request to go slowly.
