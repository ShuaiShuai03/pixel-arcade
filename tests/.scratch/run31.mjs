import { fly } from './sky.mjs';
for (const [hz, delay] of [[30, 0.35], [30, 0.25], [60, 0.35]]) {
  const run = fly(31, { seed: 31, delay, hz });
  console.log(hz, delay, run.s.phase, run.s.level, run.hits, run.s.elapsed.toFixed(1), run.s.damageCause, run.s.enemies.filter(e=>e.boss).map(e=>e.hp+'/'+JSON.stringify(e.parts)));
}
