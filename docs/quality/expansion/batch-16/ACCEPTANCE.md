# Expansion batch 16: Circuit Weaver, Tide Lock, Phase Tiles

Date: 2026-12-12. Branch `claude/project-thread-921x6e`.

## What changed

| Game           | Fixes                                                                                                                             | Fun and feel                                                                                                                                                            | Levels before → after | New mechanics                                                                                                                                                                                                                      | Tests added                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Circuit Weaver | Board select regridded to nine columns for 34 cells; description mentions gears; the last board saves past the catalog            | Geared tiles wear a small coloured cog, and the cursor frames every twin of the geared tile under it in the gear's colour                                               | 24 → 34               | Gears: tiles that carry the same gear letter (a-d) turn together on every press, so one press can fix a tile and wreck its twin. The solver, hint and press counts treat a gear as one press                                       | Gear parsing and refusals, press-together and presses-to, solver against brute force, in-play press and undo of a whole gear, hint counts, cog and frame drawing; every gear board's gear-free answer is out of reach; optima, greedy, climber and shorts players cover 25-34; old save 24 opens 24; final save 35                                                                                                |
| Tide Lock      | Lock select regridded to eight columns for 32 cells; description says 32 and explains quays; the last lock saves past the catalog | A small crane on each quay flagged in its boat's colour (grey once served); crates on the deck while a boat sits deep; the goal line says where a boat loads or unloads | 22 → 32               | Cargo quays: a boat with a quay changes its draught there. Loading makes it sit deeper, so it waits at the quay until the water floats the new hull, and every chamber after must float it too; unloading makes it lighter at once | Quay parsing, waiting and loading, grounding by the new draught, the planner's quay bit (older locks keep their bit numbers), pack/unpack round trip, snapshot and drawing, cranes side by side; the authored solution of each new lock; the quality file's followers (fast, slow, literal, late, mistaken), crude policies, board reader and screen readers now cover 23-32; old save 22 opens 22; final save 33 |
| Phase Tiles    | Board select moved up for 36 cells (five rows); description explains reverse tiles; the last board saves past the catalog         | Reverse tiles wear a gold back arrow; the press preview shows them stepping back, and the side card adds their rule                                                     | 26 → 36               | Reverse tiles (three-phase boards): any press that reaches one turns it one phase back instead of on. The solver weights each tile by its turn                                                                                     | Reverse parsing and the two-phase refusal, press and undo, solver against brute force, the preview of a reverse tile, snapshot and drawing; on all ten boards the answer that ignores reversal fails; optima curve, greedy and look-ahead bots cover 27-36; old save 26 opens 26; final save 37                                                                                                                   |

New levels:

- Circuit Weaver 25-34: Gear Pair, Geared Detour, Two Gears, Gear Budget, Three Volts Three Gears, Wide Gears, Locked Gears, Gearbox, Tight Gears and the finale Grand Gearwork (gears, bridges, locks, three voltages and a budget).
- Tide Lock 23-32: Quay Call, Unloading Day, Middle Quay, Basin Quay, Tide Quay, Twin Quays, Two-Way Trade, Quay Convoy, Low Quay and the finale Grand Exchange (tide, basin, a loading and an unloading call, three boats).
- Phase Tiles 27-36: Backstitch, Unpicked Seam, Crossed Reversal, Reverse Halo, Turnabout Quilt, Crossroads Back, Knight's Retreat, Inverse Weave, Counter Loom and the finale Grand Reversal (every shape, holes, locks and reverse tiles).

Does each mechanic change outcomes? Circuit Weaver: on every gear board the cheapest gear-free wiring cannot be reached (test). Phase Tiles: on all ten boards the answer computed as if no tile reversed does not solve the board (test). Tide Lock: on 8 of the 10 cargo locks the best plan for the same lock without cargo fails once cargo is back (test asserts at least 8). On lock 27 (Tide Quay) and the finale the cargo still sets the timing (the laden boat only leaves on the high half of the tide), but the cheapest cargo-free plan happens to keep that timing.

## Independent review

