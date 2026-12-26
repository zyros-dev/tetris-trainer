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
- `src/frontend/src/sync` optional saving to an account, for a server that does not exist yet
