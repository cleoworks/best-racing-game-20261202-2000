# Sunset GP — a pseudo-3D racing game

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/cleoworks/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/cleoworks/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original pseudo-3D OutRun-style racer that runs offline in a desktop
browser from static files. Pick one of 3 cars with different handling, race
one of 2 tracks against 7 AI rivals, brake early into corners to charge a
drift boost, and chase the best lap over 3 laps.

## How to play

- **Arrow keys / WASD**: steer and accelerate/brake. **Space**: brake.
- **P** pause, **R** restart, **M** mute, **Enter** confirm.
- Mouse: click the car and track cards on the title screen, and the buttons.
- Drift: brake while steering hard into a corner to charge the drift meter,
  then release for a boost out of the corner.

## Run it

Serve `game/` with any static server and open `index.html` in desktop
Chrome, or run `node serve.ts` and open http://localhost:8080.

## Screenshots

`?shot=start|play|play2|end&seed=N` stages a deterministic scene from the
real game (an autopilot drives the race forward a fixed number of steps), so
every screenshot is a real render of the game's own code.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with the vendored
`vendor/makefun-game.ts` library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Entry for the make.fun bounty
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).
