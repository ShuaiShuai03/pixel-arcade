# Final report: production-quality and content expansion pass

Date: 2026-12-14. Branch `claude/project-thread-921x6e`. Batches 1-12 merged in #1, batches 13-15 in #2, batches 16-17 are in draft #3.

## Result

All 50 games went through a batch: 45 level-based JavaScript games gained at least 10 new levels each, plus a new mechanic that is introduced gently, then remixed, and combined in a finale. The four non-level JavaScript games (Pinball Pocket, Paddle Duel, Pixel Rally, Lantern Climber) and Pixel Parkour (Rust/WASM) gained fun upgrades instead. Every new level is proved beatable by a deterministic full-playthrough test that reads only `getState()` and sends real input. Each new mechanic is probed both ways: on and off, or bots that ignore it fail where it matters. Old saves keep working, and finished campaigns now store one past the last level, so later expansions open their first new level. Each batch had an independent review whose findings were fixed or documented, plus browser acceptance on desktop keyboard (en, zh) and an emulated Pixel 7 by touch (portrait zh, landscape en).

## Done-when checks (final state, `3123619`)

| Check                   | Result                                                                                                                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm test`              | 3,859 of 3,859 pass (on `95789c8`; later commits change only docs and browser policies)                                                                                                                                                                                                          |
| `npm run test:coverage` | passes: the same command split into two halves with `--test-shard` (one run takes longer than the 2-hour tool limit). Shard 1: 2,076 of 2,076, lines 96.25%, branches 94.72%, functions 95.53%. Shard 2: 1,783 of 1,783, lines 93.85%, branches 93.86%, functions 93.90%. Together, 3,859 tests. |
| `npm run check`         | passes (245 JavaScript files, 49 games, local links, Pixel Parkour WASM)                                                                                                                                                                                                                         |
| `npm run format:check`  | passes once the uncommitted `tests/.scratch/` working folder is removed (it was deleted at the end of the pass)                                                                                                                                                                                  |
| `npm run build`         | passes (static site in `dist/`)                                                                                                                                                                                                                                                                  |
| Parkour                 | `cargo test` 105 of 105, native and WASM clippy, `cargo fmt --check`, web tests 15 of 15, rebuilt with `tools/build-parkour.mjs`                                                                                                                                                                 |

## Per-game table

| #   | Game              | Kind      | Levels before → after | New mechanic / upgrade                                                      | Batch evidence                     |
| --- | ----------------- | --------- | --------------------- | --------------------------------------------------------------------------- | ---------------------------------- |
| 1   | Starbreaker       | levels    | 20 → 30               | Steel and drifting steel shutters; aim guide; dry-spell catch refill; juice | [batch 1](batch-01/ACCEPTANCE.md)  |
| 2   | Neon Snake        | levels    | 20 → 30               | Portal pads (also doors in walls); warp rings                               | [batch 1](batch-01/ACCEPTANCE.md)  |
| 3   | Pinball Pocket    | non-level | one table             | Missions → ramp jackpot, combos, extra balls (max 3), ball save, juice      | [batch 1](batch-01/ACCEPTANCE.md)  |
| 4   | Paddle Duel       | non-level | single match          | Four CPU tiers with edge aim, rally heat, ion targets, sparks and shake     | [batch 2](batch-02/ACCEPTANCE.md)  |
| 5   | Meteor Drift      | levels    | 22 → 32               | Gravity wells with solid cores that pull ship, rocks and shots              | [batch 2](batch-02/ACCEPTANCE.md)  |
| 6   | Pixel Rally       | non-level | one course            | Slipstream, clean-pass combos, medals with a gold pace ghost, splits        | [batch 2](batch-02/ACCEPTANCE.md)  |
| 7   | Ember Knights     | levels    | 20 → 30               | Fire grates that glow, then flare under both fighters                       | [batch 3](batch-03/ACCEPTANCE.md)  |
| 8   | Bomb Garden       | levels    | 22 → 32               | Hedges that burn and grow back, never boxing anyone in                      | [batch 3](batch-03/ACCEPTANCE.md)  |
| 9   | Dungeon Dash      | levels    | 20 → 30               | Powder kegs (sword or arrow lit, chain) and cracked walls                   | [batch 3](batch-03/ACCEPTANCE.md)  |
| 10  | Sky Raiders       | levels    | 24 → 34               | Sky mines that blast rounds and raiders and chain; ramming one hurts        | [batch 4](batch-04/ACCEPTANCE.md)  |
| 11  | Iron Bastion      | levels    | 24 → 34               | Ricochet plates that bounce every shell, banked shots and own rebounds      | [batch 4](batch-04/ACCEPTANCE.md)  |
| 12  | Orbit Invaders    | levels    | 20 → 30               | Shield projectors that screen nearby ships until shot down                  | [batch 4](batch-04/ACCEPTANCE.md)  |
| 13  | River Hop         | levels    | 20 → 30               | Stepping stones that sink under a standing frog, then rise again            | [batch 5](batch-05/ACCEPTANCE.md)  |
| 14  | Bubble Pop        | levels    | 20 → 30               | Puffers that burst when a match touches them and pop the ring around them   | [batch 5](batch-05/ACCEPTANCE.md)  |
| 15  | Blockfall         | levels    | 20 → 30               | A rising floor that pushes up a gapped rubble row every few pieces          | [batch 5](batch-05/ACCEPTANCE.md)  |
| 16  | Gem Match         | levels    | 20 → 30               | Seed pods: never match, swap with any gem, harvested on the bottom row      | [batch 6](batch-06/ACCEPTANCE.md)  |
| 17  | Minefield         | levels    | 20 → 30               | Cross sensors that count two tiles straight out in four directions          | [batch 6](batch-06/ACCEPTANCE.md)  |
| 18  | Crate Keeper      | levels    | 20 → 30               | Pits that stop the worker and swallow one crate to become floor             | [batch 6](batch-06/ACCEPTANCE.md)  |
| 19  | Memory Grove      | levels    | 20 → 30               | Wind gusts that swap two hidden unmatched cards every few turns             | [batch 7](batch-07/ACCEPTANCE.md)  |
| 20  | Lantern Climber   | non-level | one tower             | Ascent chains up to ×4, embers above the climb, gold/silver/bronze medals   | [batch 7](batch-07/ACCEPTANCE.md)  |
| 21  | Gravity Courier   | levels    | 20 → 30               | Still-air bands with no field: the courier drifts on carried speed          | [batch 7](batch-07/ACCEPTANCE.md)  |
| 22  | Grapnel Gorge     | levels    | 20 → 30               | Cracked anchors that crumble a set time after the hook; momentum carries on | [batch 8](batch-08/ACCEPTANCE.md)  |
| 23  | Wallrunner Relay  | levels    | 20 → 30               | Springboards: a jump from the coil launches about twice as high             | [batch 8](batch-08/ACCEPTANCE.md)  |
| 24  | Clockwork Bridge  | levels    | 20 → 30               | Weight plates driven by the player or a dropped key that pins them down     | [batch 8](batch-08/ACCEPTANCE.md)  |
| 25  | Glider Ridge      | levels    | 20 → 30               | Rain cells: downdraft columns that sink the glider; the cue steers round    | [batch 9](batch-09/ACCEPTANCE.md)  |
| 26  | Burrow Rescue     | levels    | 20 → 30               | Blasting charges that open rock in a plus after a fuse; back off two tiles  | [batch 9](batch-09/ACCEPTANCE.md)  |
| 27  | Raft Rush         | levels    | 20 → 30               | Rope ferries shuttling bank to bank; bumps judged on closing speed          | [batch 9](batch-09/ACCEPTANCE.md)  |
| 28  | Shield Sentinel   | levels    | 20 → 30               | Ward crystals that make linked foes immune until bashed                     | [batch 10](batch-10/ACCEPTANCE.md) |
| 29  | Dash Duelist      | levels    | 20 → 30               | Stone pillars that block attacks and steps; halls with fewer dash charges   | [batch 10](batch-10/ACCEPTANCE.md) |
| 30  | Tether Twins      | levels    | 20 → 30               | One-way flaps: robots pass only along the arrow, the cable slips under      | [batch 10](batch-10/ACCEPTANCE.md) |
| 31  | Vine Warden       | levels    | 20 → 30               | Lane levers that swing a gate between two pest lanes                        | [batch 11](batch-11/ACCEPTANCE.md) |
| 32  | Magnet Marauder   | levels    | 25 → 35               | Mag-rails that carry loose metal along a track                              | [batch 11](batch-11/ACCEPTANCE.md) |
| 33  | Echo Hunter       | levels    | 20 → 30               | Echo crystals that re-ring your sonar and lure crawlers                     | [batch 11](batch-11/ACCEPTANCE.md) |
| 34  | Frost Forge       | levels    | 22 → 32               | Glass lenses that crack over a 60C jump: step them up on the warm plate     | [batch 12](batch-12/ACCEPTANCE.md) |
| 35  | Mimic Vault       | levels    | 22 → 32               | Veils that stop you but not your echo, which walks on to unreachable plates | [batch 12](batch-12/ACCEPTANCE.md) |
| 36  | Orbit Gardener    | levels    | 24 → 34               | Vine beds that grow a new transfer gate where they are planted              | [batch 12](batch-12/ACCEPTANCE.md) |
| 37  | Comet Catcher     | levels    | 22 → 32               | Shuttle bins that ride a rail between two stops: meet the cart at its stop  | [batch 13](batch-13/ACCEPTANCE.md) |
| 38  | Conveyor Chef     | levels    | 22 → 32               | Sauce pumps on the belt: X turns one on and what leaves it gets sauced      | [batch 13](batch-13/ACCEPTANCE.md) |
| 39  | Firefly Trail     | levels    | 24 → 34               | Blinking fireflies, caught only while they glow; a dark one is startled     | [batch 13](batch-13/ACCEPTANCE.md) |
| 40  | Rail Switch       | levels    | 20 → 30               | Spring points that snap back after each train: re-flip them every time      | [batch 14](batch-14/ACCEPTANCE.md) |
| 41  | Tilt Lab          | levels    | 22 → 32               | Warp tubes: a marble entering one mouth rolls out of its twin, same speed   | [batch 14](batch-14/ACCEPTANCE.md) |
| 42  | Snowball Siege    | levels    | 30 → 40 floors        | Hot coals that melt snowed foes and resting snowballs fast                  | [batch 14](batch-14/ACCEPTANCE.md) |
| 43  | Stacksmith        | levels    | 22 → 32               | Glass crates: light, but crack under more than 14 t resting on one crate    | [batch 15](batch-15/ACCEPTANCE.md) |
| 44  | Traffic Conductor | levels    | 20 → 30               | Level crossings: barriers close an exit road while each train passes        | [batch 15](batch-15/ACCEPTANCE.md) |
| 45  | Mirror Lab        | levels    | 22 → 32               | Blue and gold filters: tinted sensors light only to their own colour        | [batch 15](batch-15/ACCEPTANCE.md) |
| 46  | Circuit Weaver    | levels    | 24 → 34               | Gears: tiles with the same gear letter turn together on every press         | [batch 16](batch-16/ACCEPTANCE.md) |
| 47  | Tide Lock         | levels    | 22 → 32               | Cargo quays: a boat loads or unloads mid-route and its draught changes      | [batch 16](batch-16/ACCEPTANCE.md) |
| 48  | Phase Tiles       | levels    | 26 → 36               | Reverse tiles: a press turns them one phase back instead of on              | [batch 16](batch-16/ACCEPTANCE.md) |
| 49  | Weightworks       | levels    | 24 → 34               | Balloons: tray pieces that pull their peg up; outpulled hanging beams float | [batch 17](batch-17/ACCEPTANCE.md) |
| 50  | Pixel Parkour     | Rust/WASM | endless run           | Clean-clear streak bonus with HUD, toasts and a saved best; rebuilt         | [batch 17](batch-17/ACCEPTANCE.md) |

## Not verified

- Only Chromium was used, and touch was emulated on a Pixel 7 profile. No real phones and no other browsers.
- Nobody listened to the sound. The sound calls are checked by the tests, not by ear.
- Browser sessions play each first new level blind, so they mostly end in a loss or reach the time limit. The wins of every new level are proved by the deterministic tests, not in the browser.
- Pixel Parkour's in-run `STREAK` panel was checked by Rust tests and layout arithmetic, not by a screenshot, because blind browser runs never built a streak. The game-over rows were checked by screenshot.

## Unmet or partly met

- **Pixel Parkour in a phone held sideways, outside fullscreen.** The movement buttons sit below the game, so play needs a page scroll (412 px in the check). The Fullscreen button gives a side-column layout with every control on screen. The wrapper page (`public/parkour/index.html` and `parkour.css`) is hand-written and lives only in `public/parkour/`, which the brief says never to hand-edit. Fixing this needs either permission to edit those two wrapper files or a source location for them.
- **Players who finished an old campaign before this pass** stored the old last level, not one past it. They replay that level once to open the new ones. New runs store one past the end. This is the same in every expanded game.
- **Two of the ten Tide Lock cargo locks (27 and 32):** the cheapest plan that ignores cargo still works. The cargo still sets the timing (batch 16).
