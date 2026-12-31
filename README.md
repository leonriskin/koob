# KOOB

A calm endless arithmetic puzzle on a rotating cube. Version 0.4 — one countdown clock, four colored operation faces, locked tiles, and a local personal best.

## Run locally

Node.js 20+ is sufficient. No dependency installation, API keys, or build framework are needed.

```bash
git clone https://github.com/leonriskin/koob.git
cd koob
npm run dev
```

Open http://127.0.0.1:4174 in your browser.

```bash
npm test       # deterministic rule/progression tests
npm run build  # generates dist/ with a deployable static site
```

The root is also directly compatible with GitHub Pages (main branch, repository root). Use relative asset paths. For each release, update the package version and the `?v=` query strings on the stylesheet and modules.

## How to play

- Each cube face is a whole color: addition green, subtraction blue, multiplication orange, division purple. The center tile always shows that face’s operator and the target.
- Tap two tiles. Subtraction and division use tap order. A correct pair in reverse order asks you to swap; it is not a mistake.
- The clock starts at 120 seconds and ends the run at 0. Correct answers add time, mistakes subtract 3 seconds, and the clock never exceeds 150 seconds. The clock pauses while the cube turns and while Help is open. Help hides the board.
- Used tiles lock for 2 or 3 correct moves, then reopen with new numbers. After 50 seconds, a gold +50% tile can appear on a reopening tile.
- Two hints per run each reveal one useful tile. Multiplication unlocks after 8 correct answers or 60 seconds; division after 14 correct answers or 120 seconds.
- Every 10 correct answers awards +5 seconds. The streak multiplier rises every 10 correct answers in a row, up to ×5, and resets on a mistake.

## Architecture

| Path | Responsibility |
| --- | --- |
| `src/config.js` | All tunable numbers. |
| `src/game.js` | Pure arithmetic, timer, locks, bonuses, rotation, scoring. |
| `src/main.js` | Input, cube motion, HUD, intro, persistence. |
| `src/style.css` | Portrait layout and CSS 3D cube. |
| `src/audio.js` | Synthesized sounds and vibration toggles. |
| `src/effects.js` | Sparks, fireworks, and milestone confetti. |
| `tests/game.test.mjs` | Rule invariants and seeded runs. |

`showInterstitialAd()` is a no-op hook called after a lost run, before the next one.
