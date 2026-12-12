import { playRoute } from './lc.mjs';
for (const hz of [30,60,120]) for (const seed of [1,2,3,5,8,13,21]) { const r = playRoute(seed, hz, 240, true); const s=r.state; console.log(hz, seed, s.phase, s.time.toFixed(1), s.lives, 'embers', s.embers.filter(e=>!e.taken).map(e=>e.step).join(','), s.medal?.id, r.lowestLight.toFixed(0), r.lowestStamina.toFixed(0), s.at); }
