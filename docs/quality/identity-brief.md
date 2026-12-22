# Brief: give one pixel-arcade game its own identity

Repo: `/Users/samshuai/projects/apps/games/pixel-arcade` (49 browser games, plain ES modules, no dependencies, Node test runner). You own exactly ONE game, named in your task. Other agents are editing other games in this same checkout at the same time.

## What you may touch

- `src/games/<id>.js` and `src/games/<id>-*.js` (you may add new `src/games/<id>-*.js` modules)
- `tests/<id>.test.js`, `tests/<id>-quality.test.js`, and a new `tests/<id>-identity.test.js`

Nothing else. Do not edit shared files (`src/shared/**`, `src/app.js`, `src/catalog.js`, `tests/catalog.test.js`, `tests/harness.js`, docs, package.json) or any other game. Do not run git commands that change state (no add, commit, stash, checkout, restore, reset, clean). Do not run the whole test suite (it takes a long time and other games are mid-edit); run only the commands listed under Verify. Do not start a server or a browser; the parent does browser play.

## Read first

1. `docs/GAME-CONTRACT.md` (short; the rules for every game, including the new `meta.audio` and `meta.signature`).
2. `src/shared/audio.js` (the voice format and `voiceProblems`).
3. `docs/quality/identity-ledger.md`: your game's row is your assignment; the other rows show what the other 48 games get, so you can stay distinct from them.
4. Your game's row in `docs/quality/expansion/README.md` and the batch `ACCEPTANCE.md` it links: the game recently gained ten levels and an expansion mechanic. Your signature mechanic must be different from it, must work on the new levels, and must fit together with it.
5. All of your game's source modules and both of its test files. Understand the existing tests before changing anything: many contain scripted solutions, bots, exact scores and frame-rate equality checks.

## Deliver three things

### 1. Signature mechanic

Implement the mechanic assigned in your task. It must:

- Change the player's decisions (a real trade-off, not decoration), while the core loop stays recognisable.
- Be additive: existing level data, scripted solutions, bots, saved scores and `env.progress` keep working. A player who never uses it gets exactly the old game (same score, same state evolution) unless your task says otherwise.
- Be available from level 1 and teachable within seconds: add a bilingual on-canvas hint or prompt the first time it is relevant, and a persistent small HUD element showing its resource/state.
- Be reachable by keyboard AND by touch (a `meta.touchControls` button with a short bilingual label, or a canvas-pointer route). If the game has a 2-player mode with `multiplayerTouchControls`, cover both players sensibly or state clearly why the mechanic is solo-only.
- Never use `Escape`, `KeyP` or `KeyR`. Touch codes must match `/^(Arrow(Left|Right|Up|Down)|Key[A-Z]|Space|Enter|Comma|Period|Shift(Left|Right))$/`.
- Be deterministic: randomness only through `env.random`. If the game's tests require identical results at 30/60/120 Hz, the mechanic must satisfy that too.
- Appear in `getState()` as JSON-safe, finite values (so tests and the parent can observe it), and in `meta.keys` if it has a key.
- Not be farmable for unbounded score and not let blind play (idle, mashing, random keys) win more often than the existing quality tests allow.
- Declare `meta.signature = { name: {en, zh}, description: {en, zh} }`. The name is the mechanic name from your task. The description is one sentence (about 60-140 characters in English) that says how to trigger it and what it trades. en and zh must differ and both be natural.

### 2. Sound character

Declare `meta.audio = { wave, pitch, cues }` using exactly the wave and pitch assigned in your task (they are unique across the shelf; do not change them).

- Add 3-8 cues of your own that fit the theme (each cue: 1-6 steps of `[fromHz, toHz, seconds, wave?, delaySeconds?]`; limits in `VOICE_LIMITS`). Multi-step cues make short phrases (arpeggios, two-tone clanks, sweeps).
- You may also define cues named `coin`, `hit`, `shoot`, `win`, `lose` or `move` to replace a shared sound for this game. This re-voices existing events without changing the names the game emits, so existing sound-log assertions keep passing. Prefer this over renaming emitted sounds.
- Emit your new cues with `env.sound('<cue>')` for the signature mechanic and for important events that are silent today. Keep existing emitted names where existing tests assert them.
- `voiceProblems(meta.audio)` must return `[]`. Do not spam: at most a few sounds a second (the host drops sounds closer than 25 ms).

### 3. Look

Give the game the look assigned in your task: its own palette, motion and effects, so a screenshot is recognisable as this game and no longer shares the house navy/teal template. Rules:

- Canvas is 480x320, hard pixel shapes, original art only (no third-party art, characters or trademarks).
- Keep all gameplay-critical information at least as readable as today (collision shapes must still match what is drawn; prompts and HUD text stay legible; Chinese text renders with system fonts via `drawPixelText`). Do not shrink text below what the existing quality tests allow.
- Add motion/effects that fit the theme (particles, glow, trails, ambient animation, screen shake). Effects must be bounded (cap arrays), must not affect gameplay, and must not break frame-rate-equality tests: keep purely cosmetic state out of anything those tests compare, or advance it deterministically.
- The shelf thumbnail is the game's first `draw()` on a fresh instance at half scale, so the opening frame should already show the new look.
- `draw(ctx)` must work with the proxy context in `tests/harness.js` (unknown methods are no-ops; do not rely on return values of ctx calls other than `measureText`, `createLinearGradient`, `createRadialGradient`).

## Lessons from earlier batches (review findings to avoid)

