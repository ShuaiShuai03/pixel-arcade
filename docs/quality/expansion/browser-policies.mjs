// Per-game input policies for browser-check.mjs. Each step uses only real input (keys on
// desktop, touch buttons or canvas taps on a phone) and must eventually reach a win or loss.
import { LEVELS as CRATE_ROOMS } from '../../../src/games/crate-keeper-levels.js';
import { solveLevel } from '../../../src/games/crate-keeper-solver.js';

let tick = 0;
/** A fixed pseudo-random key stream, so blind policies replay identically. */
let seed = 7;
const pick = (keys) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return keys[(seed >>> 16) % keys.length];
};
const crateQueues = new Map();
// Keyed by the session object, which browser-check makes fresh for every game, so one game's
// start never counts for the next game played in the same run.
const gemStarted = new WeakSet();
const started = new WeakSet();
/** The first step of a session presses `key` once: it starts the level the select opened on. */
async function startOnce(io, session, key = 'Space') {
  if (started.has(session)) return false;
  started.add(session);
  await io.press(key);
  await io.wait(500);
  return true;
}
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
  'gem-match': {
    seconds: 900,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Seed Conservatory 30\/30/,
    async step(io, session) {
      // The saved progress opens the select on garden 21: the first step starts it. Then blind
      // swaps: move the cursor, select, swap toward a random neighbour until the moves run out.
      if (!gemStarted.has(session)) {
        gemStarted.add(session);
        await io.press('Space');
        return io.wait(500);
      }
      const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
      await io.press(pick(arrows));
      await io.press('Space');
      await io.press(pick(arrows));
      await io.press('Space');
      await io.wait(1100);
    },
  },
  minefield: {
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Cross Summit 30\/30/,
    async step(io) {
      // Blind reveals around the board: the safe opening, then guesses until a mine goes off.
      await io.press(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']));
      await io.press(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']));
      await io.press('Space');
      await io.wait(150);
    },
  },
  'crate-keeper': {
    seconds: 500,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Warehouse 30\/30/,
    selectKey: 'Enter',
    async step(io, session) {
      // Plays the proven push path of each pit room in turn, then Next, through room 30.
      const status = (await io.status()) ?? '',
        room = Number(/(?:Warehouse|仓库) (\d+)\/30/.exec(status)?.[1]);
      let q = crateQueues.get(session.name);
      // The saved progress opens the select on room 21: the first step starts it.
      if (!q) {
        crateQueues.set(session.name, { room: 0, keys: [] });
        await io.press('Enter');
        return io.wait(400);
      }
      if (/Complete|已完成/.test(status)) {
        crateQueues.set(session.name, { room: 0, keys: [] });
        await io.press('Enter');
        return io.wait(400);
      }
      if (q.room !== room) {
        q = { room, keys: solveLevel(CRATE_ROOMS[room - 1]) };
        crateQueues.set(session.name, q);
      }
      const key = q.keys.shift();
      if (key) await io.press(key);
      await io.wait(170);
    },
  },
  'memory-grove': {
    seconds: 400,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Clearing 30\/30 Eye of the Storm/,
    async step(io, session) {
      // Garden 21 opens from the saved progress. Then blind turns: wander and flip until the
      // gusts and misses cost every life (or a lucky run clears on).
      if (await startOnce(io, session)) return;
      await io.press(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']));
      await io.press('Space');
      await io.wait(350);
    },
  },
  'lantern-climber': {
    seconds: 420,
    async step(io) {
      // Blind runs and jumps: falls and an untended lamp use up all four lives.
      tick++;
      const side = pick(['ArrowLeft', 'ArrowRight']);
      if (tick % 3 === 0) await io.press('Space');
      await io.hold(side, 300 + (tick % 4) * 150);
      if (tick % 5 === 0) await io.press('KeyX');
    },
  },
  'gravity-courier': {
    // A courier only loses by spending all three spare packs at the source, which blind play
    // never does: the session plays chamber 21 blind for a fixed time and must stay error-free.
    seconds: 150,
    endless: true,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Chamber 30\/30/,
    async step(io, session) {
      if (await startOnce(io, session)) return io.press('KeyX');
      tick++;
      if (tick % 2 === 0) await io.press('Space');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowRight']), 400);
      if (tick % 4 === 0) await io.press('KeyX');
    },
  },
  'grapnel-gorge': {
    seconds: 240,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Crumbling Summit 30\/30/,
    async step(io, session) {
      // Route 21 (cracked anchors) opens from the saved progress. Then blind swings: hook, reel
      // and let go at random until falls use up every life.
      if (await startOnce(io, session)) return;
      tick++;
      await io.press('Space');
      await io.hold(
        pick(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']),
        300 + (tick % 3) * 200,
      );
      if (tick % 4 === 0) await io.press('KeyX');
    },
  },
  'wallrunner-relay': {
    seconds: 240,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Course 30\/30/,
    async step(io, session) {
      // Course 21 (springboards) opens from the saved progress; blind runs and jumps fall.
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 2 === 0) await io.press('Space');
      await io.hold(pick(['ArrowRight', 'ArrowRight', 'ArrowLeft', 'KeyX']), 350);
    },
  },
  'clockwork-bridge': {
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Machine 30\/30 Grand Weights/,
    async step(io, session) {
      // Machine 21 (weight plates) opens from the saved progress. Blind walking, cranking and
      // key presses fall into the shafts; Q (a free rewind) is never pressed.
      if (await startOnce(io, session)) return;
      tick++;
      await io.press(pick(['KeyZ', 'KeyX', 'Space']));
      await io.hold(pick(['ArrowRight', 'ArrowRight', 'ArrowLeft']), 400 + (tick % 3) * 200);
    },
  },
  'burrow-rescue': {
    seconds: 400,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Level 30\/30 · Miners 0\/4/,
    async step(io, session) {
      // Level 21 (the first charge) opens from the saved progress. Blind digging and lighting
      // charges walks into the blasts and the cave-ins until the lives run out.
      if (await startOnce(io, session)) return;
      tick++;
      await io.press('Space');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowUp']), 300);
    },
  },
  'raft-rush': {
    // River 21 teaches the ferry and forgives every bump a single held key can make, so blind
    // one-key play never breaks the raft there: the session plays it blind for a fixed time and
    // must stay error-free. (Holding Right with Up or Down together breaks it in about 14 s.)
    seconds: 120,
    endless: true,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Level 30\/30 · Flags 0\/6/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 2) await io.press('Space');
      await io.hold(pick(['ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyX']), 700);
    },
  },
  'glider-ridge': {
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Course 30\/30 · Gate 1\/5/,
    async step(io, session) {
      // Course 21 (the first rain cell) opens from the saved progress. Blind pitching and banking
      // spends the three attempts on hard landings and outlandings.
      if (await startOnce(io, session)) return;
      tick++;
      await io.hold(pick(['ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp']), 500);
    },
  },
  'shield-sentinel': {
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    // The finale is a guardian level, so its status leads with the guardian's HP.
    lastLevelPattern: /Guardian \d+\/\d+ · HP 5/,
    async step(io, session) {
      // Level 21 (the first ward crystal) opens from the saved progress. Blind turning and
      // bashing never breaks the crystal, and the shots wear the sentinel down.
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 3 === 0) await io.press('KeyX');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']), 400);
    },
  },
  'dash-duelist': {
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Level 30\/30 · HP 5 · Dash 2/,
    async step(io, session) {
      // Level 21 (the first pillar hall) opens from the saved progress. Blind swings and dashes
      // walk into the telegraphs until the duelist falls.
      if (await startOnce(io, session)) return;
      tick++;
      await io.press(pick(['Space', 'Space', 'KeyX']));
      await io.hold(pick(['ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft']), 350);
    },
  },
  'tether-twins': {
    // Room 21 (the first flaps) has no live strip, so blind play can never lose a cell there:
    // the session plays it blind for a fixed time and must stay error-free.
    seconds: 90,
    endless: true,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Room 30\/30 · Active: Red/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 4 === 0) await io.press('KeyX');
      await io.hold(pick(['ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'KeyF', 'KeyG']), 500);
    },
  },
  'vine-warden': {
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Level 30\/30 · Seeds \d+ · Health/,
    async step(io, session) {
      // Level 21 (the first lane lever) opens from the saved progress. Blind planting and
      // harvesting never shuts the bare lane, so the pests reach the bloom.
      if (await startOnce(io, session)) return;
      tick++;
      await io.press(pick(['Space', 'KeyX', 'Space']));
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), 300);
    },
  },
  'magnet-marauder': {
    seconds: 300,
    progress: 26,
    lastLevel: 35,
    lastLevelPattern: /Chamber 35\/35 · Weakest machine/,
    async step(io, session) {
      // Chamber 26 (the first mag-rail) opens from the saved progress. Blind attracting and
      // repelling lets the foes wear the marauder down.
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 3 === 0) await io.press('KeyX');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']), 400);
    },
  },
  'echo-hunter': {
    // Cavern 21 (the first echo crystals) has no crawlers, so blind play can never lose HP there:
    // the session pings and nets blind for a fixed time and must stay error-free.
    seconds: 90,
    endless: true,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Cavern 30\/30 · HP 6\/6/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 3 === 0) await io.press('Space');
      if (tick % 4 === 0) await io.press('KeyX');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), 450);
    },
  },
  'frost-forge': {
    // Workshop 23 (the first glass lens) opens from the saved progress. Blind fetching and dropping
    // never fixes the engine, which seizes on its clock.
    seconds: 300,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Workshop 32\/32 · Parts 0\/4 · HP 100/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 2 === 0) await io.press('Space');
      if (tick % 7 === 0) await io.press('KeyX');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), 400);
    },
  },
  'mimic-vault': {
    // Room 23 (the first veil) has no fail state: blind recording, replaying and pushing into the
    // veil runs to the time limit and must stay error-free.
    seconds: 90,
    endless: true,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Room 32\/32 The Veiled Vault/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 3 === 0) await io.press('Space');
      if (tick % 5 === 0) await io.press('KeyX');
      if (tick % 11 === 0) await io.press('KeyZ');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), 450);
    },
  },
  'orbit-gardener': {
    // Garden 25 (the first vine) opens from the saved progress. Blind orbiting and transfers rarely
    // plant the vine, so dusk fades the hull.
    seconds: 200,
    progress: 25,
    lastLevel: 34,
    lastLevelPattern: /Garden 34\/34 Garden of Vines/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 4 === 0) await io.press(pick(['ArrowUp', 'ArrowDown']));
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'Space']), 500);
    },
  },
  'comet-catcher': {
    // Contract 23 (the first shuttle bin) opens from the saved progress. Blind tilting and X
    // presses rarely meet the moving cart, so the contract fails.
    seconds: 200,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Contract 32\/32 Grand Railway/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 3 === 0) await io.press('KeyX');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), 400);
    },
  },
  'conveyor-chef': {
    // Shift 23 (the first sauce pump) opens from the saved progress. Blind walking, Space and X
    // leave tickets waiting, so the shift runs out.
    seconds: 200,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Shift 32\/32 · Satisfaction 0% \(need 60%\) · Served 0\/4/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 2 === 0) await io.press('Space');
      if (tick % 5 === 0) await io.press('KeyX');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), 400);
    },
  },
  'firefly-trail': {
    // Meadow 25 (the first blinker) opens from the saved progress. Blind loops rarely close round
    // the glowing firefly, so dawn ends the night.
    seconds: 150,
    progress: 25,
    lastLevel: 34,
    lastLevelPattern: /Meadow 34\/34 Firefly Festival · .* · Fireflies 0\/4/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 4 === 0) await io.press('Space');
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), 450);
    },
  },
  'rail-switch': {
    // Timetable 21 (the first spring point) opens from the saved progress. Blind flipping of
    // whichever junction is selected sends trains the wrong way, so strikes end the shift.
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Timetable 30\/30 {2}Delivered 0\/15 {2}Strikes 0\/3/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 2 === 0) await io.press(pick(['ArrowLeft', 'ArrowRight']));
      await io.press('Space');
      await io.wait(450);
    },
  },
  'tilt-lab': {
    // Lab 23 (the first warp tube) opens from the saved progress. Blind tilting rolls the marble
    // into the holes scattered off the route until its lives run out.
    seconds: 300,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Lab 32\/32 Warp Finale/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      await io.hold(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), 500);
    },
  },
  'snowball-siege': {
    // Floor 31 (the first hot coals) opens from the saved progress. Blind running, jumping and
    // throwing meets the walkers and the Ember Wraith until the lives run out.
    seconds: 400,
    progress: 31,
    lastLevel: 40,
    lastLevelPattern: /Floor 40\/40 · Lives 5/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 2 === 0) await io.press('KeyX');
      if (tick % 3 === 0) await io.press('ArrowUp');
      await io.hold(pick(['ArrowLeft', 'ArrowRight']), 400);
    },
  },
  stacksmith: {
    // Job 23 (the first glass crate) opens from the saved progress. Blind dropping without
    // letting the swing die down tips the loads off the stack until the tries run out.
    seconds: 300,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Job 32\/32 Glass Hall/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      await io.hold(pick(['ArrowLeft', 'ArrowRight']), 300 + (tick % 3) * 200);
      await io.press('Space');
      if (tick % 4 === 0) await io.press('KeyX');
      await io.wait(600);
    },
  },
  'traffic-conductor': {
    // Shift 21 (the first level crossing) opens from the saved progress. Signals left alone, or
    // flipped blindly, break the wait limits and strikes end the shift.
    seconds: 300,
    progress: 21,
    lastLevel: 30,
    lastLevelPattern: /Shift 30\/30 {2}Out 0\/\d+ {2}Strikes 0\/3/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      if (tick % 3 === 0) await io.press(pick(['ArrowLeft', 'ArrowRight']));
      if (tick % 4 === 0) await io.press('Space');
      if (tick % 9 === 0) await io.press('KeyX');
      await io.wait(500);
    },
  },
  'mirror-lab': {
    // Room 23 (the first colour filter) has no turn budget, so blind turning never loses: the
    // session turns mirrors blind for a fixed time and must stay error-free.
    seconds: 150,
    endless: true,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Room 32\/32 · Turns 0\/13 · Lit 0\/\d/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      await io.press(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']));
      await io.press('Space');
      if (tick % 7 === 0) await io.press('KeyZ');
      await io.wait(250);
    },
  },
  'circuit-weaver': {
    // Board 25 (the first gears) has no press budget, so blind turning never loses: the session
    // turns tiles blind for a fixed time and must stay error-free.
    seconds: 150,
    endless: true,
    progress: 25,
    lastLevel: 34,
    lastLevelPattern: /Gears, bridges, locks, three voltages and a budget/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      await io.press(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']));
      await io.press('Space');
      if (tick % 9 === 0) await io.press('KeyZ');
      await io.wait(250);
    },
  },
  'tide-lock': {
    // Lock 23 (the first cargo quay): blind valve and gate toggling for a fixed time. It may sink
    // the fleet (a loss) or simply run out the clock; either way the page must stay error-free.
    seconds: 150,
    endless: true,
    progress: 23,
    lastLevel: 32,
    lastLevelPattern: /Lock 32\/32 Grand Exchange/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      await io.press(pick(['ArrowLeft', 'ArrowRight', 'KeyX', 'Space', 'Space']));
      await io.wait(400);
    },
  },
  'phase-tiles': {
    // Board 27 (the first reverse tiles) allows two spare presses: blind pressing runs out of
    // presses and loses the board.
    seconds: 150,
    progress: 27,
    lastLevel: 36,
    lastLevelPattern: /Board 36\/36 · Presses 0\/19/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      await io.press(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']));
      await io.press('Space');
      await io.wait(250);
    },
  },
  weightworks: {
    // Machine 25 (the first balloon) allows one spare move: blind placing runs out of moves and
    // loses the machine.
    seconds: 150,
    progress: 25,
    lastLevel: 34,
    lastLevelPattern: /Machine 34\/34 · Moves 0\/11/,
    async step(io, session) {
      if (await startOnce(io, session)) return;
      tick++;
      await io.press(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyX']));
      await io.press('Space');
      await io.wait(250);
    },
  },
};
