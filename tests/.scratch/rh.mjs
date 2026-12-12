import fs from 'node:fs';
const src = fs.readFileSync(new URL('../river-hop-quality.test.js', import.meta.url), 'utf8')
  .replace("import test from 'node:test';", 'const test = () => {};')
  .replaceAll("from './harness.js'", "from '../harness.js'")
  .replaceAll("from '../src/", "from '../../src/") + '\nexport { playLevel, blindWins, BLIND_POLICIES, cleared };\n';
fs.writeFileSync(new URL('./rh-copy.mjs', import.meta.url), src);
const m = await import('./rh-copy.mjs');
const [mode, ...rest] = process.argv.slice(2);
const levels = rest.map(Number);
if (mode === 'bot')
  for (const n of levels)
    for (const [hz, delay] of [[60, 0], [30, 0.25], [30, 0.35], [60, 0.25], [60, 0.35], [120, 0.25], [120, 0.35]]) {
      const r = m.playLevel(n, hz, delay);
      const ok = m.cleared(r.state, n) && r.lost <= (delay ? 1 : 0) && r.seconds < 150;
      console.log(ok ? 'ok ' : 'BAD', n, hz, delay, 'lost', r.lost, 's', r.seconds.toFixed(1), r.state.phase, r.state.lastCause);
    }
if (mode === 'blind')
  for (const n of levels)
    for (const p of Object.keys(m.BLIND_POLICIES))
      for (const seed of [1, 2]) if (m.blindWins(p, n, seed)) console.log('BLIND WIN', p, n, seed);
console.log('done');
