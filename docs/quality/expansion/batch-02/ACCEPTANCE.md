# Expansion batch 2: Meteor Drift, Paddle Duel, Pixel Rally

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game         | Fixes                                                                                                                                              | Fun and feel                                                                                                                                                                                                                                                                                     | Levels before → after | New mechanics                                                                          | Tests added                                                                                                                                                                                                                                                         |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Meteor Drift | Rocks still forming could be dragged into a core and then jump out (review M1); sector select regridded to 8 columns so 32 sectors and the tip fit | Animated wells (inward-sliding orbit rings, glowing rim, orbiting spark); the core throws the ship clear with a hull hit, so it can never be pinned                                                                                                                                              | 22 → 32               | Gravity wells: softened inverse-square pull on ship, rocks and shots; solid core       | Well pull and fall-off across the wrap seam; orbital energy conserved; core eject + hull hit, shots absorbed, elastic rock rebound; forming rocks never enter a core; ejection outruns every well; old saves continue into the gravity sectors; gravity curve shape |
| Paddle Duel  | Long defensive rallies used to run to the 45 s let: rally heat now ends them                                                                       | Four CPU tiers (a step sooner when the player leads by three; tiers 3-4 aim with a paddle edge away from the player); rally heat (minimum ball speed rises from the 7th return, work counted); ion targets in long solo rallies; sparks, wall sparks, goal glow, shake, RALLY popups and counter | single match          | Rally heat; ion targets (score zones that never touch the ball)                        | Tier curve; a predicting player wins while a plain ball-follower is an even match and the CPU takes points; heat speed and accounted work; target spawn, payout only on the player's return, expiry, none in duels; bounded feedback                                |
| Pixel Rally  | none open                                                                                                                                          | Gold pace ghost on the road; medal-pace label in the HUD; checkpoint splits against gold; slipstream with blue streaks; clean-pass chains (n × 100 up to × 5, broken by any contact, damage or grass); sparks on impacts; shake; speed lines                                                     | one course            | Slipstream (drag cut only), pass combos, medals (gold 90 s, silver 98 s, bronze 108 s) | Slipstream geometry and physical bound; combo chain, expiry, grass and soft-bump breaks; medal thresholds, ghost pace, splits; throttle-only finishes ≤ 25% and never medals; bounded feedback and HUD in both languages                                            |

Shared: Pinball Pocket (batch 1) extra balls capped at three with rising thresholds, found by the batch 1 browser re-run.

Meteor Drift sectors 23-32: Gravity Well, Slingshot, Ice Orbit, Iron Anchor, Twin Wells, Volatile Pull, Event Horizon, Crossfire Wells, Heavy Orbit, and the finale Singularity (all four rock kinds, two wells, a fast belt). The reaction-limited pilot clears every sector at 30, 60 and 120 Hz with ammunition and life margin, one campaign run wins all 32, and no blind policy wins more than a quarter of any sector.

## Independent review

One round by a separate reviewer (read-only, own probes: about 200 seeds per gravity sector, ship placed on every strong core, 30-seed rally medal runs, paddle aim A/B).

- M1 Meteor Drift: forming rocks passed through cores (6% of rock-core pairs at birth end, pops up to 48 px). Fixed: cores collide with every rock; a test checks every substep during birth and fails on the old code.
- L1 Meteor Drift: a player who finished the old 22-sector campaign has `unlocked() = 22`, which cannot be told apart from "reached 22", so they replay sector 22 once before 23 opens. Left as is: the old save format holds no "finished" flag, and one sector is a small cost.
- L2 Pixel Rally: the slipstream dropped to zero when tucked in closer than 2.5 m. Fixed: full tow from 2.5 m inward; test added.
- L3 Pixel Rally: a soft bump kept the pass chain. Fixed: any contact with traffic breaks it; test added.
- N8 Paddle Duel: the edge-aim comment was backwards; corrected. N9: target bonus survives a let, by design (it is earned when the ball passes the target).
- All other notes confirmed behaviour (no trapping wells, spawns clear of cores, menu fit, score formulas, bounded arrays, HUD fit in both languages).

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Every session played to an end screen in its language with no console errors, no page scroll or zoom and no overflow. Paddle Duel and Pixel Rally were re-run after the review fixes. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`.

| Game         | Session            | Outcome           | Seconds | Console errors | Scroll / zoom | Smallest touch button |
| ------------ | ------------------ | ----------------- | ------: | -------------: | ------------- | --------------------: |
| meteor-drift | desktop-en         | One more try?     |      22 |              0 | none          |                   n/a |
| meteor-drift | desktop-zh         | 再来一次？        |      22 |              0 | none          |                   n/a |
| meteor-drift | phone-portrait-zh  | 再来一次？        |      23 |              0 | none          |                    44 |
| meteor-drift | phone-landscape-en | One more try?     |      23 |              0 | none          |                    44 |
| meteor-drift | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| paddle-duel  | desktop-en         | One more try?     |      35 |              0 | none          |                   n/a |
| paddle-duel  | desktop-zh         | 再来一次？        |      52 |              0 | none          |                   n/a |
| paddle-duel  | phone-portrait-zh  | 再来一次？        |      19 |              0 | none          |                    44 |
| paddle-duel  | phone-landscape-en | One more try?     |      40 |              0 | none          |                    44 |
| pixel-rally  | desktop-en         | One more try?     |     120 |              0 | none          |                   n/a |
| pixel-rally  | desktop-zh         | 再来一次？        |     120 |              0 | none          |                   n/a |
| pixel-rally  | phone-portrait-zh  | 再来一次？        |     120 |              0 | none          |                    44 |
| pixel-rally  | phone-landscape-en | One more try?     |     120 |              0 | none          |                    44 |

## Not verified

- Real phones and browsers other than Chromium; touch was emulated.
- Audio was not listened to.
- Wins of every new sector are proved by the deterministic tests, not in the browser.
