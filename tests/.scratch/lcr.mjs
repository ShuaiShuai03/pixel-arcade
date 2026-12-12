import fs from 'node:fs';
let src = fs.readFileSync('tests/.scratch/lc.mjs','utf8').replace('s.stamina < 98 && s.resting','s.stamina < (globalThis.REST ?? 98) && (globalThis.RAILREST ? RAIL_STEPS.includes(last) : true) && s.resting');
fs.writeFileSync('tests/.scratch/lc2.mjs', src);
const { playRoute } = await import('./lc2.mjs');
for (const [rest, rr] of [[98,true],[90,true],[80,true],[70,true]]) { globalThis.REST=rest; globalThis.RAILREST=rr;
 for (const seed of [1,2,3,8]) { const r = playRoute(seed, 60); const s=r.state; console.log(rest, rr, seed, s.phase, s.time.toFixed(1), s.lives, s.medal?.id, r.lowestLight.toFixed(0), r.lowestStamina.toFixed(0)); } }
