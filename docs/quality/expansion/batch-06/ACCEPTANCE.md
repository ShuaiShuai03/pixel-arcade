# Expansion batch 6: Gem Match, Minefield, Crate Keeper

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game         | Fixes                                                                                                                                 | Fun and feel                                                                                                      | Levels before → after | New mechanics                                                                                                                                                                                     | Tests added                                                                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gem Match    | Garden select regridded for 30 gardens; the end message and description no longer say "twenty"                                        | Sprouting seed-pod sprite, a gold harvest strip along the bottom row, a "SEED POD HARVESTED" cue, a pod goal icon | 20 → 30               | Seed pods: never match, swap with any neighbouring gem (a move each), fall with the board, are picked on the bottom row and replaced from the refill while more are owed; a free remix keeps them | Pods never match; pod swaps; harvest and re-seed; no pod once the goal is met; remix keeps pods; hint prefers a match then a pod step down; pod-only boards remix; draw in EN/ZH; old save at 21; bots 21-30 |
| Minefield    | Field select regridded for 30 fields; the background colour table covers fields 21-30                                                 | Cross sensors wear a plus while covered and a small corner plus beside their number; inspect names a cross clue   | 20 → 30               | Cross sensors on a fixed visible lattice count mines one and two tiles straight out in four directions; flood fill, chord, inspect, first-click safety and the proof engine all read the cross    | Cross geometry; numbers, flood and proofs through the cross; inspect and chord on a cross clue; old fields have none; tips and density curve; old save at 20 unlocks 21; bots clear 21-30 at 30/60/120 Hz    |
| Crate Keeper | Warehouse select regridded to six columns for 30 rooms; the progress strip scales to the room count; the HUD counts docks, not crates | Open pits with a lit rim, a crate that drops in while its push animates, the lid set into the floor afterwards    | 20 → 30               | Pits: stop the worker, swallow one pushed crate and become floor; a room is done when every dock is covered and every pit filled; undo lifts a crate back out                                     | Pit rules and immutability; sink, draw and undo out of a pit; pars against an unpruned search; old save at 21 opens room 21; the replay interpreter fills pits; bots clear 21-30                             |

New levels:

- Gem Match 21-30: Seed Nursery, Twin Pods, Pod and Bloom, Leaf Pods, Pod Beds, Free Fall, Three Pods, Pod Terrace (pods, soil and dew), Pod Rush, and the finale Seed Conservatory (three pods, nine soil beds and twenty roses in 19 moves).
- Minefield 21-30: Cross Camp, Cross Roads, Cross Quarry, Cross Strips, Cross Pillars, Cross Ration, Cross Moat, Cross Ridge, Cross Gate, and the finale Cross Summit (14 x 10, 26 mines, crosses, three sectors, three pre-opened tiles, a 12-flag ration and no probes).
- Crate Keeper 21-30: Pit stop, Sunken aisle, Pit and dock, Low floor, Double drop, Split cellar, Deep store, Sinkhole row, Pit maze, and the finale Final descent (two pits, three docks, 17 pushes). The rooms were drawn from a seeded generator and kept only when the push-optimal solution must fill every pit; pars climb from 8 to 17 and search size from 44 to 16,289 states (room 20: 13,395).

## Independent review

One round by a separate reviewer (read-only, own probes in `/tmp`, not kept).

- H1 Crate Keeper: rooms with a spare crate for each pit let a player win with a pit left open, so the dead-square pruning, the stuck marker, the hint and two pars were wrong (room 24 solvable in 11, room 30 in 14). Fixed: a room is done only when every pit is filled as well as every dock, which makes every crate need a dock or a pit and the pruning sound. The pars are now checked against a search with no pruning (all ten match), and room 22's lesson says so.
- M1 Gem Match: the hint took the first legal swap, usually a pod moved up or sideways at a move's cost. Fixed: it shows a matching swap, otherwise a pod step down.
- L1 Gem Match: a pod on the board meant a board was never "dead", so the free remix never ran. Fixed: a board without a matching swap remixes for free, pods kept in place.
- L2 Gem Match: garden 22 was as tight as the finale. Fixed: 22 gets two more moves, 29 and 30 one fewer each.
- L3 Minefield: the "locked fields" line overlapped the last row of the 30-field select. Fixed: shorter cells and the line moved below the grid.
- L4 Minefield: the corner plus covered the top-left of the clue digit on small cells. Fixed: a 2 px mark tucked in the corner.
- L5 Minefield: inspect said "neighbors" for a cross clue. Fixed: "C can open the rest of its cross".
- L6 Crate Keeper: the finale was not the longest room once true pars were known. Resolved by H1: with every pit required, room 30 needs 17 pushes, the most of the pit rooms.

Old saves: Gem Match and Crate Keeper store "all cleared" as 21, which now opens level 21 directly. Minefield stores the reached field, so a finished old campaign replays field 20 once to unlock 21, as in batches 2-5.

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium on the review-fix code: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Each session opens the game from saved progress on level 21, so every run plays the new mechanic, and plays to an end screen in its language with no console errors, no page scroll or zoom and no overflow. Gem Match and Minefield play blind until a loss; Crate Keeper plays the proven push path of rooms 21-30 through the final win. The level-select sessions open level 30. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`. Gem Match was rerun twice after its policy was fixed (it started from the select before pressing Space, then its key stream repeated every four picks).

| Game         | Session            | Outcome           | Seconds | Console errors | Scroll / zoom | Smallest touch button |
| ------------ | ------------------ | ----------------- | ------: | -------------: | ------------- | --------------------: |
| gem-match    | desktop-en         | One more try?     |     243 |              0 | none          |                   n/a |
| gem-match    | desktop-zh         | 再来一次？        |     602 |              0 | none          |                   n/a |
| gem-match    | phone-portrait-zh  | 再来一次？        |     171 |              0 | none          |                    44 |
| gem-match    | phone-landscape-en | One more try?     |     162 |              0 | none          |                    44 |
| gem-match    | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| minefield    | desktop-en         | One more try?     |      11 |              0 | none          |                   n/a |
| minefield    | desktop-zh         | 再来一次？        |      15 |              0 | none          |                   n/a |
| minefield    | phone-portrait-zh  | 再来一次？        |       6 |              0 | none          |                    44 |
| minefield    | phone-landscape-en | One more try?     |      16 |              0 | none          |                    44 |
| minefield    | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| crate-keeper | desktop-en         | Nicely played!    |      89 |              0 | none          |                   n/a |
| crate-keeper | desktop-zh         | 完成得漂亮！      |      89 |              0 | none          |                   n/a |
| crate-keeper | phone-portrait-zh  | 完成得漂亮！      |     122 |              0 | none          |                    44 |
| crate-keeper | phone-landscape-en | Nicely played!    |     114 |              0 | none          |                    44 |
| crate-keeper | level-select-en    | opened last level |       - |              0 | none          |                   n/a |

## Suite

The full suite on the review-fix head (`520e660`) passed 3,635 of 3,635. `npm run check` and `prettier --check` pass.
