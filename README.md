# Mudfield 500 — make.fun kart racer

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/him6794/makefun-kart-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/him6794/makefun-kart-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A six-kart, three-lap top-down racing game on a closed circuit. Drive with WASD or
arrow keys, drift corners for mini-turbos, hit glowing boost pads, cut through the
dirt shortcut, grab `?` item boxes for boosts, bananas and stars, and beat five AI
rivals around the Mudfield circuit. No build step, no libraries, no network.

## Play

Open `game/index.html` in a browser, or run `node serve.ts` and visit
http://localhost:8080. Press Enter to start, P to pause, M to mute.

## How it works

- `game/src/track.js` — Catmull-Rom closed circuit, arc-length queries.
- `game/src/world.js` — kart physics, AI, items, laps, positions.
- `game/src/render.js` — canvas rendering, HUD, minimap.
- `game/src/audio.js` — WebAudio synth engine and jingles.
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
