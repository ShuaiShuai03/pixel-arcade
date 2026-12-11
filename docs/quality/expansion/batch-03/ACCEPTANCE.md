# Expansion batch 3: Dungeon Dash, Ember Knights, Bomb Garden

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game          | Fixes                                                                                                                | Fun and feel                                                                                                                                                         | Levels before → after | New mechanics                                                                                                                                | Tests added                                                                                                                                                                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dungeon Dash  | README still said "five chambers"; chamber tips were too wide for the footer and were rewritten                      | Keg fuses blink faster near the end and show their blast ring; blasts throw rubble, a shock ring and screen shake                                                    | 20 → 30               | Powder kegs (lit by the sword or an archer's arrow, chain to nearby kegs, hurt everyone in reach) and cracked walls that only a blast breaks | Fuse, blast damage to player and foes, cracked walls, arrows lighting kegs, chain reaction, relighting never lengthens a fuse; old save at 20 continues to 21; crack/keg solvability; the bot clears 21-30 at 30/60/120 Hz                      |
| Ember Knights | Stage select regridded to six columns so 30 stages fit above the footer                                              | Grates glow with rising embers, then flare in animated flames; burns flash and throw sparks; a FIRE GRATES tag in the duel HUD                                       | 20 → 30               | Fire grates: calm, glow, flare cycle; fire burns either fighter once per flare through guard and armour and throws them off                  | Grate cycle and offsets; one burn per flare, through guard and armour; leaving a grate the way the opponent does not block; the champion stays clear of a grate it has seen; grate-aware bot vs grate-blind bot; old save at 20 continues to 21 |
| Bomb Garden   | Garden select regridded to eight columns and its row step follows the grid; HUD hint and description now name hedges | Hedges are drawn as leafy blocks with blossoms; a burnt hedge leaves a root that visibly sprouts in its last 2 s with a countdown; leaves scatter when a hedge burns | 22 → 32               | Hedges: burn like crates (no points, no upgrades), grow back 7 s later only on a free cell and never where they would box anyone in          | Hedges stop jets; regrowth never boxes a gardener or rival in (bombs count as blocked); burnt hedges regrow from ripe roots and never over anyone; old save at 22 continues to 23; the bot clears 23-32 at 30/60/120 Hz with and without lag    |

New levels:

- Dungeon Dash 21-30: Powder Store, Blast the Guards, Hidden Cache, Archer Fuse, Chain Reaction, Spike Powder, Gatehouse Blast, Armored Charge, Warden Powder, and the finale Powder Vault (gate, spikes, archer, armour and the warden around the kegs).
- Ember Knights 21-30 (tier EMBER TRIAL): Grate Keeper, Ash Shieldman, Cinder Fencer, Bellows Smith, Smoke Sentinel, Slag Berserker, Ash Lancer, Flare Dancer, Crucible Marshal, and the finale Ember Sovereign (every stance over three grates). The trials restart the reading curve gently on one slow grate, then rise to a finale as sharp as the castle's last duel.
- Bomb Garden 23-32: Hedge Row, Root Lanes, Green Maze, Dew Hedges, Barrel Hedge, Thorn Court, Overgrowth, Hedge Sprint, Bramble Chain, and the finale Royal Hedge Maze (walls, hedges, barrels, wet soil and four rivals). Rival threat keeps rising through the last third.

## Independent review

One round by a separate reviewer (read-only, own probes in `/tmp`, not kept).

- H1 Bomb Garden: the first hedge gardens were gentle, so the last third of the campaign averaged easier than the middle third, and a crude greedy bomber won gardens 30 and 31 most of the time. Fixed: rivals and pace retuned (threat by thirds 1.6 < 5.8 < 6.0) and garden 31's rivals no longer share one column; the greedy bomber now wins at most 9 of 20 on any late garden.
- H2 Ember Knights: a player standing on the champion's escape side could pin it over a glowing grate (a scripted pin won 38 of 100 trial duels). Fixed: a fighter leaves a grate the way the opponent does not block, champions read the grates' rhythm 0.3 s sooner than a blade and never step onto a grate that will glow within 0.5 s. The same probe now wins 10 of 100, all of them by stunning the champion with hits beside a grate, which is the skill stages 23 and 26 teach.
- M1 Ember Knights: stage 21's lesson promised that a jump clears the fire, but a standing jump is too short for a whole flare. Fixed: the lesson now says to step off a glowing grate.
- L1 Dungeon Dash: the Armored Charge tip said armour blocks the sword; armour only stops the stagger. Reworded in both languages.
- L2 Bomb Garden: the regrowth check counted room behind a charge already on the ground. Fixed: bombs block the walk in `hedgeFits`; test added.
- L3 Bomb Garden: a ripe root can wait a long time when growing would box someone in. Left as is: it is visible, harmless and the safety rule matters more.
- L4 Bomb Garden: the description and HUD hint did not mention hedges. Fixed.
- Weak tests: the barrel-shielding and old-save tests were rewritten to prove what they claim (the old-save test now clears garden 22 and opens 23).
- Note: a player who finished an old campaign (20 or 22 saved) replays that last level once to open the new ones, as in batch 2.

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Each session opens the game from saved progress on its first new level (Dungeon Dash 22, Ember Knights 21, Bomb Garden 23), so every run plays the new mechanic, and plays to an end screen in its language with no console errors, no page scroll or zoom and no overflow. The level-select sessions open the new finale from saved progress. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`. A first run found the Dungeon Dash wander policy surviving 300 s in a corner; the policy now heads for the guards.

| Game          | Session            | Outcome           | Seconds | Console errors | Scroll / zoom | Smallest touch button |
| ------------- | ------------------ | ----------------- | ------: | -------------: | ------------- | --------------------: |
| dungeon-dash  | desktop-en         | One more try?     |      22 |              0 | none          |                   n/a |
| dungeon-dash  | desktop-zh         | 再来一次？        |      15 |              0 | none          |                   n/a |
| dungeon-dash  | phone-portrait-zh  | 再来一次？        |      23 |              0 | none          |                    44 |
| dungeon-dash  | phone-landscape-en | One more try?     |      16 |              0 | none          |                    44 |
| dungeon-dash  | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| ember-knights | desktop-en         | One more try?     |      51 |              0 | none          |                   n/a |
| ember-knights | desktop-zh         | 再来一次？        |      21 |              0 | none          |                   n/a |
| ember-knights | phone-portrait-zh  | 再来一次？        |      21 |              0 | none          |                    44 |
| ember-knights | phone-landscape-en | One more try?     |      55 |              0 | none          |                    44 |
| ember-knights | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| bomb-garden   | desktop-en         | One more try?     |      16 |              0 | none          |                   n/a |
| bomb-garden   | desktop-zh         | 再来一次？        |      14 |              0 | none          |                   n/a |
| bomb-garden   | phone-portrait-zh  | 再来一次？        |      15 |              0 | none          |                    44 |
| bomb-garden   | phone-landscape-en | One more try?     |      15 |              0 | none          |                    44 |
| bomb-garden   | level-select-en    | opened last level |       - |              0 | none          |                   n/a |

## Not verified

- Real phones and browsers other than Chromium; touch was emulated.
- Audio was not listened to.
- Wins of every new level are proved by the deterministic tests, not in the browser.
