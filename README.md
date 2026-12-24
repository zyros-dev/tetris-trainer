# Tetris trainer

A stacking trainer you can just sit down and play. Pick a goal, play, and now and then it pauses, shows one short animated lesson, has you practise until you pass, then puts you back in the same game.

## Run it

    npm start     # then open http://localhost:8080
    npm test

Plain HTML, CSS and JavaScript modules. No build step and no dependencies.

## Where things are

- `src/engine.js` game rules (SRS, 7-bag, hold, lock delay, T-spins)
- `src/solver.js` fewest key presses, reachable spots, all-clear search
- `src/drills.js` the five practice exercises and what counts as a pass
- `src/coach.js` measures play and picks what to teach next
- `src/demo.js` animated lessons
- `src/main.js` screen, folding panel and the play / lesson / practice loop

Progress and settings are kept in the browser only.
