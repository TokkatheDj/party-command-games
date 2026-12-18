# Candy Math big-kid additions (18 Dec 2026)

Tests and tools for the three big-kid additions to `kids_apps/2026-10-27-amigos-candy-math.html`.
All tests run muted (`--mute-audio`). Run from this folder; pass a base URL to test the live site.

| File | What it does |
|---|---|
| `candyq-test.cjs` | 🧠 Big-kid questions: 2000 generated questions add up; every kind fits on screen; wrong/right answers |
| `candyt-test.cjs` | 🎯 Target mode: target is makeable, bullseye bonus, "N more" / "too much", impossible targets replaced |
| `candyp-test.cjs` | 🧩 Puzzles: all 10 puzzles solved in the real game with the solutions in `puz-sols.json`; Undo; hint after two tries |
| `candy-pad-test.cjs` | 🎮 A fake Xbox controller through the real shared pad.js: all 5 modes from the title card, straight + diagonal chains, B lets go, a Target bullseye, a big-kid question (wrong then right), Puzzle 1 solved + Next puzzle + Undo with the right-stick pointer, at 1280x800 and 844x390. `node candy-pad-test.cjs live` tests the Pages files. Replaces amigo-arcade-tests/candy-dpad/test-dpad.cjs (30 Nov, the old Arcade add-on). |
| `puzzles.cjs` | Solver that copies the game's chain rule, merge, gravity and seeded refill |
| `gen2.cjs` | Puzzle generator: `node gen2.cjs 2,2,3 <firstSeed> out.json` (3-move puzzles take minutes each) |

The puzzles rely on the game's merge, gravity and refill code and on `PUZ_POOL`. If any of those change,
run `candyp-test.cjs`: if a puzzle no longer solves, regenerate with `gen2.cjs`.

    node candyq-test.cjs
    node candyp-test.cjs "https://tokkathedj.github.io/party-command-games/cowork%20apps/kids_apps/"
