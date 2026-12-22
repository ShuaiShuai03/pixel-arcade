# Expansion batch 4: Sky Raiders, Iron Bastion, Orbit Invaders

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game           | Fixes                                                                                                                          | Fun and feel                                                                                                                                  | Levels before → after | New mechanics                                                                                                                                                                                             | Tests added                                                                                                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sky Raiders    | Sector select regridded to eight columns so 34 sectors and the lesson fit; sector 24's lesson no longer calls it the final one | Spiked mines with a blinking light; a lit fuse flashes white; blasts are an expanding glow and ring with sparks; a chain is visibly staggered | 24 → 34               | Sky mines: a shot or a charge sets one off; the blast clears enemy rounds, damages raiders (live turrets shield a carrier core) and chains to neighbours; ramming one costs a shield (its own loss text)  | Mine schedule and formations; shot, chain, ram and charge detonation; turret shielding; draw; old save at 24; reaction-limited pilots clear 25-34 at 30/60/120 Hz; whole 34-sector campaign at each rate; blind and parked play stay ≤ 25 % |
| Iron Bastion   | Field select regridded to eight columns; field 24's tip no longer says "last field"; status test no longer hard-codes 24       | Polished blue plates with bevels and chevrons; steel sparks at every bounce                                                                   | 24 → 34               | Ricochet plates: elastic bounces off faces and corners (three, then stopped); a rebound can hit the tank that fired it (after 0.12 s); plates block tanks and enemy fire and stay off the beacon corridor | Face, slant and corner bounces conserve speed; bounce limit; own-rebound hit; plate fields, corridor rule; old save at 24; tip claims for plates and bounces; aiming bots clear 25-34 in both input modes at 30/60/120 Hz                   |
| Orbit Invaders | Encounter select regridded to eight columns; the old finale tip no longer says "final"                                         | Projectors drawn with a dish; pulsing links to screened ships; screens flash white when a round is stopped                                    | 20 → 30               | Shield projectors: every other ship within 48 px (beside, above, or a frigate overhead) is screened and takes no damage until the projector falls; the fleet's own rounds pass through projectors         | Screening and its end; projectors never screen each other; reach; clear column under every projector; screened frigates; the boss cannot clear its own screen; old save at 20; pilots clear 21-30 at 30/60/120 Hz; blind play ≤ 25 %        |

New levels:

- Sky Raiders 25-34 (tier MINEFIELD): Drift Field (single mines), Powder Sky (pairs, blasts wipe bursts), Chain Reef (rows that chain), Charge Field (a charge sets mines off), Smoke Harbor, Mine Gauntlet, Flak Canyon (blast the turrets), Storm Minefield, Sapper Line, and the finale Minelayer Throne (all four formations, all four strike kinds, six volleys).
- Iron Bastion 25-34: Ricochet Yard, Mirror Court, Bank Shot Alley, Echo Foundry, Pinball Works, Deflector Line, Shatter Hall, Glass Fortress, Ricochet Siege, and the finale Mirror Bastion (plates, steel, brick and every kind of tank).
- Orbit Invaders 21-30 (tier Shield Web): Shield Picket, Screen Line, Guarded Dive (a diving ship leaves its screen), Battery Screen, Fan Shelter, Warden Web, Shielded Frigate (projectors screen the boss), Lead Screen, Shield Storm, and the finale Aegis Dreadnought.

## Independent review

One round by a separate reviewer (read-only, own probes in `/tmp`, not kept). No crashes, loops, JSON or frame-rate problems were found; mine chains and plate bounces always terminate.

