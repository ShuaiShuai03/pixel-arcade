# Expansion batch 9: Glider Ridge, Burrow Rescue, Raft Rush

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game          | Fixes                                                                                                                                                                                     | Fun and feel                                                                                                                                                                     | Levels before → after | New mechanics                                                                                                                                                                                                                                                                             | Tests added                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Glider Ridge  | Course select regridded to six columns; end message and description say thirty; a gate pass now plays the contract sound `coin` (it sent `gate`, which the host quietly mapped to `move`) | Rain cells drawn as a dark cloud with a rain curtain, streaks and a SINK label; a hatched cell on the plan view; a "go round left / right" cue that steers the shorter way round | 20 → 30               | Rain cells: elliptical downdraft columns that sink the glider at every height inside them and nowhere outside, so a straight line through one costs the height a gate needs                                                                                                               | Sink physics at every height; untouched glide loses height that one beside the cell keeps; cue side and status text in EN/ZH; teaching sweep (clear ≥ 93%, ≤ 0.5 lives lost) and mastery sweep (clear ≥ 85%, ≥ 0.5 lives lost) for a 0.25-0.35 s pilot; old save of 21 opens course 21; draw and text-fit tests with the detour label on screen; every sound is a contract sound |
| Burrow Rescue | Level select cells shortened for 30 levels; HUD regrouped so "Lv 22/30" no longer overlaps the miner count; end message and description say thirty                                        | Charges drawn as sticks with a lit fuse, a dashed 3×3 danger square and a countdown beside them; prompts for lighting, backing off and restocking in both languages              | 20 → 30               | Blasting charges: Space at solid rock lights a charge (levels 21-30 hand out a few); after 2.5 s it opens rock and boulders in a plus, never earth, the surface row or bedrock; a miner within one tile is sent back to the lift; the lift restocks                                       | Lighting and blast shape; blast hurts within reach only; prompts and restock in EN/ZH; a planning bot clears 21-30 with all lives at 30/60/120 Hz and both reaction delays; blind policies win none of them; a careless bot fails 25-30 and takes hits on 22-24; old save of 21; draw test                                                                                       |
| Raft Rush     | River select regridded to six columns; end message and description say thirty; a finished campaign now saves past the last river (it never saved on a win before)                         | Rope ferries drawn as a guide rope between two posts with a planked barge and direction chevrons                                                                                 | 20 → 30               | Rope ferries: barges that shuttle bank to bank at a steady speed and always leave a lane at the end of their run; a ferry shoves a raft it meets, and the hull damage is judged on the closing speed, so paddling into an oncoming barge hurts while chasing one that moves away does not | Even triangle motion, lanes measured against the real banks, no rock on a ferry line; shove, head-on and chase impacts; the pilot (now predicting ferries) clears 21-30 at 30/60/120 Hz with no hull lost; a pilot that ignores ferries bumps them on every teaching river and loses hull on every mastery river; old save of 20 opens river 21; final save stores 31            |

New levels:

- Glider Ridge 21-30: Shower Cell, Two Showers, Shower Slalom, Sink Then Lift, Squall Drift, Dark Valley, Storm Pad, Narrow Showers, Storm Haul, and the finale Thunder Ridge. 21-25 introduce the cells in slow, forgiving air beside thermals; 26-30 put them over the best line, near the pad and between wind bands.
- Burrow Rescue 21-30: First Charge, Blast and Brace, Sealed Pockets, Deep Charges, Loose Blast, Rock Cellar, Charge Ladder, Seam Run, Collapse Vault, and the finale Heart of Stone. 21-25 each seal a miner behind rock; later levels mix charges with cave-ins, oxygen and beams.
- Raft Rush 21-30: Rope Ferry, Two Crossings, Ferry Gates, Ferry Weir, Drift Crossing (slow water, bumps forgiven), then the mastery rivers Ferry Run, Gate and Ferry, Whirl Ferry, Ferry Weirs and the finale Grand Crossing (three ferries, gates, a whirlpool and a back-current).