One round by a separate reviewer (read-only; ran the three unit files and its own probes). It confirmed the gear solver, the weighted mod-3 solver, the quay rules, the planner bit layout, the pack round trip and that the menus fit.

- H1 Phase Tiles (confirmed): the press preview showed reverse tiles stepping forward. Fixed: the preview uses each tile's turn; a test checks the drawn swatch of a reverse tile.
- M1 Tide Lock: on locks 27 and 32 the cargo does not change the cheapest plan. Kept, as described above; the 8-of-10 test stays.
- M2 all three (by design): players who finished an old campaign stored the old last level and replay it once to open the new ones, as in batches 12-15. New runs now store one past the last level.
- L1 Tide Lock (confirmed): two cranes on one quay overlapped. Fixed: cranes on a shared quay stand 20 px apart (test).
- L2 Phase Tiles (confirmed): the preview square touched the back arrow. Fixed: the arrow moved to the bottom-right corner, where locked tiles carry their padlock (a reverse tile is never locked).
- L3 Tide Lock (confirmed): "loading at the Lock 1". Fixed: numbered chambers read "at Lock 1" (test).
- L4 Tide Lock (not a defect): the reviewer worried a quay on a side branch could pass the route check; routes are built through every chamber between start and dock, so any chamber the check accepts is on the route.
- After the browser run the Phase Tiles shape card still said only "each press: +1"; it now adds the back arrow and its "-1" on boards with reverse tiles.

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium after the review fixes: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Each game opens from saved progress on its first new level, so every run plays the new mechanic blind; the level-select sessions open the last level. Circuit Weaver board 25 has no press budget and Tide Lock lock 23 cannot always be lost by blind toggling, so those sessions run for a fixed 150 s. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`.

| Game           | Session            | Outcome                     | Seconds | Console errors | Scroll / zoom | Overflow px | Smallest touch button |
| -------------- | ------------------ | --------------------------- | ------: | -------------: | ------------- | ----------: | --------------------: |
| circuit-weaver | desktop-en         | still playing at time limit |     150 |              0 | none          |           0 |                   n/a |
| circuit-weaver | desktop-zh         | still playing at time limit |     150 |              0 | none          |           0 |                   n/a |
| circuit-weaver | phone-portrait-zh  | still playing at time limit |     150 |              0 | none          |           0 |                    44 |
| circuit-weaver | phone-landscape-en | still playing at time limit |     150 |              0 | none          |           0 |                    44 |
| circuit-weaver | level-select-en    | opened last level           |       - |              0 | none          |           - |                   n/a |
| tide-lock      | desktop-en         | still playing at time limit |     150 |              0 | none          |           0 |                   n/a |
| tide-lock      | desktop-zh         | 再来一次？                  |      41 |              0 | none          |           0 |                   n/a |
| tide-lock      | phone-portrait-zh  | still playing at time limit |     150 |              0 | none          |           0 |                    44 |
| tide-lock      | phone-landscape-en | One more try?               |     100 |              0 | none          |           0 |                    44 |
| tide-lock      | level-select-en    | opened last level           |       - |              0 | none          |           - |                   n/a |
| phase-tiles    | desktop-en         | One more try?               |      13 |              0 | none          |           0 |                   n/a |
| phase-tiles    | desktop-zh         | 再来一次？                  |      12 |              0 | none          |           0 |                   n/a |
| phase-tiles    | phone-portrait-zh  | 再来一次？                  |      15 |              0 | none          |           0 |                    44 |
| phase-tiles    | phone-landscape-en | One more try?               |      14 |              0 | none          |           0 |                    44 |
| phase-tiles    | level-select-en    | opened last level           |       - |              0 | none          |           - |                   n/a |

## Suite

Unit and quality files after the review fixes: Circuit Weaver 74 and 14, Tide Lock 73 and 18, Phase Tiles 67 and 18, all passing. `npm run check` passes and `npm run format:check` passes bar the uncommitted scratch folder. The full suite on `adb9d2b` (all three games plus the review fixes) passed 3,854 of 3,854; the later shape-card change (`95a7969`) was checked with the Phase Tiles unit file (67 of 67).
