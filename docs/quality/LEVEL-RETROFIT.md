# Level retrofit plan

At the user's direction (2026-11-05), every level-based game must ship at least **20 levels**, and the collection target is **50 accepted games**. This plan tracks the retrofit of already-accepted games. New and in-progress games follow the same rule from the start. The host provides `env.progress` (see [the game contract](../GAME-CONTRACT.md#level-based-games)) for a level select or continue.

Each retrofit goes through the normal gates: owner build, independent review, real-browser acceptance on a sample of levels (the opening levels, a middle level and the final level, all through the level select), and integration.

## Expansion pass (2026-12-11)

Every level-based game now gains at least 10 levels and a new mechanic; see [the expansion record](expansion/README.md). Counts below are updated as each game is expanded.

## Inventory (read-only audit)

Effort: S = level data only, M = data plus some mechanics or tests, L = structural rework.

| Game              | Current levels | Data             | Effort | Status                        |
| ----------------- | -------------: | ---------------- | :----: | ----------------------------- |
| crate-keeper      |             30 | `LEVELS`, solver |   S    | expanded (expansion batch 6)  |
| wallrunner-relay  |             30 | `COURSES`        |   S    | expanded (expansion batch 8)  |
| clockwork-bridge  |             30 | `LEVELS`         |   S    | expanded (expansion batch 8)  |
| glider-ridge      |             30 | `COURSES`        |   S    | expanded (expansion batch 9)  |
| burrow-rescue     |             30 | `LEVELS`         |   S    | expanded (expansion batch 9)  |
| raft-rush         |             30 | `LEVELS`         |   S    | expanded (expansion batch 9)  |
| shield-sentinel   |             30 | `LEVELS`         |   S    | expanded (expansion batch 10) |
| dash-duelist      |             30 | `LEVELS`         |   S    | expanded (expansion batch 10) |
| tether-twins      |             30 | `ROOMS`          |   S    | expanded (expansion batch 10) |
| vine-warden       |             30 | `LEVELS`         |   S    | expanded (expansion batch 11) |
| magnet-marauder   |             35 | `CHAMBERS`       |   M    | expanded (expansion batch 11) |
| echo-hunter       |             30 | `CAVERNS`        |   M    | expanded (expansion batch 11) |
| frost-forge       |             32 | `STAGES`         |   M    | expanded (expansion batch 12) |
| mimic-vault       |             32 | `ROOM_DEFS`      |   M    | expanded (expansion batch 12) |
| orbit-gardener    |             34 | `GARDEN_DEFS`    |   M    | expanded (expansion batch 12) |
| comet-catcher     |             32 | `LEVEL_DEFS`     |   M    | expanded (expansion batch 13) |
| conveyor-chef     |             32 | `SHIFTS`         |   M    | expanded (expansion batch 13) |
| firefly-trail     |             34 | `MEADOWS`        |   M    | expanded (expansion batch 13) |
| rail-switch       |             30 | `LEVELS`         |   M    | expanded (expansion batch 14) |
| tilt-lab          |             32 | `LABS`           |   M    | expanded (expansion batch 14) |
| stacksmith        |             32 | `LEVELS`         |   M    | expanded (expansion batch 15) |
| traffic-conductor |             30 | `LEVELS`         |   M    | expanded (expansion batch 15) |
| mirror-lab        |             32 | `ROOM_DEFS`      |   M    | expanded (expansion batch 15) |
| circuit-weaver    |             34 | `BOARD_DEFS`     |   M    | expanded (expansion batch 16) |
| tide-lock         |             32 | `LEVEL_DEFS`     |   M    | expanded (expansion batch 16) |
| phase-tiles       |             36 | `BOARD_DEFS`     |   M    | expanded (expansion batch 16) |
| weightworks       |             34 | `MACHINE_DEFS`   |   M    | expanded (expansion batch 17) |
| river-hop         |             30 | `LEVELS`         |   S    | expanded (expansion batch 5)  |
| snowball-siege    |             40 | `FLOORS`         |   M    | expanded (expansion batch 14) |
| starbreaker       |             30 | `LEVELS`         |   M    | expanded (expansion batch 1)  |
| meteor-drift      |             32 | `LEVELS`         |   M    | expanded (expansion batch 2)  |
| ember-knights     |             30 | `STAGES`         |   M    | expanded (expansion batch 3)  |
| bomb-garden       |             32 | `GARDENS`        |   M    | expanded (expansion batch 3)  |
| sky-raiders       |             34 | `SECTORS`        |   M    | expanded (expansion batch 4)  |
| iron-bastion      |             34 | `FIELDS`         |   M    | expanded (expansion batch 4)  |
| orbit-invaders    |             30 | `LEVELS`         |   M    | expanded (expansion batch 4)  |
| bubble-pop        |             30 | `LEVELS`         |   M    | expanded (expansion batch 5)  |
| blockfall         |             30 | `LEVELS`         |   M    | expanded (expansion batch 5)  |
| gem-match         |             30 | `LEVELS`         |   M    | expanded (expansion batch 6)  |
| minefield         |             30 | `LEVELS`         |   M    | expanded (expansion batch 6)  |
| memory-grove      |             30 | `LEVELS`         |   M    | expanded (expansion batch 7)  |
| gravity-courier   |             30 | `COURIER_ROOMS`  |   M    | expanded (expansion batch 7)  |
| grapnel-gorge     |             30 | `LEVELS`         |   M    | expanded (expansion batch 8)  |
| dungeon-dash      |             30 | `LEVELS`         |   L    | expanded (expansion batch 3)  |
| neon-snake        |             30 | `LEVELS`         |   L    | expanded (expansion batch 1)  |

Not level-based (no retrofit needed): pinball-pocket (one table), paddle-duel (single match), pixel-rally (one continuous course), lantern-climber (one continuous tower; expansion batch 7 added ascent chains, embers and summit medals). Pixel Parkour is a separate project (an endless runner; expansion batch 17 added a clean-clear streak).

Echo Hunter and Magnet Marauder shipped with 20 and 25 levels and were expanded in expansion batch 11; Frost Forge and Mimic Vault shipped with 22 levels and Orbit Gardener with 24, and all three were expanded in expansion batch 12. Comet Catcher and Conveyor Chef shipped with 22 levels and Firefly Trail with 24, and all three were expanded in expansion batch 13. Rail Switch shipped with 20 timetables, Tilt Lab with 22 labs and Snowball Siege with 30 floors, and all three were expanded in expansion batch 14. Stacksmith shipped with 22 jobs, Traffic Conductor with 20 shifts and Mirror Lab with 22 rooms, and all three were expanded in expansion batch 15. Circuit Weaver shipped with 24 boards, Tide Lock with 22 locks and Phase Tiles with 26 boards, and all three were expanded in expansion batch 16. Weightworks shipped with 24 machines and was expanded in expansion batch 17.
