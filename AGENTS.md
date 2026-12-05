# AGENTS.md

Vanilla-JS Pac-Man clone. Its stated purpose (README) is learning **spec-driven development** — specs drive code, not the reverse.

## Running / verification

- Open `src/index.html` in a browser. Works over `file://` — no modules, no fetch, no dev server.
- **No package.json, no linter, no formatter, no test runner, no CI.** Verification is manual: load page, play, watch console.

## Architecture

Plain `<script>` tags sharing globals — **order in `src/index.html` matters**:

1. `src/js/maze.js` → `window.MAZE`, `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`
2. `src/js/game.js` → state/rules; `createGame`, `update`, `DIRS`
3. `src/js/render.js` → canvas drawing; `draw`
4. `src/js/main.js` → game loop, keyboard, overlay screens (entry point)

Do not convert to ES modules, add a bundler, or add dependencies unless a spec explicitly says so.

Game-logic gotchas:

- `MAZE` is pristine and never mutated; each match copies it into `game.grid`. Reset = re-copy, not reload.
- Tile codes: `0` empty walkable, `1` wall, `2` dot, `3` ghost-house door. Walls block both actors; the door blocks **only Pac-Man** (ghosts may pass).
- Maze is 28×31 cells; `TILE = 20` px → canvas 560×620. Cell coords (x, y), origin top-left.
- Movement is per-frame sub-cell: Pac-Man `0.125` cells/frame (aligns every 8 frames), ghosts `0.1`. Logic branches on `aligned()` — actors sitting at fractional coordinates are normal, not bugs.
- Tunnel wrap only applies on row 14 (`TUNNEL_ROW`).
- Ghosts: `kind: 'hunter'` chases via Manhattan distance; `'random'` picks randomly. Neither reverses except into dead ends.

## Spec workflow

Skills installed in `.agents/skills/`, pinned by `skills-lock.json` (source: `Klerith/fernando-skills`). The `specs/` folder does not exist yet — `/spec` seeds it.

- `/spec <feature>` — writes `specs/NN-slug.md` only, **never code**. Never skip its question phase. Numbering starts `01-`, zero-padded.
- `/spec-impl NN-slug` — refuses any spec whose status does not mean "Approved" (accepted in any language); creates/switches branch `spec-NN-slug`; implements step-by-step, pausing after each step for diff review.
- `specs/.spec-config.yml` (seeded by `/spec` if missing): `AutoCreateBranch` default `true`, `AutoCommitSteps` default `false` — **never commit unless the user asks or the flag is explicitly `true`**.
- State machine: `Draft → In review → Approved → Implemented → Obsolete`. Only the human moves `Draft → Approved`.

## Conventions

- Comments and UI text are in **Spanish**; keep them Spanish. Reply in the user's language.
- Code style: 2-space indent, spaces inside parens (`( x )`), spaces inside brackets (`[ 0 ]`). Match surrounding code.
