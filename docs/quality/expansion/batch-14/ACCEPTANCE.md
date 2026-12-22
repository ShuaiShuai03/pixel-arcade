# Expansion batch 14: Rail Switch, Tilt Lab, Snowball Siege

Date: 2026-12-12. Branch `claude/project-thread-921x6e`.

## What changed

| Game           | Fixes                                                                                                                                                                                                                | Fun and feel                                                                                                                                        | Levels before → after | New mechanics                                                                                                                                                                                                            | Tests added                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rail Switch    | Timetable select regridded to six columns for 30 cells; description says 30; the last timetable saves past the catalog; a ring-tip check no longer matches "spring"                                                  | Spring points carry a pink coil, and a pink flash shows the moment they snap back                                                                   | 20 → 30               | Spring points: a junction with a coil snaps back to its rest setting once a train has cleared it and no other train is close, so it must be flipped again for every train that needs the other way                       | Spring compile errors, snap back once cleared, re-flip needed where a lever would stay, rest direction in the JSON-safe snapshot, coil and flash drawing; recorded zero-lag solutions for 21-30; fast, slow and lagged followers; greedy flipping fails 23-30; scripts recorded on springs take a strike on at least 9 of 10 timetables when the springs become ordinary levers; old save 20 opens 20; final save 31 |
| Tilt Lab       | Lab select keeps 11 columns, now three rows for 32; description and status say 32; the last lab saves past the catalog; new lab tips fit the 480 px select screen                                                    | Warp tube mouths are coloured rings with one or two dots, so each pair reads at a glance; the guide arrow points into the tube, not across the jump | 22 → 32               | Warp tubes: a marble rolling into a ringed mouth comes out of its twin with the same speed and direction; a lock stops it bouncing straight back until it leaves the exit cell                                           | Tube pairing and errors, the planner routes through tubes, physics warps with no ping-pong and a return trip, lock reset, ring drawing; every lab 23-32 has no route once its tubes are removed; recorded solutions; fast, slow and lagged bots; blind and random tilting rarely wins; a test that every lab name and tip fits in both languages; old save 22 opens 22; final save 33                                |
| Snowball Siege | Floor select regridded for 40 cells; description and status say 40; floor 30 now leads on to floor 31 instead of ending the run; the last floor saves past the catalog; the README row no longer says "six chambers" | Floors 31-40 use a grey ash theme so the glowing coal crust and its pulsing embers stand out                                                        | 30 → 40               | Hot coals: a snowed foe standing on coals thaws after 0.15 s at 1.6 times the speed, and a snowball resting on them breaks 2.5 times sooner; the floor 31 prompt says "Hot coals melt snow fast: hit foes once off them" | Coal layout on solid or plank tiles, foe thaw and ball life with and without coals, glow drawing and snapshot; the prompt teaches the idea; scripted solutions, fast, slow, casual and crude bots and literal prompt followers on 31-40; the final Furnace Queen ends the run once; old save 30 opens 30; final save 41                                                                                              |

New levels:

- Rail Switch 21-30: Spring Points, Coil and Lever, Spring Siding, Spring Diamond, Spring Meeting, Spring Lamp, Spring Ladder, Spring Rush, Spring Pass and the finale Spring Terminal (three springs, lamps and loops).
- Tilt Lab 23-32: Warp Tube, Tube Hop, Over the Pit, Warp Plate, Ice Tube, Sand Tube, Flap Tube, Tube Dash (timed), Twin Tubes and the finale Warp Finale (ice, sand, a flap, a plate and two tubes).
- Snowball Siege 31-40: Hot Coals, Cinder Maze, Coal Alley, Hot Crossfire, Glowing Gauntlet, Coal Roofs, Brazier Pit, Smoulder Drift, Ash Furnace and the finale Queen's Hearth (the Furnace Queen returns among coals).

