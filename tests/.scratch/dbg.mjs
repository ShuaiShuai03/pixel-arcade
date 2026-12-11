import { createClimbState, stepClimb } from '../../src/games/lantern-climber.js';
import { input } from '../harness.js';
const s = createClimbState(), top = s.ledges[18];
for (const id of [6, 12]) s.ledges[id].lit = true;
s.time = 200; s.lives = 2;
Object.assign(s.player, { x: top.x + 20, y: top.y - 30, vy: 60, ground: null });
console.log(top, s.player);
stepClimb(s, 0.1, input());
console.log(s.phase, s.player, s.lives, s.lastCause);
