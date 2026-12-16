# Production-quality and content expansion pass

Started 2026-12-11 at Shuai's request. Goal: every one of the 50 games runs flawlessly on desktop (keyboard) and phones (touch, portrait and landscape), feels good to play, and every level-based game gains **at least 10 levels and at least one new mechanic**, ending in a finale that combines its mechanics. Non-level games get comparable fun upgrades (missions, combos, events, modes).

This file is the resume point for a fresh session. Update it after every batch.

## Process

- At most three games per batch, in the order below. A batch is done when its games pass their focused tests, an independent review, and the browser check; then `npm test` (about 37 minutes on 4 cores) must pass before the next batch starts.
- Every new level is proved beatable by a deterministic test that reaches and finishes it (planning bots that read only `getState()` and send real input).
- Saved progress keeps working: level counts only grow, `env.progress.unlocked()` values from the old release open the level select, and clearing the old last level unlocks the first new one.
- Browser evidence: run `npm run dev`, then `node docs/quality/expansion/browser-check.mjs docs/quality/expansion/batch-NN <id> ...`. It plays each game with real input in four sessions (desktop keyboard in English and Chinese, a Pixel 7 phone in portrait Chinese and in landscape English with touch emulation), records overlay text, console errors, scroll/zoom, overflow and touch-button sizes, takes screenshots, and opens the last level through the level select from saved progress. Policies live in `browser-policies.mjs`.
- Environment notes: the repo needs Node 24 (the cloud container ships Node 22; install a Node 24 tarball). Playwright and Chromium are machine tools, resolved from the global modules.

## Status

Legend: done = merged into this branch with tests, review and browser evidence; next = the upcoming batch.