Does each mechanic change outcomes? Rail: scripts recorded with springs fail when the springs are turned into levers (test). Tilt: no lab 23-32 has a route without its tubes (test). Snowball (probe, 20 seeds, coals on vs off): the literal follower at 0.25 s lag lost 14 lives vs 4 on floor 35 before its coals were trimmed, the casual bot won 14 vs 18 on floor 40 before its coals were trimmed, and coals add 3-4 s per clear on floors 31 and 38. Coal strips were then trimmed on floors 35 and 40 until the slow, casual and literal-follower bars held again (floor 40 casual 26/30; it was 28/30 with no coals).

## Independent review

One round by a separate reviewer (read-only; ran unit tests and its own probes).

- M1 Tilt Lab (confirmed): five new lab tips (25, 26, 29, 30, 32) ran 4-16 px past each side of the 480 px select screen in English. Fixed: the tips are shorter, and a new test checks every lab name and tip in both languages.
- L1 Rail Switch (plausible): the description said a spring snaps back "as soon as each train has passed", but it waits while any train is within lock range. Fixed in English and Chinese.
- L2 Snowball Siege (plausible): the English and Chinese coal prompts said different things. Fixed: both now say to hit foes once they are off the coals.
- L3 Snowball Siege (plausible): no test proves coals change outcomes on every new floor. Not changed: unit tests prove the thaw and ball-life effects, and the probe above shows the outcome effect; a with-and-without bot test would need a second copy of the floor data.
- L4 Rail Switch (plausible): the timetable designer's jitter check replays recorded routes and so ignores springs. Not changed: it is a design tool outside the repo, and the in-repo followers prove every timetable at several reaction lags.
- L5 (plausible): players who finished the old campaigns replay the old last level to unlock the new ones; same trade-off as batches 12 and 13.

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium after the review fixes: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Each game opens from saved progress on its first new level, so every run plays the new mechanic blind; the level-select sessions open the last level. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`.

| Game           | Session            | Outcome           | Seconds | Console errors | Scroll / zoom | Overflow px | Smallest touch button |
| -------------- | ------------------ | ----------------- | ------: | -------------: | ------------- | ----------: | --------------------: |
| rail-switch    | desktop-en         | One more try?     |      33 |              0 | none          |           0 |                   n/a |
| rail-switch    | desktop-zh         | 再来一次？        |      33 |              0 | none          |           0 |                   n/a |
| rail-switch    | phone-portrait-zh  | 再来一次？        |      30 |              0 | none          |           0 |                    44 |
| rail-switch    | phone-landscape-en | One more try?     |      18 |              0 | none          |           0 |                    44 |
| rail-switch    | level-select-en    | opened last level |       - |              0 | none          |           - |                   n/a |
| tilt-lab       | desktop-en         | One more try?     |      13 |              0 | none          |           0 |                   n/a |
| tilt-lab       | desktop-zh         | 再来一次？        |      63 |              0 | none          |           0 |                   n/a |
| tilt-lab       | phone-portrait-zh  | 再来一次？        |      27 |              0 | none          |           0 |                    44 |
| tilt-lab       | phone-landscape-en | One more try?     |      26 |              0 | none          |           0 |                    44 |
| tilt-lab       | level-select-en    | opened last level |       - |              0 | none          |           - |                   n/a |
| snowball-siege | desktop-en         | One more try?     |     202 |              0 | none          |           0 |                   n/a |
| snowball-siege | desktop-zh         | 再来一次？        |      40 |              0 | none          |           0 |                   n/a |
| snowball-siege | phone-portrait-zh  | 再来一次？        |      34 |              0 | none          |           0 |                    44 |
| snowball-siege | phone-landscape-en | One more try?     |     199 |              0 | none          |           0 |                    44 |
| snowball-siege | level-select-en    | opened last level |       - |              0 | none          |           - |                   n/a |

## Suite

The full suite on `66a87b8` (all three games plus the review fixes) passed 3,820 of 3,820. The Rail Switch and Tilt Lab unit and quality files passed 182 of 182 and the Snowball Siege files 123 of 123 before the review fixes; the unit files were re-run after them. `npm run check` and `prettier --check` pass.
