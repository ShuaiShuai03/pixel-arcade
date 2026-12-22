# Expansion batch 1: Starbreaker, Neon Snake, Pinball Pocket

Date: 2026-12-11. Branch `claude/project-thread-921x6e`.

## What changed

| Game           | Fixes                                                                                                                                                                                                                                   | Fun and feel                                                                                                                                                                                                               | Levels    | New mechanic                                                          | Tests added                                                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Starbreaker    | Ball cannot ping-pong flat between steel faces; speed cap re-applied after moving-brick bounces; field select fits 30 fields                                                                                                            | Launch aim guide; a dry spell of 15 s returns an emergency catch (kills last-brick dead time); score and combo popups, brick shards, reactor blast rings, screen shake, flashes                                            | 20 → 30   | Steel bricks and drifting steel shutters; finale "Steel Star"         | Steel reachability flood fill; steel deflects and never breaks; blasts pass steel; bounded juice; old progress (20) opens and continues to 21; planning bot clears all 30 fields at 30/60/120 Hz                               |
| Neon Snake     | Body drawn split across a jump; a pad the body lies on is solid (review M3); finale exit no longer faces stone (review M2)                                                                                                              | Warp rings at both pads; pulsing coloured pads per pair                                                                                                                                                                    | 20 → 30   | Portal pads, also usable as doors set into walls; finale "Neon Nexus" | Warp keeps heading; occupied exit and occupied pad crash; fruit never on pads; every exit has a free cell ahead; no stroke spans a jump; old progress continues; portal-aware planner clears all 30                            |
| Pinball Pocket | Ball resting beside the launch lane gets a ball-search kick (review note); a canvas touch no longer releases a held flipper button (review note); banner moved out of the ball path (review note); end message correct with extra balls | Rotating missions light a ramp jackpot that expires after 30 s; combos every third quick hit; extra ball at 30,000; 8 s ball save once per ball; sparks, shake, flashes, popups; mission and combo HUD in the side gutters | one table | Missions and jackpot, combos, extra ball, ball save                   | Ball save once per ball and expiry; mission → jackpot → ramp; jackpot expiry; combo build and decay; extra ball (also when a combo bonus crosses it); ball search and cradle safety; touch override; bounded feedback in en/zh |

Shared: `src/style.css` raises narrow-phone touch buttons from 41 px to 44 px.

## Independent review

One round by a separate reviewer (read-only, own probes: hostile-input fuzz in both languages over 12 seeds, 30-seed perfect-paddle runs on every steel field, 20,000 pinball throws for ball search, exhaustive pad/entry scan).

- Starbreaker: pass. Note: ball speed could exceed the cap after moving-brick bounces; capped after those contacts now.
- Neon Snake: pass with notes. M2 finale pad exit faced stone: moved pad to (8,10), plus an exhaustive exit test. M3 head could enter a pad the body lay on: now a body crash, planner updated, test added. L4 a draw test did not draw its state: rewritten to assert no stroke spans a jump.
- Pinball Pocket: changes needed. M1 a combo bonus crossing 30,000 skipped the extra ball: routed through the award path, test added.
- L5 uncommitted files: committed with this record.

All findings are fixed; none left open.

## Browser acceptance

`node docs/quality/expansion/browser-check.mjs docs/quality/expansion/batch-01 starbreaker neon-snake pinball-pocket` against `npm run dev`, Chromium via Playwright. Real input only: keyboard on desktop (1280 × 800), taps and holds on the touch buttons on a Pixel 7 profile with touch emulation (portrait in Chinese, landscape in English using the host's full-window layout). Results are in [browser-report.json](browser-report.json) with screenshots in `screenshots/`.

- Every session ended on the host's loss overlay with the game's localized message, no console or page errors, no page scroll or zoom, no horizontal overflow, and every touch button at least 44 px.
- Saved progress opened Starbreaker's and Neon Snake's level select at 30/30 and started the finale (screenshots `*-select.png`, `*-last-level.png`).
- Wins of every new level are proved by the deterministic tests, not in the browser.
- A later re-run found a real Pinball bug: on the phone, a flailing player kept earning extra balls from the ×5 multiplier and was still playing after 20 minutes (17 balls, 2.4 M points). Extra balls now come at 30,000, 90,000 and 210,000 and stop at three per game (`nextExtraBall`, test added). The re-run then ended cleanly in all four sessions.

## Not verified

- Real phones and browsers other than Chromium; touch was emulated.
- Audio was not listened to.
