# Expansion batch 7: Memory Grove, Lantern Climber, Gravity Courier

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game            | Fixes                                                                                                                                                                | Fun and feel                                                                                                                                            | Levels before → after | New mechanics                                                                                                                                                                                                           | Tests added                                                                                                                                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Memory Grove    | Clearing select regridded to six columns for 30 clearings; select numbers centred so two digits fit; end message and description say thirty; finished saves store 31 | Gusting cards slide across the board under blowing leaves, moving cards drawn on top, a "WIND!" notice in both languages                                | 20 → 30               | Wind: every second (or every) turn two hidden unmatched cards with different symbols trade places; a tap queued before a gust follows its card; the clock pauses while cards move                                       | Gust timing, swap and deck invariants; queued tap follows its card; frame-rate invariance; old clearings draw no wind rolls; rememberer tracks gusts and clears 21-30; old save at 20; final save stores 31                        |
| Lantern Climber | None needed beyond the new features; review fixed a revived-chain bug before release                                                                                 | Ascent-chain badge with a draining timer above the climber, flickering embers, a "LAMP +20" popup, a pace timer coloured by the medal it is on pace for | one tower             | Ascent chains up to ×4 for lighting ledges within five seconds; eight embers above the climbing arc (+20 lamp, chain time) reached by a straight hop; gold, silver and bronze lanterns by summit time plus 250 per life | Chain growth, cap and breaks; an ember cannot revive a lapsed chain; embers once only, not while recovering; every ember catchable at 30/60/120 Hz on seven seeds; tight pacing earns gold, the careful route silver; HUD in EN/ZH |
| Gravity Courier | Chamber select regridded to six columns; a zero field no longer falls through to the last zone's strength (`??` not `\|\|`); finished saves store 31                 | Still-air bands drawn dark with drifting motes and no field arrows; a "STILL AIR · NO FIELD · YOU DRIFT" prompt                                         | 20 → 30               | Still air: bands with no field at all, where a flip does nothing and the courier crosses on the vertical speed it carried in                                                                                            | Still-air physics and forecast; no band can strand the courier (geometry proof); curve and tip checks for still air; old save at 20 runs into 21; final save stores 31; pilot clears 1-30 at 30/60/120 Hz                          |

New levels:

- Memory Grove 21-30: Breezy Ferns, Gusty Clearing, Windy Lanterns, Swaying Moss, Steady Gale, Lantern Gale, Windswept Glade, Storm Moss, Lantern Storm, and the finale Eye of the Storm (6 x 3 pairs, a gust after every turn, a 150-second clock).
- Gravity Courier 21-30: Still Air, Drift Over, Quiet Window, Rising Drift, Still Glass, Heavy Drift, Twin Still Air, Still Steps, Still One Hit, and the finale Still Air Master (a hanging wall, a window inside still air, a post in a strong field, four field strengths, glass and a heavier parcel, from a ceiling source).
- Lantern Climber is one continuous tower; its upgrade is the chain, the embers and the medals. Medal times: gold 39 s, silver 48 s, bronze 65 s. The careful test route (rests to full Grip on every ledge) takes 39-43 s; a route that rests only below rails, to 70 Grip, takes 36-38 s; catching every ember adds about 10 s.

Still-air design rule: a still band holds at most one wall column and no pad. With no field, vertical speed only stops at a contact (floor, ceiling, wall top or bottom), and from every such rest one side of the band is open. Two windows in one band broke this (a courier resting on the floor between them could never leave), so Still Steps uses two bands. A test checks every rest point of every band.

The test pilot needed to learn still air: near a band it picks the straight drift line with the most clearance, settles on it before entering, backs out to retry if it drifts off, and its replay model now stops at walls. It still reads only `getState`.

## Independent review

One round by a separate reviewer (read-only, own probes in its scratchpad, not kept). No High findings.

- M1 Memory Grove: a tap queued during a reveal kept its slot while a gust swapped the cards, so it turned the wrong card. Fixed: the queue is remapped with the swap; test added.
- M2 Lantern Climber: an ember restarted a chain whose window had lapsed, so the next ledge paid the old multiplier. Fixed: a lapsed chain resets to zero and an ember only extends a live one; test added.
- M3 Memory Grove and Gravity Courier: an old campaign finished at 20 stored 20, so it reopens chamber or clearing 20 once (the same as earlier batches for games that store the reached level). Forward fix: finishing the last level now stores LEVEL_COUNT + 1 (reads clamp it), so the next expansion opens its first new level; tests added.
- L1 Lantern Climber: the ember popup "+20" read as score. Now "LAMP +20" / "灯油+20".
- L2 Lantern Climber: a snapshot assertion could never fail. Now it also checks the live state changed.
- L3 Gravity Courier: in still air nothing presses the courier onto a floor, so it slides with air drag only. Kept on purpose (no field, no normal force); the pilot's model now matches.
- L4 Memory Grove: clearing 21 allowed only three mistakes. Raised to four. Clearing 24 stays at four lives: five pushed blind play over the game's blind-win budget.
- L5 Gravity Courier: the coast forecast stops at 10 s in still air; checked, no wrong forecast found.

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium on the review-fix code: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Memory Grove and Gravity Courier open from saved progress on level 21, so every run plays the new mechanic; the level-select sessions open level 30. Memory Grove and Lantern Climber play blind until a loss. Gravity Courier has no blind loss path (a courier loses only by spending all three spare packs at the source), so its sessions play chamber 21 blind for 150 seconds and pass at the time limit (`endless` in the policy) if nothing else fails; wins are proven by the deterministic pilot tests. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`.

| Game            | Session            | Outcome                     | Seconds | Console errors | Scroll / zoom | Smallest touch button |
| --------------- | ------------------ | --------------------------- | ------: | -------------: | ------------- | --------------------: |
| memory-grove    | desktop-en         | One more try?               |      14 |              0 | none          |                   n/a |
| memory-grove    | desktop-zh         | 再来一次？                  |      43 |              0 | none          |                   n/a |
| memory-grove    | phone-portrait-zh  | 再来一次？                  |      14 |              0 | none          |                    44 |
| memory-grove    | phone-landscape-en | One more try?               |      14 |              0 | none          |                    44 |
| memory-grove    | level-select-en    | opened last level           |       - |              0 | none          |                   n/a |
| lantern-climber | desktop-en         | One more try?               |       8 |              0 | none          |                   n/a |
| lantern-climber | desktop-zh         | 再来一次？                  |      11 |              0 | none          |                   n/a |
| lantern-climber | phone-portrait-zh  | 再来一次？                  |       8 |              0 | none          |                    44 |
| lantern-climber | phone-landscape-en | One more try?               |       9 |              0 | none          |                    44 |
| gravity-courier | desktop-en         | still playing at time limit |     150 |              0 | none          |                   n/a |
| gravity-courier | desktop-zh         | still playing at time limit |     150 |              0 | none          |                   n/a |
| gravity-courier | phone-portrait-zh  | still playing at time limit |     150 |              0 | none          |                    44 |
| gravity-courier | phone-landscape-en | still playing at time limit |     150 |              0 | none          |                    44 |
| gravity-courier | level-select-en    | opened last level           |       - |              0 | none          |                   n/a |

## Suite

The full suite on the feature head (`74c6b6c`) passed 3,647 of 3,647. After the review fixes (`3ab54fe`, which touches only the three batch games and their tests) every test file of the three games passes again (184 tests, including three new regression tests). `npm run check` and `prettier --check` pass.
