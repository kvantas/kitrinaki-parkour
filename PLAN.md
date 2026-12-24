# Pixel Car Parkour — Implementation Plan

A 2D side-view pixel-art driving game (light-yellow starter car, gas/brake only,
parkour tracks with ramps, coins, upgrades, buyable cars, worlds, mini-games).
All in-game text in Greek, with English as an option (step 20).

---

## 1. Technical decisions

| Topic | Decision | Why |
|---|---|---|
| Stack | Plain HTML + CSS + JavaScript ES modules, `<canvas>` | No build step while developing; easy to read and change |
| Running | `npx serve` / `python -m http.server` in dev; final step builds one standalone `dist/index.html` (esbuild bundle) that opens with a double-click | ES modules do not load over `file://` |
| Physics | **Own small 2D rigid-body engine** (no library) | Full control over the feel; the car is the whole game |
| Units | SI internally: metres, kilograms, seconds, radians. Rendering converts with `PX_PER_M = 16` | The physics stays believable: g = 9.81 m/s², real masses, real torques |
| Timestep | Fixed 120 Hz physics (accumulator), render interpolated at display rate, max 5 steps/frame | Stable springs, frame-rate-independent, deterministic replays/ghosts |
| Resolution | Internal 384×216, scaled by integer factor, `image-rendering: pixelated` | Crisp pixels |
| Art & sound | Sprites drawn procedurally from pixel arrays and palettes; SFX and chiptune via Web Audio | No external assets |
| Save | `localStorage`, versioned JSON with migration | Progress survives reloads and updates |
| Tests | `node --test` headless tests for physics, level validity and economy | The "makes sense" requirement is checked by numbers, not by eye only |

### Folder layout

```
index.html
css/style.css
src/
  main.js            game loop, state machine (menu / play / pause / results)
  core/              math (vec2), fixed-timestep loop, input, rng (seeded), save
  physics/           body, shapes, collision, contact solver, joints/springs, world
  game/              car, terrain builder, level runtime, coins, tricks, checkpoints, camera
  levels/            world1.js … world6.js (hand-made level data), schema.js
  cars/              car definitions + upgrade tables
  render/            renderer, sprites, palettes, parallax, particles, fx
  audio/             sfx synth, chiptune sequencer
  ui/                menus, HUD, garage, world map, touch buttons
  minigames/         longjump, ghost, coinrush, stunt, daily
tests/               physics.test.js, levels.test.js, economy.test.js
tools/               level validator, bot driver, build script
```

---

## 2. Physics model (the part that must "make sense")

### 2.1 Rigid bodies
Each body: position, angle, linear velocity, angular velocity, mass `m`,
moment of inertia `I`, restitution, friction. Integrated with **semi-implicit
Euler** (velocity first, then position) — stable and simple.
Forces each step: gravity `m·g`, suspension springs, motor torque, air drag
`F = −½·ρ·Cd·A·|v|·v`, rolling resistance.

### 2.2 The car — 3 bodies
- **Chassis**: box with real mass (starter car ≈ 300 kg), `I = m(w²+h²)/12`.
- **Two wheels**: discs (≈ 20 kg, `I = ½·m·r²`), each joined to the chassis by
  a **prismatic spring-damper suspension**: the wheel slides along the chassis'
  local "down" axis; spring `F = −k·x − c·ẋ`, with travel limits.
  Critical damping is computed from `k` and the mass so it never oscillates wildly.
- **Motor**: torque `τ` on the drive wheels from a simple torque curve
  (strong at low speed, falls to 0 at top speed). By Newton's 3rd law the
  **opposite torque −τ goes to the chassis**. This is what makes the car
  lift its nose under throttle and dip it when braking, both on the ground and
  in the air — the "tilt with gas/brake" control comes from real physics, not a hack.
- **Air control** (per car stat, upgradable): an extra small torque on the
  chassis while airborne, clamped to a max angular speed, so the player can balance jumps.
- **Brake / reverse**: brake torque opposes wheel spin; once nearly stopped it becomes reverse torque.

### 2.3 Collision and contact
- Terrain = polylines of **one-sided segments** (normal on the solid side).
  One-sided segments make loops, tunnels and ceilings possible.
- Wheel (circle) vs segment and chassis (box/polygon) vs segment.
- **Sequential-impulse solver** (8–10 iterations): normal impulse with restitution,
  **Coulomb friction** `|Ft| ≤ μ·Fn` on the tangent, Baumgarte/position correction
  to stop sinking. Tyre grip = `μ` (car stat × surface: asphalt 1.0, sand 0.7, snow 0.5, ice 0.15).
- Friction at the contact point drives the car forward, so traction, wheel spin
  on ice and loss of grip on steep slopes all happen naturally.
- **Roof sensor → explosion = level lost**: a sensor along the cabin roof. If the car
  lands or falls **upside down** (roof touches the ground, or the chassis stays past
  ~120° from upright while touching the ground for 0.3 s) the car **explodes** and the
  level is lost. Falling below the level's kill-height (a pit) is also a loss.
