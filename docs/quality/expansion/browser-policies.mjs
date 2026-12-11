// Per-game input policies for browser-check.mjs. Each step uses only real input (keys on
// desktop, touch buttons or canvas taps on a phone) and must eventually reach a win or loss.
let tick = 0;
export const POLICIES = {
  starbreaker: {
    seconds: 300,
    lastLevel: 30,
    lastLevelPattern: /Field 30\/30/,
    async step(io) {
      tick++;
      await io.press('Space');
      await io.hold(tick % 2 ? 'ArrowLeft' : 'ArrowRight', 350);
    },
  },
  'neon-snake': {
    seconds: 90,
    lastLevel: 30,
    lastLevelPattern: /Neon Nexus 30\/30/,
    async step(io) {
      tick++;
      // Turn a couple of times, then ride into the border for a clean loss.
      if (tick === 6) await io.press('ArrowUp');
      if (tick === 9) await io.press('ArrowRight');
      await io.wait(400);
    },
  },
  'pinball-pocket': {
    // A lucky flailer can earn up to three extra balls and play for several minutes.
    seconds: 1200,
    async step(io) {
      tick++;
      await io.press('Space');
      await io.hold(tick % 3 === 0 ? 'ArrowRight' : 'ArrowLeft', 160);
      await io.wait(250);
    },
  },
};
