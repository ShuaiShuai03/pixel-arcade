# Ten smooth-art games

Added on 2026-12-25 at the user's request, beyond the earlier 50-game target. The one hard rule was that none of the ten may use a pixel-art style.

## How the art rule is enforced

- Every game sets `meta.art: 'smooth'`. The host then draws it on a 1440 x 960 canvas with smoothing on and without `image-rendering: pixelated`. Shelf cards follow the same rule.
- All artwork is code-drawn paths, curves and gradients. A test in each suite rejects the pixel helpers, and host tests check the canvas size and the CSS.

## Games

| Game          | Look                | Voice        | Signature mechanic | Levels |
| ------------- | ------------------- | ------------ | ------------------ | ------ |
| Last Daylight | Low-poly 3D planet  | triangle@1   | Chase the Sunrise  | 20     |
| Murmuration   | Dusk silhouettes    | sine@1.3     | Dark Ball          | 20     |
| Foldway       | Origami paper       | triangle@1.2 | The Other Side     | 20     |
| Molten        | Blown glass         | sine@1.7     | Paint with Heat    | 20     |
| Beacon Bay    | Night-sea poster    | sine@0.9     | Afterglow          | 20     |
| Tautline      | Bauhaus geometry    | triangle@0.7 | Whip Wave          | 20     |
| Shadow Stage  | Lantern-lit paper   | triangle@0.8 | Solid Shadows      | 20     |
| Kaleido Heart | Kaleidoscope glass  | triangle@2   | Many Selves        | 20     |
| Isobar Post   | Printed weather map | sine@1.2     | Make the Weather   | 20     |
| Carrier Wave  | Oscilloscope glow   | sine@0.6     | Live Forecast      | 20     |

## What was checked

- **Completable:** all 200 levels are finished in the tests through the normal controls. Foldway, Isobar Post and Shadow Stage replay stored solutions. The other seven are played by simple bots, because their levels vary with the random seed. For Kaleido Heart a bot may use up to five seeds, and for Tautline up to twelve, so those two show that each level is winnable and not that every seed is.
- **Losable:** doing nothing loses or stalls, as fits each game. The three puzzles have no loss, only unlimited retries.
- **Browser:** the desktop app's built-in browser, with synthetic keyboard, pointer and touch-button events. Every game opened. Seven games were measured at 144 frames per second at 1280 x 860. All ten ran in Chinese at 390 x 844 with 44-pixel touch buttons and no sideways scrolling. No console errors appeared.
- **Played to a result in the browser:** level 1 of Foldway, Isobar Post and Shadow Stage was won, and Carrier Wave was lost and restarted.

## Not checked

- No person has played the balance, no real phone was used and nobody listened to the sound.
- The games had no separate independent review of the kind earlier batches received.
