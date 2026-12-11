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

| #   | Game              | Kind      | Levels before → after | New mechanic / fun upgrade                                                  | Status           |
| --- | ----------------- | --------- | --------------------- | --------------------------------------------------------------------------- | ---------------- |
| 1   | Starbreaker       | levels    | 20 → 30               | Steel and drifting steel shutters; aim guide; dry-spell catch refill; juice | done (batch 1)   |
| 2   | Neon Snake        | levels    | 20 → 30               | Portal pads (also doors in walls); warp rings                               | done (batch 1)   |
| 3   | Pinball Pocket    | non-level | one table             | Missions → ramp jackpot, combos, extra balls (max 3), ball save, juice      | done (batch 1)   |
| 4   | Paddle Duel       | non-level | single match          | Four CPU tiers with edge aim, rally heat, ion targets, sparks and shake     | batch 2 (review) |
| 5   | Meteor Drift      | levels    | 22 → 32               | Gravity wells with solid cores that pull ship, rocks and shots              | batch 2 (review) |
| 6   | Pixel Rally       | non-level | one course            | Slipstream, clean-pass combos, medals with a gold pace ghost, splits        | batch 2 (review) |
| 7   | Ember Knights     | levels    | 20                    |                                                                             | next (batch 3)   |
| 8   | Bomb Garden       | levels    | 22                    |                                                                             | next (batch 3)   |
| 9   | Dungeon Dash      | levels    | 20                    |                                                                             | next (batch 3)   |
| 10  | Sky Raiders       | levels    | 24                    |                                                                             | remaining        |
| 11  | Iron Bastion      | levels    | 24                    |                                                                             | remaining        |
| 12  | Orbit Invaders    | levels    | 20                    |                                                                             | remaining        |
| 13  | River Hop         | levels    | 20                    |                                                                             | remaining        |
| 14  | Bubble Pop        | levels    | 20                    |                                                                             | remaining        |
| 15  | Blockfall         | levels    | 20                    |                                                                             | remaining        |
| 16  | Gem Match         | levels    | 20                    |                                                                             | remaining        |
| 17  | Minefield         | levels    | 20                    |                                                                             | remaining        |
| 18  | Crate Keeper      | levels    | 20                    |                                                                             | remaining        |
| 19  | Memory Grove      | levels    | 20                    |                                                                             | remaining        |
| 20  | Lantern Climber   | non-level | one tower             |                                                                             | remaining        |
| 21  | Gravity Courier   | levels    | 20                    |                                                                             | remaining        |
| 22  | Grapnel Gorge     | levels    | 20                    |                                                                             | remaining        |
| 23  | Wallrunner Relay  | levels    | 20                    |                                                                             | remaining        |
| 24  | Clockwork Bridge  | levels    | 20                    |                                                                             | remaining        |
| 25  | Glider Ridge      | levels    | 20                    |                                                                             | remaining        |
| 26  | Burrow Rescue     | levels    | 20                    |                                                                             | remaining        |
| 27  | Raft Rush         | levels    | 20                    |                                                                             | remaining        |
| 28  | Shield Sentinel   | levels    | 20                    |                                                                             | remaining        |
| 29  | Dash Duelist      | levels    | 20                    |                                                                             | remaining        |
| 30  | Tether Twins      | levels    | 20                    |                                                                             | remaining        |
| 31  | Vine Warden       | levels    | 20                    |                                                                             | remaining        |
| 32  | Magnet Marauder   | levels    | 25                    |                                                                             | remaining        |
| 33  | Echo Hunter       | levels    | 20                    |                                                                             | remaining        |
| 34  | Frost Forge       | levels    | 22                    |                                                                             | remaining        |
| 35  | Mimic Vault       | levels    | 22                    |                                                                             | remaining        |
| 36  | Orbit Gardener    | levels    | 24                    |                                                                             | remaining        |
| 37  | Comet Catcher     | levels    | 22                    |                                                                             | remaining        |
| 38  | Conveyor Chef     | levels    | 22                    |                                                                             | remaining        |
| 39  | Firefly Trail     | levels    | 24                    |                                                                             | remaining        |
| 40  | Rail Switch       | levels    | 20                    |                                                                             | remaining        |
| 41  | Tilt Lab          | levels    | 22                    |                                                                             | remaining        |
| 42  | Snowball Siege    | levels    | 30 floors             |                                                                             | remaining        |
| 43  | Stacksmith        | levels    | 22                    |                                                                             | remaining        |
| 44  | Traffic Conductor | levels    | 20                    |                                                                             | remaining        |
| 45  | Mirror Lab        | levels    | 22                    |                                                                             | remaining        |
| 46  | Circuit Weaver    | levels    | 24                    |                                                                             | remaining        |
| 47  | Tide Lock         | levels    | 22                    |                                                                             | remaining        |
| 48  | Phase Tiles       | levels    | 26                    |                                                                             | remaining        |
| 49  | Weightworks       | levels    | 24                    |                                                                             | remaining        |
| 50  | Pixel Parkour     | Rust/WASM | endless run           | Stability, feel and touch; rebuild per docs/PARKOUR.md                      | remaining        |

Level counts marked "before" come from the final-review records and must be re-checked against the source when a game's batch starts.

## Shared changes

- `src/style.css`: on narrow phones the touch buttons were 41 px; they are now at least 44 px (found by the batch 1 phone check).

## Batches

- [Batch 1](batch-01/ACCEPTANCE.md): Starbreaker, Neon Snake, Pinball Pocket.
- [Batch 2](batch-02/ACCEPTANCE.md): Meteor Drift, Paddle Duel, Pixel Rally.
