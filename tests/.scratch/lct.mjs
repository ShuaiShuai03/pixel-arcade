import { playRoute } from './lc.mjs';
for (const seed of [1,2,3,5,8,13,21]) { const r = playRoute(seed, 60); const s=r.state; console.log(seed, s.phase, s.time.toFixed(1), s.score, s.lives, 'embers', s.embersTaken, s.embers.filter(e=>e.taken).map(e=>e.step).join(','), 'best', s.bestChain, s.medal?.id, r.lowestLight.toFixed(0)); }