Design rules found while building: a glider detour must pick the shorter way round, not the target's side, or it flies through the cell; a plus blast that also opened earth made digging pointless, so it opens only rock and boulders; a flag just before a ferry must be taken before steering for the ferry lane.

## Independent review

One round by a separate reviewer (read-only, own probes in its scratchpad, not kept). No High findings.

- M1 Glider: the centred "go round" label was clamped by position, not by its width, so while the cell was still off-screen right its English text ran about 25 px past the canvas. Fixed: the centre is clamped by the label's own width; the text-fit test now honours alignment and includes a detour scene (it fails without the fix).
- L1 Raft: a player who finished the old 20 rivers reopens river 20 and must clear it once more to open 21. Not fixable in code: Raft never saved on a win before this batch, so that save cannot be told apart from "reached river 20". Clearing 20 opens 21 (tested), and finished campaigns now store 31.
- L2 Glider: a gate pass called `env.sound('gate')`, which is not a contract sound (from an earlier commit). Fixed: it plays `coin`; the win test checks every sound name.
- L3 Raft: the ferry lane test measured against the smooth centre line instead of the jagged bank. Fixed: it measures the real bank segments (narrowest lane 29.9 px for a 24 px raft).

The reviewer also confirmed: no ferry can pin the raft, barges alone never break a resting raft, blasts never touch beams, tanks, miners or the lift and cannot trap the player, rain cells never cover a gate, thermal or pad, and saves of 20, 21, 30 and 31 open correctly in all three games.

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium on the review-fix code: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Each game opens from saved progress on level 21, so every run plays the new mechanic blind; the level-select sessions open level 30. Raft river 21 forgives every bump one held key can make, so a session that does not break the raft passes at its two-minute limit (one did). Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`.

While running this batch the driver was fixed: a policy's one-time "start the level" press was remembered per session name across games, so the second game in a run never left its level select. It is now remembered per game session.

| Game          | Session            | Outcome                     | Seconds | Console errors | Scroll / zoom | Smallest touch button |
| ------------- | ------------------ | --------------------------- | ------: | -------------: | ------------- | --------------------: |
| glider-ridge  | desktop-en         | One more try?               |     109 |              0 | none          |                   n/a |
| glider-ridge  | desktop-zh         | 再来一次？                  |     125 |              0 | none          |                   n/a |
| glider-ridge  | phone-portrait-zh  | 再来一次？                  |      81 |              0 | none          |                    44 |
| glider-ridge  | phone-landscape-en | One more try?               |     136 |              0 | none          |                    44 |
| glider-ridge  | level-select-en    | opened last level           |       - |              0 | none          |                   n/a |
| burrow-rescue | desktop-en         | One more try?               |      47 |              0 | none          |                   n/a |
| burrow-rescue | desktop-zh         | 再来一次？                  |      33 |              0 | none          |                   n/a |
| burrow-rescue | phone-portrait-zh  | 再来一次？                  |      10 |              0 | none          |                    44 |
| burrow-rescue | phone-landscape-en | One more try?               |      28 |              0 | none          |                    44 |
| burrow-rescue | level-select-en    | opened last level           |       - |              0 | none          |                   n/a |
| raft-rush     | desktop-en         | One more try?               |      26 |              0 | none          |                   n/a |
| raft-rush     | desktop-zh         | 再来一次？                  |      15 |              0 | none          |                   n/a |
| raft-rush     | phone-portrait-zh  | 再来一次？                  |      49 |              0 | none          |                    44 |
| raft-rush     | phone-landscape-en | still playing at time limit |     120 |              0 | none          |                    44 |
| raft-rush     | level-select-en    | opened last level           |       - |              0 | none          |                   n/a |

## Suite

The full suite on the review-fix head (`eeffe6c`) passed 3,733 of 3,733. `npm run check` and `prettier --check` pass.
