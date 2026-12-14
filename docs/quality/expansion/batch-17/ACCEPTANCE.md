# Expansion batch 17: Weightworks, Pixel Parkour

Date: 2026-12-14. Branch `claude/project-thread-921x6e`.

## What changed

| Game          | Fixes                                                                                                                                                                          | Fun and feel                                                                                                                                                            | Levels before → after | New mechanic                                                                                                                                                                                     | Tests added                                                                                                                                                                                                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Weightworks   | Machine select regridded to seven columns for 34 cells; description explains balloons; the last machine saves past the catalog; two rail masses can no longer start on one peg | Balloons are drawn as red balloons on a string with their lift as a negative number, in the tray, on the pegs and as the placement ghost; prompts name them as balloons | 24 → 34               | Balloons: tray pieces that pull their peg up with their lift (force −m). A hanging beam that its balloons outpull floats on a slack rope and loads nothing; its rope label reads 0 kg            | Signed force in evaluate and the solver against brute force; slack-rope rule; parse refusals; balloon prompts in both languages; snapshot and board; on all ten machines the solved layout fails once balloons are read as plain masses; the finale uses every mechanism; optima, greedy, climber and informed-random players cover 25-34; final save 35 |
| Pixel Parkour | Chinese game-over rows no longer touch (12 px pitch; a new best blinks in place of the BEST label)                                                                             | Clean-clear streak: HUD panel `STREAK Xn` / `连续 Xn`, a chime every fifth clear, a toast every tenth, run and saved best on the game-over panel                        | endless run           | Streak bonus: each hazard cleared in the runner's own lane pays min(streak, 10) × multiplier; a stumble, crash or absorbed crash ends it; gliding earns none. Saved as an optional `streak=` key | Capped bonus over 12 jumped hurdles; neighbouring lanes, ramps, blocks and smashed obstacles do not count; stumble and crash reset but keep the best; gliding earns nothing; seeded 4000 m autopilot runs reach a streak of at least 10; save round trip and legacy saves load 0                                                                         |

New Weightworks machines 25-34 (optimal moves 7 7 8 8 8 9 9 9 9 10, budget one spare move each): First Balloon, Light Hook, Two Balloons, Locked Lift, Floating Chain, Balloon Tipper, Twin Hooks, Upside Down, Air Ballast and the finale Sky Workshop (tilt gate, hanging beams, a lock, three sliders, a tipper, fixed masses and two balloons). Each has exactly one solved layout. The machines were found by a hill-climbing generator over the real solver and filtered against a greedy player before the quality file ran.

Does the mechanic change outcomes? Weightworks: on all ten machines the solved layout stops working when the balloons are read as plain masses (test). Parkour: the bonus is about a fifth of the score on the seeded autopilot runs (4000 m scored 4800-5400 against 4000 from distance), and blind play in the browser earned no streak at all.

## Independent review

One round by a separate reviewer (read-only; ran both Weightworks files and `cargo test`). It confirmed the balloon sign across drawing, physics, solver, prompts and snapshot, the "plain" wording, unique solutions within budget, once-only streak counting, frame-rate independence and the glyph coverage.

- H1 Weightworks (confirmed): machine 33 started two sliders on one peg. Fixed: the second starts on A −1; `parseMachine` rejects shared starting pegs (test).
- M1 Weightworks (confirmed): a slack rope's label read "−1 kg". Fixed: it reads 0 kg.
- M2 Parkour (confirmed, also seen in the browser screenshot): Chinese game-over rows touched at 10 px. Fixed as above.
- L1-L3 Weightworks: tips of 27, 29, 30 and 32 were vague or misleading (the tipper beams must stay level when solved). Reworded; 29 now explains the slack rope it relies on.
- L4 Weightworks (by design): a level gate needs a positive load on every beam, also top beams held up by balloons; consistent in every module and no machine relies on it.
- L5 (by design, as in batches 12-16): players who finished all 24 machines stored 24 and replay it once to open 25. New runs store one past the end.
- L6 Parkour (fixed): a runner drifting into a lane just as a hazard passed got credit. A hazard now counts only if the runner was in its lane at both ends of the step.
- L7-L8 Parkour (kept): smashing through during the revive grace keeps the streak (no mistake was made); the moving-train position is rebuilt in f32, and an oncoming train is essentially never passed in the runner's own lane.

## Browser acceptance

Weightworks: `docs/quality/expansion/browser-check.mjs` in headless Chromium after the review fixes, desktop by keyboard, an emulated Pixel 7 by touch only. Each session opens machine 25 from saved progress and places blind; the level-select session opens machine 34. Raw data: [browser-report.json](browser-report.json).

| Game        | Session            | Outcome           | Seconds | Console errors | Scroll / zoom | Overflow px | Smallest touch button |
| ----------- | ------------------ | ----------------- | ------: | -------------: | ------------- | ----------: | --------------------: |
| weightworks | desktop-en         | One more try?     |      18 |              0 | none          |           0 |                   n/a |
| weightworks | desktop-zh         | 再来一次？        |      12 |              0 | none          |           0 |                   n/a |
| weightworks | phone-portrait-zh  | 再来一次？        |      25 |              0 | none          |           0 |                    44 |
| weightworks | phone-landscape-en | One more try?     |      19 |              0 | none          |           0 |                    44 |
| weightworks | level-select-en    | opened last level |       - |              0 | none          |           - |                   n/a |

Pixel Parkour: `docs/quality/expansion/parkour-check.mjs` loads the real WebGL page, starts runs and plays 40 s per session by keyboard (desktop, en and zh) or by tapping the wrapper buttons (Pixel 7 portrait zh, landscape en). A second short script preloads a save with a best streak of 12 and captures the game-over panel in both languages (`parkour/gameover-*.png`). Raw data: [parkour/parkour-report.json](parkour/parkour-report.json).

| Session            | Page errors | Console warnings                                       | Horizontal overflow | Zoom | Smallest button | Page scrolled during play |
| ------------------ | ----------: | ------------------------------------------------------ | ------------------- | ---- | --------------: | ------------------------- |
| desktop-en         |           0 | 4 "GPU stall due to ReadPixels" (from the screenshots) | no                  | 1    |              44 | no                        |
| desktop-zh         |           0 | 0                                                      | no                  | 1    |              44 | no                        |
| phone-portrait-zh  |           0 | 0                                                      | no                  | 1    |              44 | no                        |
| phone-landscape-en |           0 | 0                                                      | no                  | 1    |              44 | yes, 412 px (see below)   |

The saves written in the browser carry the new `streak=` line, and the preloaded best of 12 survives a run that earned 0.

## Not done and limits

- **Parkour in a phone held sideways, outside fullscreen:** the movement buttons sit below the game, so the page must scroll to reach them (the tap driver scrolled 412 px). The Fullscreen button already gives a side-column layout with every control on screen. The wrapper page (`public/parkour/index.html`, `parkour.css`) is hand-written and lives only under `public/parkour/`, which this pass must not hand-edit, so the non-fullscreen landscape layout and a wrapper sentence about streaks were not changed.
- The blind browser runs never built a streak, so the in-run `STREAK` panel was checked by the Rust tests and layout arithmetic, not by a screenshot. The game-over rows were checked by screenshot.
- Audible quality and physical touch devices were not measured.

## Suite

Weightworks unit and quality files: 71 of 71. Parkour: 105 of 105 Rust tests, native and WASM clippy, `cargo fmt --check`, 15 of 15 web tests after the final rebuild. `npm run check` passes. The full suite on `95789c8` (both games and the review fixes; later commits touch only docs and browser policies) passed 3,859 of 3,859.
