# Expansion batch 8: Grapnel Gorge, Wallrunner Relay, Clockwork Bridge

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game             | Fixes                                                                                                                   | Fun and feel                                                                                                                                                          | Levels before → after | New mechanics                                                                                                                                                                                                                                                | Tests added                                                                                                                                                                                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grapnel Gorge    | End message and description say thirty; finished saves store 31                                                         | Cracked anchors show cracks and a draining hold bar while hooked, crumble into rubble that fills back in, and flash; a bilingual "the cracked anchor crumbled" notice | 20 → 30               | Cracked anchors: each crumbles a fixed time after the hook (an exact physics event, so frame-rate independent), keeps the swing's momentum, costs no life, re-forms after 2.5 s, and the aim jumps to the best sound anchor so one press of Space catches it | Snap time equals the hold at 30/60/120 Hz; momentum and lives kept, retarget, re-form; one press after a crumble clears the relay route; retarget prefers a sound anchor; curve and tip checks; old save at 20 opens 21; final save stores 31                                     |
| Wallrunner Relay | Course select regridded to six columns for 30 courses; end message and description say thirty; finished saves store 31  | Coiled springboards that squash under the runner and stretch on launch, with "up" chevrons; their own launch sound (`shoot`); a "SPRING" prompt                       | 20 → 30               | Springboards: a jump that starts with any foot on the coil launches at 480 instead of 330 (128 px, about twice as high), so wide gaps, slick towers and high chalk need one                                                                                  | Spring jump peaks at the published height at 30/60/120 Hz; a jump from the very edge still springs; spring prompt in EN/ZH; every spring course has an obstacle a plain jump cannot cross; old save at 20 opens 21; final save stores 31                                          |
| Clockwork Bridge | Machine select cells shortened so 30 fit above the tip; end message and description say thirty; finished saves store 31 | Brass weight plates set into the floor that sink and show a down arrow when weighted, with rods and deck letters like gears; plate prompts in both languages          | 20 → 30               | Weight plates: they drive decks like gears, but only while the player or a dropped key rests on them, so a plate can call a lift or ferry and a key can pin a press gate open                                                                                | Plate is momentary and a key latches it; a key dropped while straddling a plate and a deck lands on the plate; plate prompts in EN/ZH; plate layout legality; curve checks; old save at 20 opens 21; final save stores 31; route bot clears 21-30 at 30/60/120 Hz and 0.25/0.35 s |

New levels:

- Grapnel Gorge 21-30: Cracked Arch, Crumble Steps, Catch and Carry (a relay: the cracked anchor crumbles mid-gap and a sound one catches you), Fragile Pair, Crumbling Lift, Brittle Teeth, Thin Ledge, Shaking Bridge, Relay Rails, and the finale Crumbling Summit (fast rails, narrow cairns, a rock and the shortest holds).
- Wallrunner Relay 21-30: Spring Step, Spring Gaps, Slick Towers, Spring Shaft, Chalk Launch, Spring Drops, Spring Needles, Spring Stairs, Spring Marathon, and the finale Spring Gauntlet. 21-25 join the teaching tier (the reaction-limited bot clears every run); 26-30 join the mastery tier (it loses lives but clears at least 85%).
- Clockwork Bridge 21-30: Pressure Plate, Gate Weight, Plate Ferry, Two Gates, Lift Gate, Gate Ferry, Call and Hold, Long Gate, Counterweight Key, and the finale Grand Weights (lift by gear, ferry called by a plate, a gate pinned by a key).

Design rules found while building: a press jams on a player instead of crushing, so a gate plate must sit far enough from its gate that it cannot be raced; a plate at a ferry's dock edge can drop a returning player into the pit, so plates that call decks are only used where the trip is one-way.

## Independent review

One round by a separate reviewer (read-only, own probes in its scratchpad, not kept). No High findings.

- M1 Wallrunner: a spring stopped 2 px short of the roof edge and was tested at the runner's centre, so a jump from the very edge (what course 27's tip says) was a plain jump. Fixed: springs run to the edge and any foot on the coil counts; test added.
- M2 Clockwork: a key dropped while the player overhung the next deck landed on the deck, so the plate let go. Fixed: on a plate the key is placed on the plate; test added (fails without the fix).
- L1 Grapnel: after a crumble the aim could pick another cracked anchor. Fixed: sound anchors first; test added on route 24.
- L2 Wallrunner: course 27's last needle roof had no spring although the tip says each has one. Fixed.
- L3 Clockwork: plates were drawn above the floor line. Now drawn flush.
- L4 Tests: the old four-tier difficulty test still covers 1-20 only; 21-30 are covered by the new plate curve test (plates alone first, then with gears, longer routes in the last five, a finale with every mechanism).

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium on the review-fix code: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Each game opens from saved progress on level 21, so every run plays the new mechanic blind until a loss; the level-select sessions open level 30. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`.

| Game             | Session            | Outcome           | Seconds | Console errors | Scroll / zoom | Smallest touch button |
| ---------------- | ------------------ | ----------------- | ------: | -------------: | ------------- | --------------------: |
| grapnel-gorge    | desktop-en         | One more try?     |      14 |              0 | none          |                   n/a |
| grapnel-gorge    | desktop-zh         | 再来一次？        |      12 |              0 | none          |                   n/a |
| grapnel-gorge    | phone-portrait-zh  | 再来一次？        |      22 |              0 | none          |                    44 |
| grapnel-gorge    | phone-landscape-en | One more try?     |      18 |              0 | none          |                    44 |
| grapnel-gorge    | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| wallrunner-relay | desktop-en         | One more try?     |      52 |              0 | none          |                   n/a |
| wallrunner-relay | desktop-zh         | 再来一次？        |      46 |              0 | none          |                   n/a |
| wallrunner-relay | phone-portrait-zh  | 再来一次？        |      39 |              0 | none          |                    44 |
| wallrunner-relay | phone-landscape-en | One more try?     |      20 |              0 | none          |                    44 |
| wallrunner-relay | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| clockwork-bridge | desktop-en         | One more try?     |      17 |              0 | none          |                   n/a |
| clockwork-bridge | desktop-zh         | 再来一次？        |      11 |              0 | none          |                   n/a |
| clockwork-bridge | phone-portrait-zh  | 再来一次？        |      21 |              0 | none          |                    44 |
| clockwork-bridge | phone-landscape-en | One more try?     |      28 |              0 | none          |                    44 |
| clockwork-bridge | level-select-en    | opened last level |       - |              0 | none          |                   n/a |

## Suite

The full suite on the feature head (`b6678ca`) passed 3,673 of 3,673. After the review fixes (`b91a50b`, which touches only the three batch games and their tests) every test file of the three games passes again (195 tests, including the new regression tests for M1, M2 and L1). `npm run check` and `prettier --check` pass.