| #   | Game              | Kind      | Levels before → after | New mechanic / fun upgrade                                                  | Status          |
| --- | ----------------- | --------- | --------------------- | --------------------------------------------------------------------------- | --------------- |
| 1   | Starbreaker       | levels    | 20 → 30               | Steel and drifting steel shutters; aim guide; dry-spell catch refill; juice | done (batch 1)  |
| 2   | Neon Snake        | levels    | 20 → 30               | Portal pads (also doors in walls); warp rings                               | done (batch 1)  |
| 3   | Pinball Pocket    | non-level | one table             | Missions → ramp jackpot, combos, extra balls (max 3), ball save, juice      | done (batch 1)  |
| 4   | Paddle Duel       | non-level | single match          | Four CPU tiers with edge aim, rally heat, ion targets, sparks and shake     | done (batch 2)  |
| 5   | Meteor Drift      | levels    | 22 → 32               | Gravity wells with solid cores that pull ship, rocks and shots              | done (batch 2)  |
| 6   | Pixel Rally       | non-level | one course            | Slipstream, clean-pass combos, medals with a gold pace ghost, splits        | done (batch 2)  |
| 7   | Ember Knights     | levels    | 20 → 30               | Fire grates that glow, then flare under both fighters                       | done (batch 3)  |
| 8   | Bomb Garden       | levels    | 22 → 32               | Hedges that burn and grow back, never boxing anyone in                      | done (batch 3)  |
| 9   | Dungeon Dash      | levels    | 20 → 30               | Powder kegs (sword or arrow lit, chain) and cracked walls                   | done (batch 3)  |
| 10  | Sky Raiders       | levels    | 24 → 34               | Sky mines that blast rounds and raiders and chain; ramming one hurts        | done (batch 4)  |
| 11  | Iron Bastion      | levels    | 24 → 34               | Ricochet plates that bounce every shell, banked shots and own rebounds      | done (batch 4)  |
| 12  | Orbit Invaders    | levels    | 20 → 30               | Shield projectors that screen nearby ships until shot down                  | done (batch 4)  |
| 13  | River Hop         | levels    | 20 → 30               | Stepping stones that sink under a standing frog, then rise again            | done (batch 5)  |
| 14  | Bubble Pop        | levels    | 20 → 30               | Puffers that burst when a match touches them and pop the ring around them   | done (batch 5)  |
| 15  | Blockfall         | levels    | 20 → 30               | A rising floor that pushes up a gapped rubble row every few pieces          | done (batch 5)  |
| 16  | Gem Match         | levels    | 20 → 30               | Seed pods: never match, swap with any gem, harvested on the bottom row      | done (batch 6)  |
| 17  | Minefield         | levels    | 20 → 30               | Cross sensors that count two tiles straight out in four directions          | done (batch 6)  |
| 18  | Crate Keeper      | levels    | 20 → 30               | Pits that stop the worker and swallow one crate to become floor             | done (batch 6)  |
| 19  | Memory Grove      | levels    | 20 → 30               | Wind gusts that swap two hidden unmatched cards every few turns             | done (batch 7)  |
| 20  | Lantern Climber   | non-level | one tower             | Ascent chains up to ×4, embers above the climb, gold/silver/bronze medals   | done (batch 7)  |
| 21  | Gravity Courier   | levels    | 20 → 30               | Still-air bands with no field: the courier drifts on carried speed          | done (batch 7)  |
| 22  | Grapnel Gorge     | levels    | 20 → 30               | Cracked anchors that crumble a set time after the hook; momentum carries on | done (batch 8)  |
| 23  | Wallrunner Relay  | levels    | 20 → 30               | Springboards: a jump from the coil launches about twice as high             | done (batch 8)  |
| 24  | Clockwork Bridge  | levels    | 20 → 30               | Weight plates driven by the player or a dropped key that pins them down     | done (batch 8)  |
| 25  | Glider Ridge      | levels    | 20 → 30               | Rain cells: downdraft columns that sink the glider; the cue steers round    | done (batch 9)  |
| 26  | Burrow Rescue     | levels    | 20 → 30               | Blasting charges that open rock in a plus after a fuse; back off two tiles  | done (batch 9)  |
| 27  | Raft Rush         | levels    | 20 → 30               | Rope ferries shuttling bank to bank; bumps judged on closing speed          | done (batch 9)  |
| 28  | Shield Sentinel   | levels    | 20 → 30               | Ward crystals that make linked foes immune until bashed                     | done (batch 10) |
| 29  | Dash Duelist      | levels    | 20 → 30               | Stone pillars that block attacks and steps; halls with fewer dash charges   | done (batch 10) |
| 30  | Tether Twins      | levels    | 20 → 30               | One-way flaps: robots pass only along the arrow, the cable slips under      | done (batch 10) |
| 31  | Vine Warden       | levels    | 20 → 30               | Lane levers that swing a gate between two pest lanes                        | done (batch 11) |
| 32  | Magnet Marauder   | levels    | 25 → 35               | Mag-rails that carry loose metal along a track                              | done (batch 11) |
| 33  | Echo Hunter       | levels    | 20 → 30               | Echo crystals that re-ring your sonar and lure crawlers                     | done (batch 11) |
| 34  | Frost Forge       | levels    | 22 → 32               | Glass lenses that crack over a 60C jump: step them up on the warm plate     | done (batch 12) |
| 35  | Mimic Vault       | levels    | 22 → 32               | Veils that stop you but not your echo, which walks on to unreachable plates | done (batch 12) |
| 36  | Orbit Gardener    | levels    | 24 → 34               | Vine beds that grow a new transfer gate where they are planted              | done (batch 12) |
| 37  | Comet Catcher     | levels    | 22 → 32               | Shuttle bins that ride a rail between two stops: meet the cart at its stop  | done (batch 13) |
| 38  | Conveyor Chef     | levels    | 22 → 32               | Sauce pumps on the belt: X turns one on and what leaves it gets sauced      | done (batch 13) |
| 39  | Firefly Trail     | levels    | 24 → 34               | Blinking fireflies, caught only while they glow; a dark one is startled     | done (batch 13) |
| 40  | Rail Switch       | levels    | 20 → 30               | Spring points that snap back after each train: re-flip them every time      | done (batch 14) |
| 41  | Tilt Lab          | levels    | 22 → 32               | Warp tubes: a marble entering one mouth rolls out of its twin, same speed   | done (batch 14) |
| 42  | Snowball Siege    | levels    | 30 → 40 floors        | Hot coals that melt snowed foes and resting snowballs fast                  | done (batch 14) |
| 43  | Stacksmith        | levels    | 22 → 32               | Glass crates: light, but crack under more than 14 t resting on one crate    | done (batch 15) |
| 44  | Traffic Conductor | levels    | 20 → 30               | Level crossings: barriers close an exit road while each train passes        | done (batch 15) |
| 45  | Mirror Lab        | levels    | 22 → 32               | Blue and gold filters: tinted sensors light only to their own colour        | done (batch 15) |
| 46  | Circuit Weaver    | levels    | 24 → 34               | Gears: tiles with the same gear letter turn together on every press         | done (batch 16) |
| 47  | Tide Lock         | levels    | 22 → 32               | Cargo quays: a boat loads or unloads mid-route and its draught changes      | done (batch 16) |
| 48  | Phase Tiles       | levels    | 26 → 36               | Reverse tiles: a press turns them one phase back instead of on              | done (batch 16) |
| 49  | Weightworks       | levels    | 24 → 34               | Balloons: tray pieces that pull their peg up; outpulled hanging beams float | done (batch 17) |
| 50  | Pixel Parkour     | Rust/WASM | endless run           | Clean-clear streak bonus with HUD, toasts and a saved best; rebuilt         | done (batch 17) |

