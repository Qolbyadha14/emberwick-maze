# Emberwick — The Cartographer's Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/qolbyadha14/emberwick-maze/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/qolbyadha14/emberwick-maze/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entry for [make.fun](https://make.fun/c/best-maze-game-20261212-1200) —
"Make the best maze game", free entry, $100 shared by the top 50.

You are the cartographer of Emberwick, charting five lantern-lit depths
beneath the town. Each depth is a seeded maze with one Sun Gate at its
far end, marked with a star on your parchment map from the first minute —
but the route is yours to earn: the map fills only where you have walked.

## The game

- **A map that fills as you go.** Explored corridors ink themselves onto
  the parchment minimap with a live "% charted". Click any mapped corridor
  (in the maze or on the map) to path back through it; unmapped ground
  must be walked first.
- **Keys that change the route.** Coloured keys hide in dead-end detours;
  their gates sit on the one corridor that cannot be bypassed. Brass,
  tide, ember, violet — each depth adds a lock.
- **A lantern that costs.** Oil drains as you walk and burns faster when
  you sprint; the light radius shrinks with it. Flasks refill it, thorn
  beds spill it, and Hollow Wardens hunt within five steps — their touch
  spills oil before they drift back to their posts. A wrong turn costs
  time, steps and light.
- **Timed and counted.** Every depth shows time, steps, score and par.
  Map fragments in the dead ends are worth the detour; clearing a depth
  pays for speed, charting and oil left in the lantern.
- **Five depths, five palettes.** The Moss Steps, the Flooded Arcade, the
  Ember Vaults, the Violet Deep, the Sunken Crown — bigger mazes, more
  gates, more wardens, faster oil. Finish all five for a rank.
- **Feel.** Buffered turns, footprints that fade along your route, chalk
  marks for dead ends (C), a compass needle to the Sun Gate, particles,
  screen shake, and a fully synthesised WebAudio soundscape (M mutes).

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Walk |
| Shift | Sprint (burns oil) |
| Mouse click | Path to mapped ground (maze or minimap) |
| C | Chalk a dead end |
| P / Esc | Pause · H help · M mute |
| R | Relight the depth (−200) · N new seed |

## Run it

Static files, no build step, no network: serve `game/` with any static
server, or

```sh
node serve.ts        # http://localhost:8080
```

`main.ts` (Node 22, standard library only) hands the game in: it copies
`game/` and `screenshots/` to `/output` and writes `dossier.json` with
the kit's vendored `vendor/makefun-game.ts`. Locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

A seed rebuilds the same five depths (`?seed=your-seed`); screenshots are
staged from real play with `?shot=cover|title|deep|victory`.

## Layout

- `game/src/maze.js` — seeded generation, articulation-point gates, solvability
- `game/src/world.js` — rules: oil, wardens, keys, the timed counted run
- `game/src/render.js` — lantern maze, parchment map, HUD, overlays
- `game/src/input.js` · `audio.js` · `config.js` · `random.js` · `shots.js`
- `main.ts` — the hand-in; `vendor/makefun-game.ts` — the kit library, unchanged

MIT licensed. Original idea, art, names and sounds.
