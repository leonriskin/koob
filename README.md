# KOOB

A calm arithmetic puzzle on a rotating cube. Version 0.5 starts with addition and subtraction, keeps early numbers at 99 or less, and grows the board as a player gets stronger.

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

- The first stage is addition only, on a 5×5 face, with targets from 10 to 20. Subtraction joins before 30 correct answers, and the cube then alternates only between plus and minus.
- Multiplication unlocks after about 30 correct answers, and division much later. Time alone never unlocks them. Two mistakes in a row can lock multiplication and division again.
- The board grows from 5×5 to 7×7, and to 9×9 only when tiles can stay at least 44 px. Early values stay at 99 or below; after a long run the cap can rise slowly toward 150.
- Tap two tiles that make the center target. Subtraction and division use tap order.
- Timed mode uses one clock. Zen mode has no clock. Daily Cube uses one shared deal for the UTC date, with its own best score. Bigger pairs, combos, and special tiles score more. Used tiles turn grey and show how many moves remain before they reopen. The game-over card can be shared.
- Three short intro slides play automatically only for a new player, when this device has no saved score and no finished game. Skip starts immediately. After that, games start directly. How to play stays on the screen and can replay the slides.

## Architecture

| Path | Responsibility |
| --- | --- |
| `src/config.js` | All tunable numbers, including kid stages and the timer. |
| `src/game.js` | Pure arithmetic, timer, locks, board growth, scoring. |
| `src/main.js` | Input, cube motion, HUD, intro slides, persistence. |
| `src/style.css` | Portrait layout, CSS 3D cube, intro cartoons. |
| `scripts/simulate.mjs` | Run-length simulation for the timer tune. |

## License

No license has been selected yet. All rights reserved by the repository owner.
