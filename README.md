# Stack trainer

A stacking trainer you can just sit down and play. Pick a goal, play, and now and then it pauses, shows one short animated lesson, has you practise until you pass, then puts you back in the same game.

Made for a keyboard. Progress is kept in your browser; there is no account.

## Work on it

    make setup                         # install
    make check                         # static analysis
    cd src/frontend && npm run dev     # run it locally
    cd src/frontend && npm test        # game and drill tests

Pushing to `main` publishes the site to GitHub Pages.

## Where things are

- `src/frontend/src/engine` game rules and the searches behind the coaching
- `src/frontend/src/coach` measuring play, choosing what to teach, drills and lessons
- `src/frontend/src/ui` screen, panel, input, sound
- `src/cli/tetrio` studies how TETR.IO players differ from rank to rank
- `src/frontend/src/sync` optional saving to an account, for a server that does not exist yet

## The rank study

    cd src/cli
    go run ./tetrio -deep collect      # stats of every ranked player, 15 minutes
    go run ./tetrio report             # how each rank plays, and who climbed
    go run ./tetrio -each 200 matches  # this week's Tetra League replays, evenly by rank
    go run ./tetrio -each 200 replays  # this week's Quick Play replays, evenly by rank

`src/cli/tetrio/pull.sh` does the downloading unattended: it restarts what fails, packs the games to about a fifth of their size and pushes them to the `tetrio-data` branch. On another machine it picks up from that branch; `tetrio-pull.service` runs it under systemd.

Everything lands in `data/`, which is not committed to this branch, without names, account IDs or countries. Replays last about a week on TETR.IO. Stopped downloads carry on where they left off.

Replays come from [inoue.szy.lol](https://inoue.szy.lol/api/), an unofficial service that TETR.IO has not approved, so keep to its request to go slowly.
