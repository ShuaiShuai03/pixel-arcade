import { createGemState, stepGem } from '../../src/games/gem-match.js';
import { harness, input } from '../harness.js';
const h = harness({ seed: 2 });
const s = createGemState(h.env, 21);
const pods = (b) => b.flatMap((r, y) => r.flatMap((v, x) => (v === 6 ? [`${x},${y}`] : [])));
console.log(pods(s.board), s.board.map(r=>r.join('')).join('\n'));
