import { open, makePilot, driftLine } from './gc.mjs';
const { g } = open(29); const hz=30; const pilot = makePilot(hz, 0.35, { noise: 1 });
for (let f = 0; f < hz*25; f++) { const s = g.getState(); const inp = pilot(s);
 if (f === hz*24) { const d = driftLine(s, s.player, s.destination); console.log(JSON.stringify(d), JSON.stringify(s.player)); console.log(inp.held('ArrowLeft'), inp.held('ArrowRight')); }
 g.update(1/hz, inp); }
