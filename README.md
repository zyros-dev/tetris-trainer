# TETR.IO replays by rank

Written by `src/cli/tetrio/pull.sh` on the main branches. Each `.json.xz` holds 100 games. To get them back as separate files:

    git worktree add data/archive tetrio-data
    cd src/cli && go run ./tetrio unpack

No names, account IDs or countries are kept.
