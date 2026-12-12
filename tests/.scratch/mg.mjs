import { createLevelState, stepMemory } from '../../src/games/memory-grove-rules.js';
import { LEVELS } from '../../src/games/memory-grove-levels.js';
import { input, seeded } from '../harness.js';
const s = createLevelState(25, seeded(8)), hz = 60;
const click = (c) => input([], [], { x: c.x + c.w / 2, y: c.y + c.h / 2, clicked: true });
const step = (p) => stepMemory(s, 1 / hz, p, () => {});
for (let k = 0; k < 6; k++) {
  for (let i = 0; i < hz * 6 && s.mode !== 'ready'; i++) step(input());
  const open = s.matched.flatMap((m, i) => (m ? [] : [i]));
  step(click(LEVELS[24].layout.cards[open[k % open.length]]));
  console.log(k, s.mode, s.flipped, s.windTurns, s.gusts, s.turns);
}