- H1 Orbit Invaders: in encounters 27 and 30 the boss's own volleys destroyed both projectors within 7 s, so the finale never used the screen. Fixed: the fleet's own rounds pass through projectors; regression test added.
- M2 Iron Bastion: enemies never fire into steel, plates included, so enemy shells almost never bounce and field 26's tip ("enemy shells bounce too") was false. Fixed by rewording: plates are a player tool and safe cover; the tips now say so. Enemy bank shots were not added (the AI would shell itself and the beacon).
- M3 Iron Bastion: field 27's tip said steel hides the gunners, field 32's that heavies stand behind plates; neither was true. Both tips rewritten.
- M4 all three: a player who finished the old campaign (24/24/20 saved) replays that level once to open the new ones, because the old save cannot tell "finished" from "reached". Left as is, consistent with batches 2 and 3.
- L5 Sky Raiders: sector 24's lesson still said "final carrier". Fixed.
- L6 Iron Bastion: a non-reflecting plate contact counted as a bounce. Fixed (only real reflections count). A shot aimed within 1 px of the 2 px seam between plates deflects off a corner; left as is, it is physically correct for the tile shapes.
- L7 Iron Bastion: a tank touching a plate lost armour to its own invisible rebound. Fixed with a 0.12 s grace before a rebound can hit its own tank.
- L8 Iron Bastion: the pressure numbers are flat across 25-34 (the late-field test requires the last fields to stay at the peak); difficulty rises through rosters (hit points 11 → 15) and denser plates. Left as is.
- L9 Sky Raiders: unexploded mines vanish when the carrier dies, like the strike zones. Left as is.

Tuning during testing: Sky Raiders sector 31 carrier fires slower and sector 33 dropped grid strikes (the reaction-limited pilot lost both at 30 Hz); Orbit Invaders encounter 21 gained a third rank (a hold-fire sweep won 5 of 8); Iron Bastion plates were moved out of the beacon corridor (rebounds were destroying the beacon) and field 30 lost two plates.

## Browser acceptance

Driven by `docs/quality/expansion/browser-check.mjs` in headless Chromium: desktop sessions by keyboard, phone sessions (emulated Pixel 7, portrait and landscape) by touch only. Each session opens the game from saved progress on its first new level (Sky Raiders 25, Iron Bastion 25, Orbit Invaders 21), so every run plays the new mechanic, and plays to an end screen in its language with no console errors, no page scroll or zoom and no overflow. The level-select sessions open the new finale. Raw data: [browser-report.json](browser-report.json); screenshots in `screenshots/`. The table is from the run after the review fixes.

| Game           | Session            | Outcome           | Seconds | Console errors | Scroll / zoom | Smallest touch button |
| -------------- | ------------------ | ----------------- | ------: | -------------: | ------------- | --------------------: |
| sky-raiders    | desktop-en         | One more try?     |      11 |              0 | none          |                   n/a |
| sky-raiders    | desktop-zh         | 再来一次？        |      11 |              0 | none          |                   n/a |
| sky-raiders    | phone-portrait-zh  | 再来一次？        |      12 |              0 | none          |                    44 |
| sky-raiders    | phone-landscape-en | One more try?     |      11 |              0 | none          |                    44 |
| sky-raiders    | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| iron-bastion   | desktop-en         | One more try?     |      23 |              0 | none          |                   n/a |
| iron-bastion   | desktop-zh         | 再来一次？        |      25 |              0 | none          |                   n/a |
| iron-bastion   | phone-portrait-zh  | 再来一次？        |      21 |              0 | none          |                    44 |
| iron-bastion   | phone-landscape-en | One more try?     |      20 |              0 | none          |                    44 |
| iron-bastion   | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
| orbit-invaders | desktop-en         | One more try?     |      13 |              0 | none          |                   n/a |
| orbit-invaders | desktop-zh         | 再来一次？        |      11 |              0 | none          |                   n/a |
| orbit-invaders | phone-portrait-zh  | 再来一次？        |      17 |              0 | none          |                    44 |
| orbit-invaders | phone-landscape-en | One more try?     |      12 |              0 | none          |                    44 |
| orbit-invaders | level-select-en    | opened last level |       - |              0 | none          |                   n/a |
