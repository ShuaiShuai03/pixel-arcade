import fs from 'node:fs';
const src = fs.readFileSync(new URL('../orbit-invaders-quality.test.js', import.meta.url), 'utf8')
  .replace("import test from 'node:test';", 'const test = () => {};')
  .replaceAll("from './harness.js'", "from '../harness.js'")
  .replaceAll("from '../src/", "from '../../src/") + '\nexport { playPilot, playBlind, BLIND, cleared };\n';
fs.writeFileSync(new URL('./oi-copy.mjs', import.meta.url), src);
const m = await import('./oi-copy.mjs');
const levels = process.argv.slice(2).map(Number);
for (const level of levels) {
  const out = [];
  for (const [name, make] of Object.entries(m.BLIND)) {
    let wins = 0;
    for (const seed of [1, 2, 3, 4]) if (m.playBlind(level, make(seed), seed)) wins++;
    out.push(`${name}:${wins}`);
  }
  for (const period of [1.2, 2, 2.8, 3.6]) {
    let wins = 0;
    const policy = (f, hz) => ({ held: ['Space', Math.floor(f / hz / period) % 2 ? 'ArrowLeft' : 'ArrowRight'], pressed: [] });
    for (let seed = 301; seed <= 308; seed++) if (m.playBlind(level, policy, seed)) wins++;
    out.push(`p${period}:${wins}`);
  }
  const p = m.playPilot(level, { seed: 1, hz: 60, delay: 0.35 });
  out.push(`pilot ${p.state.phase} wave ${p.state.wave} t ${p.state.time.toFixed(0)} margin ${p.lineMargin.toFixed(0)}`);
  console.log(level, out.join(' '));
}
