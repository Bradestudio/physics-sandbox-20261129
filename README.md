# Rubble Yard — physics sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Bradestudio/physics-sandbox-20261129/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Bradestudio/physics-sandbox-20261129/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Built for the [make.fun bounty "Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) ($100 in USDC).

A 2D physics sandbox that runs offline in a desktop browser from its own
files. You run a scrap yard: spawn balls, crates, planks, wheels, boulders,
TNT and targets from the toolbar, pin planks together into bridges and
vehicles, drag bodies around with a spring, and knock the golden targets off
their shelf for points. The engine is written from scratch — circles and
rotated boxes, SAT collision, distance joints, a mouse spring — no libraries,
no network, no sound files.

## Play

```
node serve.ts
```

Open http://localhost:8080 in desktop Chrome.

- Click a toolbar button (or press 1–0) to pick a part, then click the yard
  to place it.
- Grab (0) drags bodies with a spring. R rotates the next plank 15°.
- P picks pin mode: click two bodies to joint them into one structure.
- T drops a test boulder above the cursor. Space pauses, C clears the yard.
- Targets pay 100 points when they fall off the shelf or slide far from
  where they started; a structure that collapses pays 25 per piece.

## Screenshots

`?shot=<name>&seed=<n>` stages a deterministic scene for a screenshot:

- `title` — the finished tower, balls rolling in, toolbar on top.
- `build` — a bridge half-built, one plank still in hand.
- `collapse` — a boulder smashing the tower mid-fall.
- `flight` — a plank-and-wheel vehicle launching off a ramp.

See `shots.json` for the four scenes used for this entry.

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library
(`vendor/makefun-game.ts`, copied from the kit unchanged).

## Files

- `game/index.html` — the page; loads `src/main.js` as a module.
- `game/src/config.js` — tunables and the toolbar definition.
- `game/src/random.js` — seeded RNG (`?seed=`).
- `game/src/physics.js` — the engine: bodies, collisions, joints, stepping.
- `game/src/world.js` — state, spawning, TNT, goals, score, the starter yard.
- `game/src/render.js` — all canvas drawing: yard, parts, toolbar, HUD.
- `game/src/input.js` — mouse and keyboard.
- `game/src/shots.js` — the four staged screenshot scenes.
- `game/src/main.js` — the fixed-timestep game loop.

MIT licensed — see `LICENSE`.
