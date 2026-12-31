# KOOB

An original endless arithmetic puzzle played across the four rotating sides of a metallic cube suspended in space. Inspired by the owner's own Buzzagon prototype. Version 0.2.1 — bonus tiles, hints, idle reshuffle and tactile visual feedback.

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

The root is also directly compatible with a static web host such as GitHub Pages (enable Pages from the repository's main branch, root directory). The repository owner must enable hosting separately. For each release, update the package version and the version query strings on the stylesheet, entry module and its imported runtime modules. This prevents browsers from mixing cached assets from different releases.

## How to play

- The front face has 24 number buttons surrounding a fixed target at the center of its 5×5 grid. Tap two different tiles. Addition and multiplication are commutative; **subtraction and division use the selected order**. Division must be exact.
- A correct answer awards points, freezes the chosen tiles through the next three successful moves, then refreshes them. Locked tiles cannot be selected and do not cost a mistake. A mistake resets the streak but leaves the board alone. The third mistake ends the run.
- The cube starts on addition (target 16) and alternates with subtraction. A face stays for 4–7 correct answers, randomly chosen each visit; the first subtraction visit is five answers. No action deadline; after 20 seconds without a submitted answer, unlocked numbers reshuffle with no penalty. Frozen tiles and target stay put.
- Multiplication unlocks after 20 correct answers, division after 45; newly unlocked operations enter on the next turn. Each available face retains its own board, target, and independent tile values between visits.
- The number range rises gradually from 16 up to 24 by one every ten correct answers. On the next visit to a face its cap and target update. Multiplication and exact division use appropriate factor pairs; solubility is guaranteed. The game replenishes a valid pair if no usable nontrivial pair remains.
- Award 10 base points per correct answer, increasing the multiplier at streaks of 10, 20, 30, and 40. The multiplier is capped at ×5; the streak count itself is uncapped. Personal best persists in local browser storage on the same device. A wrong answer never removes earned points.
- Three gold bonus-number tiles per active face; using at least one on a correct pair doubles the earned points once. Bonus tiles replenish among available numbers.
- Two free hints per run reveal a valid ordered pair (prefer a bonus pair). A hint does not solve for you or cost points/lives; it gives you a fresh 20 seconds to act.
- The center target is consistently pink, all four faces have distinct metallic tints, and used tiles become recessed. Correct pairs send energy to the target with a segmented halo and points burst.
- Responsive touch/mouse/keyboard input, no network or account requirement at runtime, reduced-motion support.

## Architecture

| Path | Responsibility |
| --- | --- |
| `src/game.js` | Pure arithmetic, state, seeded random generation, freeze and refill, face rotation, scoring, progression. |
| `src/main.js` | Browser input, accessible tiles, HUD, dialogs, persistence, animation orchestration. |
| `src/style.css` | Responsive CSS 3D cube, metallic surfaces, face-specific lighting, selection, states. |
| `src/effects.js` | Original procedural stars and bounded success particles; no external assets. |
| `tests/game.test.mjs` | Rule invariants and 200 seeded endless runs (44,000 correct answers). |
| `scripts/` | Dependency-free local HTTP server and static build. |

Keep gameplay changes independent from the visual layer. Tune progression in CONFIG, add tests whenever rules change, and keep solutions deterministic under an injected random generator. The default branch is the shared stable baseline; develop features on branches and submit pull requests.

## First-playtest goals

Validate arithmetic readability at phone size, satisfying correct-answer and streak feedback, visible face rotation, and whether early randomness and three frozen moves create meaningful choices. Automated tests verify logic, not human enjoyment. A real desktop and phone browser playtest is still needed.
