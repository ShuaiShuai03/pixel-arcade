# Expansion batch 5: River Hop, Bubble Pop, Blockfall

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game       | Fixes                                                                                                          | Fun and feel                                                                                                                          | Levels before → after | New mechanics                                                                                                                                                                                                         | Tests added                                                                                                                                                                                                                 |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| River Hop  | Crossing select regridded to six columns for 30 crossings; the end and description text no longer say "twenty" | Mossy stones settle into the water and shake as they load; a sunk stone shows its shadow, rings and bubbles; its own "STONE SANK" cue | 20 → 30               | Stepping stones: fixed decks that sink 1.6 s after a frog lands (sideways hops along the stone do not stop the clock), stay under 2.2 s and rise again; leaving a stone resets it                                     | Sink timing identical at 30/60/120 Hz; a sunk stone carries nobody until it resurfaces; shuffling cannot dodge the clock; stones fixed and JSON-safe; old save at 20; the curve and tip claims for stones; bots clear 21-30 |
| Bubble Pop | Cavern select regridded to six columns; the "all twenty caverns" test no longer assumes 20                     | Puffer fish bubbles with spines; a burst throws a ring of spark dots                                                                  | 20 → 30               | Puffers: a match that touches one makes it burst and pop the six bubbles around it, chaining into other puffers and freeing crabs; bolts are untouched; leftover puffers swim off once the symbols are gone           | Burst ring, chains, crab freeing, bolts kept, puffers never matched or in the capsule bag, leftover puffers leave; puffer tip claims; bots clear 21-30 at 30/60/120 Hz within the budgets; blind play stays at 0 wins       |
| Blockfall  | District select regridded to six columns; the "final burst wins" test now checks district 30                   | A countdown "▲ RISE IN n" in the side panel, an orange warning strip under the well before a rise, and a dust band as the floor lifts | 20 → 30               | Rising floor: every few locked pieces the ground pushes up a plain rubble row with one gap (its column cycles through a per-level list); pushing blocks through the roof is a roof loss; retry restores the countdown | Rise timing and gap columns, gap cycling, roof loss without lost cells, retry restore, older districts never rise, old save at 20, countdown drawn in EN and ZH; tip facts for 21-30; the cell ledger; bots clear 21-30     |

New levels:

- River Hop 21-30: Stepping Stones, Stone Steps, Turtle Stones, Ferry Stones, Wide Stones (hop sideways to line up, the clock keeps running), Truck Ford, Home Stones (a stone under every pad), Sinking Marsh (turtles above and below a stone row), Quick Stones, and the finale Stone Crossing (ferry, turtles, stones and trucks on all four lanes).
- Bubble Pop 21-30 (tier Puffer Reef): Puffer Pop, Puffer Chain, Puffer Crabs, Puffer Bolts, Puffer Budget, Deep Puffers (pusher two rows down), Puffer Swap (four symbols), Puffer Rescue (four crabs, bolts, tight pusher), Puffer Storm (eight rows, limited capsules), and the finale Reef Finale (crabs, bolts, puffers, tight pusher, limited capsules).
- Blockfall 21-30: Groundswell, Rising Gap, Swell Shaft (burst), Buried Marks (rubble), Swell Supply (fixed supply), Quick Swell, Deep Cheese, Pressure Well (burst), Tremor Blitz, and the finale City Core (marked rubble on a floor that rises every six pieces at the fastest speed).

## Independent review

One round by a separate reviewer (read-only, own probes in `/tmp`, not kept). No High findings: no crashes, softlocks, ledger breaks or JSON-unsafe state; stones and the rising floor are identical at 30/60/120 Hz; Blockfall retry restores every new field.

- M1 River Hop: any hop reset a stone's load, so hopping sideways on a stone wide enough for two footholds dodged the sink forever. Fixed: the clock keeps running through a sideways hop along the same stone and only resets when the frog settles elsewhere; a frog that lands back on a stone that sank meanwhile is lost to "STONE SANK". Crossing 25's tip and cue were rewritten; regression test added.
- M2 Bubble Pop: caverns 21-28 were far easier than the mastery tier (bot margins 85-148 px, 5-28 shots). Fixed: caverns 23-28 now have two puffers each instead of four to eight, more rows, fewer misses before the pusher, Deep Puffers starts two rows down, and Puffer Budget has 28 capsules (the bot needs 16-23).
- L1 all three: a player who finished the old 20-level campaign replays level 20 once to open 21. Left as is, consistent with batches 2-4 (the old save cannot tell "finished" from "reached").
- L2 River Hop: a turtle dive (1.4 s) was exactly the old stone hold time, so crossing 28's tip was fragile. Fixed: stones hold for 1.6 s.
- L3 Blockfall: the finale only combined rubble and the rising floor at level 20's speed. Partly fixed: it now runs faster (0.28 s) and rises every six pieces. Bursts and a fixed supply stay in their own districts (22-28).
- L4 Blockfall: district 21 drops back to a slower fall (0.62 s) to teach the rising floor, then speeds up over ten districts. Left as is.
- L5 River Hop: random held-and-tapped input can diverge at different frame rates on old and new crossings alike (per-frame input sampling); scripted hops agree. Pre-existing, out of scope.

Tuning during testing: Blockfall rises were made more frequent (the bot finished several districts with no rise at all) and district 24 gained a covered marked row; River Hop crossing 29 got wider stones and logs (the 0.35 s bot could not find a safe route to the last pad at 30 Hz).

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Each session opens the game from saved progress on its first new level (21 in all three games), so every run plays the new mechanic, and plays to an end screen in its language with no console errors, no page scroll or zoom and no overflow. The level-select sessions open the new finale. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`. Bubble Pop and Blockfall are from the run after the review fixes; River Hop was rerun after its policy was fixed to press Space to start the chosen crossing.

| Game       | Session            | Outcome           | Seconds | Console errors | Scroll / zoom | Smallest touch button |
| ---------- | ------------------ | ----------------- | ------: | -------------: | ------------- | --------------------: |
| river-hop  | desktop-en         | One more try?     |       6 |              0 | none          |                   n/a |
| river-hop  | desktop-zh         | 再来一次？        |       6 |              0 | none          |                   n/a |
| river-hop  | phone-portrait-zh  | 再来一次？        |       4 |              0 | none          |                    44 |
| river-hop  | phone-landscape-en | One more try?     |      10 |              0 | none          |                    44 |
| river-hop  | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| bubble-pop | desktop-en         | One more try?     |      12 |              0 | none          |                   n/a |
| bubble-pop | desktop-zh         | 再来一次？        |      11 |              0 | none          |                   n/a |
| bubble-pop | phone-portrait-zh  | 再来一次？        |      22 |              0 | none          |                    44 |
| bubble-pop | phone-landscape-en | One more try?     |      26 |              0 | none          |                    44 |
| bubble-pop | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| blockfall  | desktop-en         | One more try?     |       5 |              0 | none          |                   n/a |
| blockfall  | desktop-zh         | 再来一次？        |       5 |              0 | none          |                   n/a |
| blockfall  | phone-portrait-zh  | 再来一次？        |       6 |              0 | none          |                    44 |
| blockfall  | phone-landscape-en | One more try?     |       6 |              0 | none          |                    44 |
| blockfall  | level-select-en    | opened last level |       - |              0 | none          |                   n/a |

## Suite

The batch 4 full suite (on `7988f4a`) passed 3602 of 3603: two Iron Bastion field tips (26 and 32) ran past the canvas edge in the English toast. Both were shortened (`c3e92c1`) and the Iron Bastion quality file passes 64/64. The full suite for batches 4 and 5 together runs on the batch 5 head before the push.
