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
  'meteor-drift': {
    seconds: 400,
    lastLevel: 32,
    lastLevelPattern: /Sector 32\/32/,
    async step(io) {
      tick++;
      // Thrust about, turn and fire until the fleet or the ammunition runs out.
      await io.hold('ArrowUp', 500);
      await io.hold(tick % 2 ? 'ArrowLeft' : 'ArrowRight', 250);
      await io.hold('Space', 300);
    },
  },
  'paddle-duel': {
    seconds: 400,
    async step(io) {
      tick++;
      // Serve and wander: the CPU takes the match.
      await io.press('Space');
      await io.hold(tick % 2 ? 'KeyW' : 'KeyS', 300);
    },
  },
  'pixel-rally': {
    seconds: 200,
    async step(io) {
      tick++;
      await io.hold('ArrowUp', 700);
      await io.hold(tick % 2 ? 'ArrowLeft' : 'ArrowRight', 220);
    },
  },
  // Batch 3 games start from saved progress on their first new level, so each session plays
  // the new mechanic: the select opens there and the first Space (or J) starts it.
  'dungeon-dash': {
    seconds: 300,
    progress: 22,
    lastLevel: 30,
    lastLevelPattern: /Powder Vault 30\/30/,
    async step(io) {
      tick++;
      if (tick === 1) await io.press('Space');
      // Head up and right into the guards and kegs, swinging, until the hearts run out.
      await io.hold(tick % 2 ? 'ArrowRight' : 'ArrowUp', 450);
      await io.press('Space');
      await io.wait(250);
    },
  },
  'ember-knights': {
    seconds: 240,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /30\/30 Ember Sovereign/,
    selectKey: 'KeyJ',
    async step(io) {
      tick++;
      if (tick === 1) await io.press('KeyJ');
      await io.hold('KeyD', 300);
      await io.press(tick % 3 ? 'KeyJ' : 'KeyK');
      await io.wait(200);
    },
  },
  'bomb-garden': {
    seconds: 300,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Garden 32\/32/,
    async step(io) {
      tick++;
      if (tick === 1) await io.press('Space');
      await io.hold(['KeyD', 'KeyS', 'KeyA', 'KeyW'][tick % 4], 400);
      if (tick % 2) await io.press('Space');
      await io.wait(300);
    },
  },
  // Batch 4: each session starts on the first level with the new mechanic.
  'sky-raiders': {
    seconds: 300,
    progress: 25,
    lastLevel: 34,
    lastLevelPattern: /Sector 34\/34/,
    async step(io) {
      tick++;
      if (tick === 1) await io.press('Space');
      // Fire while drifting side to side, so mines get shot and rammed until the shields go.
      await io.hold('Space', 500);
      await io.hold(tick % 2 ? 'ArrowLeft' : 'ArrowRight', 300);
      if (tick % 5 === 0) await io.press('KeyK');
    },
  },
  'iron-bastion': {
    seconds: 300,
    progress: 25,
    lastLevel: 34,
    lastLevelPattern: /Mirror Bastion 34\/34/,
    async step(io) {
      tick++;
      if (tick === 1) await io.press('Space');
      await io.hold(tick % 2 ? 'ArrowLeft' : 'ArrowUp', 350);
      await io.press('Space');
      await io.wait(250);
    },
  },
  'orbit-invaders': {
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Wave 30\/30/,
    async step(io) {
      tick++;
      if (tick === 1) await io.press('Space');
      await io.hold('Space', 400);
      await io.hold(tick % 2 ? 'ArrowLeft' : 'ArrowRight', 300);
    },
  },
  'river-hop': {
    seconds: 240,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Crossing 30\/30/,
    async step(io) {
      tick++;
      // Space starts the chosen crossing (it does nothing in play); then hop straight up into
      // the river until the frogs run out.
      await io.press('Space');
      await io.press(tick % 7 === 0 ? 'ArrowLeft' : 'ArrowUp');
      await io.wait(300);
    },
  },
  'bubble-pop': {
    seconds: 400,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Cavern 30\/30/,
    async step(io) {
      tick++;
      // Fire mostly straight up so misses lower the pusher until the rack reaches the line.
      if (tick % 5 === 0) await io.hold(tick % 10 ? 'ArrowLeft' : 'ArrowRight', 200);
      await io.press('Space');
      await io.wait(450);
    },
  },
  blockfall: {
    seconds: 240,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /District 30\/30/,
    async step(io) {
      // Hard-drop every piece where it spawns: the stack and the rising floor reach the roof.
      await io.press('Space');
      await io.wait(250);
    },
  },
};
