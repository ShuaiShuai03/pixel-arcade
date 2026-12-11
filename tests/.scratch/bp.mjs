import fs from 'node:fs';
const src = fs.readFileSync(new URL('../bubble-pop-quality.test.js', import.meta.url), 'utf8')
  .replace("import test from 'node:test';", 'const test = () => {};')
  .replaceAll("from './harness.js'", "from '../harness.js'")
  .replaceAll("from '../src/", "from '../../src/") + '\nexport { playLevel, blindWins, BLIND, RUNS };\n';
fs.writeFileSync(new URL('./bp-copy.mjs', import.meta.url), src);
const m = await import('./bp-copy.mjs');
const [mode, ...rest] = process.argv.slice(2);
for (const level of rest.map(Number)) {
  if (mode === 'bot')
    for (const run of m.RUNS) {
      const r = m.playLevel(level, run);
      console.log(r.won ? 'ok ' : 'BAD', level, run.hz, run.delay, 'shots', r.state.shots, 'margin', r.margin.toFixed(1), r.state.phase, r.state.reason ?? '');
    }
  if (mode === 'blind') {
    let wins = 0;
    for (const [name, make] of Object.entries(m.BLIND))
      for (let seed = 1; seed <= 4; seed++) if (m.blindWins(level, make, seed)) { wins++; console.log('blind win', level, name, seed); }
    console.log('level', level, 'blind wins', wins);
  }
}
console.log('done');