- Cosmetic effects must not freeze on screen when the run ends: `update` stops once the phase leaves `playing`, so either do not draw shake, flash or flare when the phase is not `playing`, or clear them when the game ends.
- Per-object mechanic state (flags, timers, heat, "who is using it") must be cleared when the object moves, grows, resets or changes owner. Walk every transition of the object, not only the happy path.
- If the mechanic changes a rule that existing copy states (the description, a prompt, a tip), update that copy in both languages so no text on screen is false. Some strings are pinned by existing tests: keep the pinned phrase and add to it.
- Never tell the player to do something that cannot work: when the mechanic is unavailable (no room, wrong tile, no charges) say so once, with a refusal cue, and hide its prompts and pips.
- A held key must not trigger a second, different action as a side effect of the mechanic. Check held input against every action the same key has.
- `meta.signature.description` must name every way the mechanic's resource is gained and lost, and stay within the length your own test allows.
- The machine runs Node 26. Do not write tests or bots whose outcome depends on engine details, such as `array.sort(() => random() - 0.5)`; shuffle with an explicit Fisher-Yates loop over `env.random` or a seeded generator.
- When the HUD says the mechanic will work now (a target in reach, a legal tile), using it on that same tick must work. Compute the prompt and the action from the same geometry and state, and test it over many positions and start ticks, not only where a searched seed happens to pass.
- Do not pick test seeds by searching for one that passes. Assert over a stated range of seeds, or build the situation directly.
- Anything the player places or changes must not be able to stall the game: enemies, timers and loss conditions must keep working whatever the player builds, blocks or holds. Test a greedy abuser of the mechanic on every level.
- Put the mechanic's state in the status line (`getState().status`) as well as on the canvas, in both languages, so the host HUD shows whether it is ready, used or unavailable.
- Test every input route to the mechanic, including a canvas tap or click away from the player's piece: a pointer press can also move or aim on the same step and change the outcome a preview promised.
- Check how the player's own objects (shots, pieces, followers) interact with the mechanic's object on the step it appears: they must not damage, block or consume it by accident.
- Wherever the game places the player without their choice (respawn, level start, a retry, a teleport), the spot must be safe from anything the mechanic left behind.
- The mechanic must change decisions on most levels, starting with the first minutes of play. If it depends on a feature only a few levels have, widen the rule (not the level data) until it matters wherever the core loop does, and say in your report on how many levels it offers a real choice.
- A new checkpoint, anchor or marker must not change what is safe elsewhere: ground, routes and refills that were safe before must stay safe after the mechanic is used.
- Blind play (idle, mashing, random keys, touring stations) must stay well under the existing win caps with your mechanic in use: measure over many seeds, not only the seeds a test happens to use.

## Tests

Write `tests/<id>-identity.test.js` (Node `node:test` + `node:assert/strict`, helpers from `tests/harness.js`) BEFORE or alongside the implementation. It must drive the game only through public input (`update(dt, input)`) and observe `getState()`, `harness().sounds` and `harness().ends`. Cover at least:

- the mechanic triggers through its documented key, and through its touch code or pointer route;
- it changes the outcome compared with not using it (the decision is real), including its cost or risk;
- refusals and limits (no resource, wrong moment, cooldown, once-per-level cap), with no state change and no farming;
- it resets correctly on a new level, a retry and a new instance;
- a player who never uses it gets the old behaviour (existing tests already check most of this; add one direct check);
- same result at 30, 60 and 120 Hz if the game's other tests check that;
- the mechanic used on at least one expansion level and together with the expansion mechanic (state the interplay rule you chose);
- `meta.signature` and `meta.audio` are well formed (`voiceProblems` empty, assigned wave and pitch, your cues exist), and each new cue is actually emitted by some reachable event;
- a draw smoke test with `mockContext()` in states where the mechanic and the new effects are active, in both languages;
- long seeded run with the mechanic in use: finite state, bounded arrays, at most one `end`.

Existing tests must keep passing unmodified. If an existing assertion pins something that legitimately must change because of the new mechanic (typically an exact touch-control list, `meta.keys` length, or a list of handled keys), change only that assertion, minimally, and report it with the old and new value. Never delete, skip, loosen or rewrite a test to get a pass. If an existing test fails for a reason you cannot resolve without weakening it, change your design instead.

## Code style

- Match the surrounding code's naming and idiom. Prettier config: single quotes, trailing commas, width 100.
- Do NOT write any comments in code you add or edit: no inline, block or doc comments, no commented-out code. Leave existing comments as they are. Use clear names.
- No new dependencies, no network calls, relative imports only, modules must import under Node.

## Verify (run these, fix until all pass)

```
cd /Users/samshuai/projects/apps/games/pixel-arcade
node --test tests/<id>.test.js tests/<id>-quality.test.js tests/<id>-identity.test.js
node --test --test-name-pattern="<id>|declared voices|forty-nine" tests/catalog.test.js
node tools/check.mjs
npx prettier --check "src/games/<id>*.js" "tests/<id>*.test.js"
node --experimental-test-coverage --test-coverage-include="src/games/<id>*" --test tests/<id>.test.js tests/<id>-quality.test.js tests/<id>-identity.test.js 2>&1 | tail -30
```

Line coverage of your game's modules should stay at or above 80% and not drop noticeably. If the catalog test fails on another game's voice or signature, that is another agent mid-edit: re-run later, do not touch their files.

## Final report (your last message; keep it under 350 words)

1. Files changed or added.
2. Mechanic as built: rules, numbers, cost, limits.
3. Exact controls: keyboard key(s), touch button label/code or pointer route.
4. Browser recipe: the shortest concrete steps from a fresh start of level 1 to see the mechanic work (which keys, how long, what should appear), plus what the new look and HUD element look like, in both languages if text differs.
5. Sound: cues defined and when each fires.
6. Tests added (count) and the final result lines of the verify commands.
7. Every existing test assertion you changed (file, test name, old value, new value, why), or "none".
8. Limitations or anything you are unsure about.