Level counts marked "before" come from the final-review records and must be re-checked against the source when a game's batch starts.

## Shared changes

- `src/style.css`: on narrow phones the touch buttons were 41 px; they are now at least 44 px (found by the batch 1 phone check).

## Batches

- [Batch 1](batch-01/ACCEPTANCE.md): Starbreaker, Neon Snake, Pinball Pocket.
- [Batch 2](batch-02/ACCEPTANCE.md): Meteor Drift, Paddle Duel, Pixel Rally.
- [Batch 3](batch-03/ACCEPTANCE.md): Dungeon Dash, Ember Knights, Bomb Garden.
- [Batch 4](batch-04/ACCEPTANCE.md): Sky Raiders, Iron Bastion, Orbit Invaders.
- [Batch 5](batch-05/ACCEPTANCE.md): River Hop, Bubble Pop, Blockfall.
- [Batch 6](batch-06/ACCEPTANCE.md): Gem Match, Minefield, Crate Keeper.
- [Batch 7](batch-07/ACCEPTANCE.md): Memory Grove, Lantern Climber, Gravity Courier.
- [Batch 8](batch-08/ACCEPTANCE.md): Grapnel Gorge, Wallrunner Relay, Clockwork Bridge.
- [Batch 9](batch-09/ACCEPTANCE.md): Glider Ridge, Burrow Rescue, Raft Rush.
- [Batch 10](batch-10/ACCEPTANCE.md): Shield Sentinel, Dash Duelist, Tether Twins.
- [Batch 11](batch-11/ACCEPTANCE.md): Vine Warden, Magnet Marauder, Echo Hunter.
- [Batch 12](batch-12/ACCEPTANCE.md): Frost Forge, Mimic Vault, Orbit Gardener.
- [Batch 13](batch-13/ACCEPTANCE.md): Comet Catcher, Conveyor Chef, Firefly Trail.
- [Batch 14](batch-14/ACCEPTANCE.md): Rail Switch, Tilt Lab, Snowball Siege.
- [Batch 15](batch-15/ACCEPTANCE.md): Stacksmith, Mirror Lab, Traffic Conductor.
- [Batch 16](batch-16/ACCEPTANCE.md): Circuit Weaver, Tide Lock, Phase Tiles.
- [Batch 17](batch-17/ACCEPTANCE.md): Weightworks, Pixel Parkour.
- [Final report](FINAL-REPORT.md): per-game table, checks, what was not verified and what is unmet.
