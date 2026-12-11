# Level retrofit plan

At the user's direction (2026-11-05), every level-based game must ship at least **20 levels**, and the collection target is **50 accepted games**. This plan tracks the retrofit of already-accepted games. New and in-progress games follow the same rule from the start. The host provides `env.progress` (see [the game contract](../GAME-CONTRACT.md#level-based-games)) for a level select or continue.

Each retrofit goes through the normal gates: owner build, independent review, real-browser acceptance on a sample of levels (the opening levels, a middle level and the final level, all through the level select), and integration.

## Expansion pass (2026-12-11)

Every level-based game now gains at least 10 levels and a new mechanic; see [the expansion record](expansion/README.md). Counts below are updated as each game is expanded.

## Inventory (read-only audit)

Effort: S = level data only, M = data plus some mechanics or tests, L = structural rework.

| Game             | Current levels | Data             | Effort | Status                       |
| ---------------- | -------------: | ---------------- | :----: | ---------------------------- |
| crate-keeper     |             20 | `LEVELS`, solver |   S    | done (final review)          |
| wallrunner-relay |             20 | `COURSES`        |   S    | done (final review)          |
| clockwork-bridge |             20 | `LEVELS`         |   S    | done (final review)          |
| glider-ridge     |             20 | `COURSES`        |   S    | done (final review)          |
| burrow-rescue    |             20 | `LEVELS`         |   S    | done (final review)          |
| raft-rush        |             20 | `LEVELS`         |   S    | done (final review)          |
| shield-sentinel  |             20 | `LEVELS`         |   S    | done (final review)          |
| dash-duelist     |             20 | `LEVELS`         |   S    | done (final review)          |
| tether-twins     |             20 | `ROOMS`          |   S    | done (final review)          |
| vine-warden      |             20 | `LEVELS`         |   S    | done (final review)          |
| river-hop        |             20 | `LEVELS`         |   S    | done (final review)          |
| snowball-siege   |             30 | `FLOORS`         |   M    | done (batch 16)              |
| starbreaker      |             30 | `LEVELS`         |   M    | expanded (expansion batch 1) |
| meteor-drift     |             32 | `LEVELS`         |   M    | expanded (expansion batch 2) |
| ember-knights    |             20 | `STAGES`         |   M    | done (final review)          |
| bomb-garden      |             22 | `GARDENS`        |   M    | done (final review)          |
| sky-raiders      |             24 | `SECTORS`        |   M    | done (final review)          |
| iron-bastion     |             24 | `FIELDS`         |   M    | done (final review)          |
| orbit-invaders   |             20 | `LEVELS`         |   M    | done (final review)          |
| bubble-pop       |             20 | `LEVELS`         |   M    | done (final review)          |
| blockfall        |             20 | `LEVELS`         |   M    | done (final review)          |
| gem-match        |             20 | `LEVELS`         |   M    | done (final review)          |
| minefield        |             20 | `LEVELS`         |   M    | done (final review)          |
| memory-grove     |             20 | `LEVELS`         |   M    | done (final review)          |
| gravity-courier  |             20 | `COURIER_ROOMS`  |   M    | done (final review)          |
| grapnel-gorge    |             20 | `LEVELS`         |   M    | done (final review)          |
| dungeon-dash     |             20 | `LEVELS`         |   L    | done (final review)          |
| neon-snake       |             30 | `LEVELS`         |   L    | expanded (expansion batch 1) |

Not level-based (no retrofit needed): pinball-pocket (one table), paddle-duel (single match), pixel-rally (one continuous course), lantern-climber (one continuous tower). Pixel Parkour is a separate project.

In development now with at least 20 levels: Echo Hunter, Mimic Vault and Frost Forge. Magnet Marauder will be reopened for 20 chambers.
