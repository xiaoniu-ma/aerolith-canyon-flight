# aerolith-canyon-flight

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/xiaoniu-ma/aerolith-canyon-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/xiaoniu-ma/aerolith-canyon-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**AEROLITH — Canyon Flight.** A three-stage rescue mission in a twin-tail
jet: take off through the neon rings, rescue six supply pods down a sunset
canyon, then bring her in low and slow onto the landing strip. Manage
throttle against fuel, dodge rock spires and sentry drones, chain ring
combos, and outrun the dark as the sky cycles sunset → dusk → night → dawn.
A complete, original flight game that plays offline in a desktop browser
from its own files — no build step, no libraries, no network requests, no
assets: every pixel and sound is generated in code.

![AEROLITH gameplay](screenshots/1-cover.jpg)

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Node.js 22.18 or later. Or serve `game/` with any static file server and open
`game/index.html`. The entry program (what the grader runs) is:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

It copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library in `vendor/`.

## How to fly

| Input | Action |
|---|---|
| ← → ↑ ↓ / WASD | steer |
| Mouse / touch drag | steer |
| E / Q | throttle up / down (speed vs fuel) |
| Two-finger swipe ↑ / ↓ | throttle up / down (touch) |
| Double-tap | barrel roll (touch) |
| Shift | boost (burns boost and fuel, rings refill both) |
| Space | barrel roll — brief invulnerability, costs boost |
| P / Esc | pause |
| R | restart |
| M | mute |
| Enter / click | start |

Mission: **stage 1** takeoff through the rings, **stage 2** rescue six
supply pods (the gold stars), **stage 3** land — centred, low and slow —
on the strip. Touchdown pays a bonus for hull and fuel remaining; miss the
strip and you go around on what's left in the tank. The gold ring is next
(follow the arrow); through the middle is a **PERFECT** (double points,
hull repair). Combos multiply ring points; missing a ring breaks the
combo. Fuel drains with throttle and boost, rings and pods refill it — run
dry and the engine quits. Walls, the river, spires and drones cost hull.
First fifteen seconds teach the controls on screen. Best score persists in
`localStorage`.

The HUD is a lit glass cockpit: score and combo, a heading tape, altitude /
speed / heading readouts, hull and boost meters, an artificial horizon, and
a sweeping radar plotting rings and hazards ahead.

## Layout

- `game/index.html` — the page (1280×720 canvas, letterboxed to fit)
- `game/src/world.js` — simulation: flight model, canyon, rings, hazards, scoring
- `game/src/render.js` — all drawing: sky phases, canyon, aircraft, HUD, screens
- `game/src/input.js` — keyboard and mouse steering
- `game/src/audio.js` — synthesised engine, wind and effects (WebAudio, no files)
- `game/src/shots.js` — screenshot scenes (`?shot=cover|title|night|end&seed=…`),
  flown by an autopilot through the real rules, so each frame is a real moment
- `game/src/config.js`, `game/src/random.js` — tuning, seeded RNG and noise
- `main.ts` — entry program that hands in `game/`, `screenshots/` and the dossier
- `vendor/makefun-game.ts` — the make.fun kit library, copied unchanged
- `screenshots/` — four real renders of the game (cover, title, night boost, game over)
- `serve.ts` — tiny static server for local play

The canyon, rings and hazards are seeded, so `?seed=<n>` always builds the
same course.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