- **Explosion**: the 3 bodies are released from their joints and get an outward impulse
  (the wheels fly off and the chassis is thrown up and spinning), with a pixel fireball,
  smoke, debris, screen shake, a boom sound and a short slow-motion. About 1.5 s later
  the "Έχασες!" (You lost) panel appears with **Ξανά** (Retry, also a single key or tap)
  and **Μενού** (Menu). Coins collected in a lost run are **not** kept, which keeps the
  stakes up; a checkpoint keeps the coins picked up before it.

### 2.4 World-specific physics
- Gravity per world (Moon: 1.62 m/s², with a gameplay multiplier to keep it fun).
- Surface types change `μ` and rolling resistance.
- Dynamic objects: kinematic moving platforms (contacts inherit platform velocity),
  hinged seesaws (revolute joint), collapsing bridge planks (static → dynamic on a timer),
  boost pads (impulse along the surface tangent), springs/trampolines.

### 2.5 Physics acceptance tests (`tests/physics.test.js`)
1. A ball dropped from 10 m lands after `√(2h/g)` ≈ 1.43 s (±2 %).
2. A projectile launched off a ramp follows a parabola matching the analytic range (±3 %).
3. A car at rest on flat ground settles and stops moving; no jitter or energy growth over 60 s.
4. A car on a slope steeper than `atan(μ)` with brakes on slides; below that it holds.
5. Total energy never rises without motor input (restitution ≤ 1, no explosions).
6. Throttle in the air rotates the chassis backwards (sign check of the reaction torque).
7. Same inputs → same result (determinism, needed for ghosts and the daily challenge).
8. A car dropped upside down onto flat ground triggers the explosion/lose event;
   a car landing on its wheels after a hard jump does not.

---

## 3. Steps

Every step ends with: tests pass → quick check in the browser → **git commit**.
Model column = who does the work (the main session reviews every step).
**Opus** for physics and balancing, **Sonnet** for normal feature work, **Haiku** for mechanical/data work.

| # | Step | Content | Model | Done when |
|---|---|---|---|---|
| 0 | Scaffold | Plan, git, folder layout, `index.html`, dev-server config, empty game loop | Opus (this step) | Commit "plan + scaffold" |
| 1 | Physics engine | vec2 math, bodies, circle/polygon/segment shapes, one-sided segment collision, impulse solver with friction, prismatic spring joint, revolute joint, fixed timestep | **Opus** | All 8 physics tests pass |
| 2 | Drivable prototype | Car (3 bodies + motor + air control), terrain builder from simple segments, keyboard input, camera with look-ahead, debug renderer (lines/circles), upside-down detection → explosion (bodies fly apart) → lose → instant restart | **Opus** | The yellow car drives over hills and ramps and feels right; tuned by playing |
| 3 | Level system | Level data schema (segment generators: flat, ramp, hill, gap, steps, loop, bumps), coins, finish flag, checkpoints, timer, 1–3 stars, trick detection (flips, airtime, perfect landing), HUD, 3 sample levels | Sonnet | 3 test levels playable from start to finish |
| 4 | Pixel art & juice | Palettes, car/driver/coin/flag sprites, textured ground, 3-layer parallax per world, particles (dust, sparks, coin pop), pixel explosion (fireball, smoke, flying debris), "Έχασες!" panel, screen shake, slow-motion on big jumps, finish celebration | Sonnet | Game looks pixel-art, no debug lines |
| 5 | Audio | Engine sound (pitch follows wheel RPM), landing, coin, explosion, flip, finish, UI clicks; small chiptune sequencer with one track per world; mute and volumes | Haiku (SFX tables) + Sonnet (engine and sequencer) | Sounds play, can be muted |
| 6 | Menus & save | State machine, main menu, world map, level select with stars and locks, pause, results screen, settings, versioned localStorage save | Sonnet | Full menu flow; progress survives reload |
| 7 | Cars & upgrades | 7 cars as data (mass, size, wheel radius, torque curve, top speed, grip μ, spring k/c, air control), garage UI with stat bars, 5 upgrade levels × 5 stats, coin economy | Sonnet (UI) + **Opus** (stat balancing with tests) | Each car feels clearly different; `economy.test.js` checks prices against coins earnable |
| 8 | Special mechanics | Moving platforms, seesaws, collapsing bridges, boost pads, springs, ice/sand/snow surfaces, low gravity, lava | **Opus** (physics objects) + Sonnet (visuals) | Each mechanic has a test level |
| 9 | Worlds & levels | 5 worlds × 8 hand-made levels (+ optional Volcano): Countryside, Desert, Snow, City/Construction, Moon. Each world introduces its mechanic in level 1 and ends with a "boss" level | Sonnet (one subagent per world, run in parallel) | `levels.test.js`: valid geometry, reachable finish; a headless bot finishes each level with the starter car + reasonable upgrades; manual playtest |
| 10 | Mini-games | Long Jump, Ghost Time Trial (recorded inputs, deterministic replay), Coin Rush (endless seeded terrain + fuel), Stunt Challenge (60 s flips), Daily Challenge (date-seeded) | Sonnet | All 5 playable and give coins |
| 11 | Meta & addictiveness | Daily login reward with streak, achievements, personal records, unlock pacing (always something close to buy) | Sonnet; Haiku for achievement data | Balance check passes |
| 12 | Mobile & polish | Touch buttons, fullscreen, responsive scaling, orientation hint, performance pass, first-level tutorial hints | Sonnet | Works on a phone-size viewport at 60 FPS |
| 13 | Release build | esbuild bundle into one standalone `dist/index.html` that opens with a double-click; final bug-bash; README in Greek | Haiku (build/README) + Opus (final review) | The file plays offline |
| 17 | Graphics and music | Scenery per world (`src/render/scenes/`), built loops, steep end hills instead of walls, pixel HUD and icons, car details and driver, surface effects; full songs with sections, music that follows the driving | Opus, Sonnet for four sceneries | Each world is recognisable from one screenshot or ten seconds of music; all tests pass |
| 18 | Loops and cars | Pseudo-3D loops (a ribbon with depth the car winds through, picture only: the physics stays flat), camera that follows the car in loops taller than the screen, seven redrawn cars with clean rotation | Opus | The car stays in view in every loop (`tests/loops.test.js`); cars match the backgrounds in detail |
| 19 | Rope bridges | Swaying bridges of loose timbers (`src/game/ropebridge.js`: a chain of knots pushed by the wheels), a ramp at both ends, in 19 levels; ghosts of changed tracks are dropped | Opus | Every car gets over at any speed, jumps at both ends and is shaken on the way (`tests/ropebridge.test.js`) |
| 20 | English and comfort | English texts (`src/core/i18n.js`, `en.js`) with a language button, going on from the last flag by default, garage arrows pick the car, code 0666 (levels only), wilder rope bridges whose ropes catch a tipping car | Opus | No Greek left on any English screen (`tests/i18n.test.js`); no crash in 576 bridge crossings |

