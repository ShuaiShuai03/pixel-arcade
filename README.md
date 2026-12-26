# Pixel Arcade

An arcade island with **59 original browser games**, plus **Pixel Parkour**. Forty-nine are pixel art; the ten newest are drawn in smooth, high-resolution styles, from low-poly 3D to paper theatre. Play free on a keyboard or touch screen, in English or Simplified Chinese.

**[Play Pixel Arcade](https://shuaishuai03.github.io/pixel-arcade/)**

No account, downloads, ads, analytics, or CDN dependencies. Personal bests and language preferences are stored only in the current browser.

## The collection

| Game           | What you play                                                            | Players |
| -------------- | ------------------------------------------------------------------------ | ------- |
| Snowball Siege | Snow foes and roll them across forty floors, some glowing with hot coals | 1       |
| Ember Knights  | Duel thirty castle champions over fire grates, or a friend best of three | 1 or 2  |
| Bomb Garden    | Bomb through thirty-two gardens of crates and regrowing hedges           | 1 or 2  |
| Iron Bastion   | Defend a beacon across 34 fields, banking shells off ricochet plates     | 1       |
| Sky Raiders    | Defeat 34 carrier sectors and chain drifting sky mines                   | 1       |
| Neon Snake     | Steer through thirty gardens of gates, underpasses and portals           | 1       |
| Starbreaker    | Break through thirty orbital fields, from reactors to steel vaults       | 1       |
| Orbit Invaders | Protect the moon colony through 30 encounters and shield projectors      | 1       |
| River Hop      | Hop 30 crossings of traffic, turtles, a ferry and sinking stones         | 1       |
| Meteor Drift   | Blast through thirty-two asteroid sectors, some bent by gravity wells    | 1       |
| Blockfall      | Build lines, dig rubble and outpace a rising floor in 30 districts       | 1       |
| Gem Match      | Match shapes, restore soil and harvest seed pods in 30 gardens           | 1       |
| Crate Keeper   | Push crates through 30 warehouses, filling pits, with undo and hints     | 1       |
| Minefield      | Deduce safe ground in 30 fields of sectors, rubble and cross sensors     | 1       |
| Memory Grove   | Remember pairs, lanterns, triples and echoes in 30 windy clearings       | 1       |
| Pixel Rally    | Draft and pass through traffic and race a gold pace ghost for medals     | 1       |
| Paddle Duel    | Win a seven-point match against a friend or a four-tier computer         | 1 or 2  |
| Pinball Pocket | Work the flippers, finish missions, and shoot the ramp for jackpots      | 1       |
| Dungeon Dash   | Clear thirty chambers, blast powder kegs, and reach the vault            | 1       |
| Bubble Pop     | Bank capsules, match symbols and burst puffers in 30 caverns             | 1       |
| Pixel Parkour  | Run through a three-lane rail yard, upgrade gear, and complete missions  | 1       |

The collection uses original code and artwork inspired by classic game mechanics. It does not include the assets or characters of commercial arcade games.

The collection is being expanded and refined in batches of at most three games. All fifty games have passed initial acceptance; batch 18 added [Weightworks](docs/quality/batch-18/weightworks/ACCEPTANCE.md) and [Phase Tiles](docs/quality/batch-18/phase-tiles/ACCEPTANCE.md), after batch 17 added [Mirror Lab](docs/quality/batch-17/mirror-lab/ACCEPTANCE.md), [Circuit Weaver](docs/quality/batch-17/circuit-weaver/ACCEPTANCE.md) and [Tide Lock](docs/quality/batch-17/tide-lock/ACCEPTANCE.md). Level-based games have at least 20 levels. The [quality schedule](docs/quality/BATCHES.md) tracks the 50-game target and the required second independent review after development is complete.

### Smooth-art games

None of these ten uses pixel art. Each has its own look, twenty levels and one mechanic found nowhere else on the shelf.

| Game          | What you play                                                             | Look                    | Players |
| ------------- | ------------------------------------------------------------------------- | ----------------------- | ------- |
| Last Daylight | Carry sun-drops around a tiny globe and light its lamps ahead of the cold | Low-poly 3D planet      | 1       |
| Murmuration   | Steer a starling flock, spread to feed, tighten to dazzle hawks           | Dusk silhouettes        | 1       |
| Foldway       | Fold a printed sheet so its back becomes a path for a ladybird            | Origami paper           | 1       |
| Molten        | Heat, blow, pinch and chill glass to match a drawn outline                | Glowing blown glass     | 1       |
| Beacon Bay    | Keep reefs glowing with a lighthouse beam so ships can steer clear        | Night-sea poster        | 1       |
| Tautline      | Whip waves along a shared string to surf a bead past your rival           | Bauhaus geometry        | 1 or 2  |
| Shadow Stage  | Move a lamp so puppet shadows become ground for a shadow walker           | Lantern-lit paper stage | 1       |
| Kaleido Heart | Gather light with every reflection of yourself, or fold them away         | Kaleidoscope glass      | 1       |
| Isobar Post   | Place high and low pressure to blow a mail balloon home                   | Printed weather map     | 1       |
| Carrier Wave  | Tune a live wave so its forecast threads every gate                       | Glowing oscilloscope    | 1       |

See [the acceptance notes](docs/quality/smooth-ten/ACCEPTANCE.md).

## Controls

Each game displays its own controls and goal beside the canvas. The shared controls are:

- **P / Escape:** pause or resume.
- **R:** restart, keeping your personal best.
- **Touch:** use the on-screen buttons or tap the board in pointer games.
- **Local two-player:** choose two players before starting; both players share a keyboard.
- **Sound:** use the header toggle. Sound is off by default.
- **Language:** use the EN / 中文 toggle. Both languages are available in every game.

Leaving the tab automatically pauses the active game. Pixel Parkour has its own menu, save system, and controls explained on its page.

## Run locally

Use Node.js 24 or newer:

```sh
npm ci
npm run dev
```

Open the local address printed by the server. Serve over HTTP; browser modules cannot be played by opening `index.html` directly from the filesystem.

```sh
npm test
npm run test:coverage
npm run check
npm run build
```

`npm run build` copies the static application into `dist/`. The live GitHub Pages site serves the repository's `main` branch from the root; `.nojekyll` preserves the static files. All paths are relative so the site also works below a repository path.

## Organization

```text
pixel-arcade/
  index.html              Arcade hub and shared game screen
  src/app.js              Navigation, input, audio, scores, language
  src/games/              Fifty-nine independent game modules
  src/shared/             Small shared utilities
  src/world.js            Original pixel island illustration
  public/parkour/         Runnable Pixel Parkour WebAssembly port
  vendor/pixel-parkour/   Attributed source snapshot for the web port
  tests/                  Rules, full playthroughs, and host regressions
  tools/                  Local server, static checks, and builds
  docs/                   Integration contract and acceptance evidence
```

The parent `games` directory is not a repository. Pixel Arcade and the original [Pixel Parkour](https://github.com/ShuaiShuai03/pixel-parkour) remain independent repositories. The browser port is an attributed source snapshot rather than a dependency on a mutable branch. See [the port notes](docs/PARKOUR.md) and [the game interface](docs/GAME-CONTRACT.md).

## License

MIT for the original arcade code and artwork. The Pixel Parkour source and its included font license retain their original attribution. See [LICENSE](LICENSE), the licenses in `vendor/pixel-parkour`, and [the browser port's third-party notices](public/parkour/THIRD-PARTY-NOTICES.txt).