### Order and dependencies
- 1 → 2 → 3 is the critical path (everything depends on the car feel).
- After 3, steps 4 (art), 5 (audio) and 6 (menus) do not depend on each other and could run in parallel sessions.
- 7 and 8 need 3; 9 needs 7 and 8; 10 and 11 need 6 and 7.

---

## 4. Design data (first draft, tuned in steps 2 and 7)

### Cars
| Car | Mass | Top speed | Accel | Grip μ | Suspension | Air control | Price |
|---|---|---|---|---|---|---|---|
| Κιτρινάκι (light yellow #F6E27A) | 300 kg | ●●●○○ | ●●●○○ | 1.0 | ●●●○○ | ●●●○○ | free |
| Τζιπ | 450 kg | ●●○○○ | ●●○○○ | 1.3 | ●●●●● | ●●○○○ | 600 |
| Mini | 180 kg | ●●●○○ | ●●●●○ | 0.9 | ●●○○○ | ●●●●● | 1 200 |
| Αγωνιστικό | 250 kg | ●●●●● | ●●●●○ | 0.8 | ●○○○○ | ●●○○○ | 2 500 |
| Τέρας (monster truck) | 700 kg | ●●○○○ | ●●●○○ | 1.2 | ●●●●● | ●○○○○ | 4 000 |
| Σεληνάκατος (moon buggy) | 200 kg | ●●●○○ | ●●○○○ | 1.0 | ●●●●○ | ●●●●○ | 5 500 |
| Μπανιέρα (secret) | ? | fun | fun | — | — | — | free after 50 flips |

### Upgrades (per car, 5 levels each)
Engine (torque + top speed), Tyres (μ), Suspension (travel, damping), Air control, Coin magnet.
Price = 40 × (1 + car price / 6000) × 1.6^(level−1). Final numbers live in `src/cars/`; `tests/cars.test.js` and `tests/economy.test.js` check them (each car finishes world 1 stock and maxed; the k-th car is affordable around the end of world k).

### Worlds
| World | Gravity | Surface | New mechanic | Mood |
|---|---|---|---|---|
| 1 Εξοχή | 9.81 | grass/dirt | basics, ramps, gaps | green, easy |
| 2 Έρημος | 9.81 | sand (μ↓, rolling res ↑) | long jumps, dunes, boost pads | orange |
| 3 Χιόνια | 9.81 | snow/ice (μ 0.5 / 0.15) | slippery slopes, icicles | blue/white |
| 4 Πόλη/Εργοτάξιο | 9.81 | asphalt/steel | moving platforms, seesaws, cranes | grey/yellow |
| 5 Φεγγάρι | 1.62 × gameplay factor | regolith | low gravity, craters, long air time | purple/black |
| 6 Ηφαίστειο (optional) | 9.81 | rock | collapsing bridges, lava | red |

---

## 5. Working rules
- One commit per finished step (or sub-step), message `Step N: <summary>`.
- No step is called done with failing tests.
- Subagents get a self-contained brief: the files to touch, the interfaces to keep, how to test.
- The main session reviews each subagent's diff before committing.
