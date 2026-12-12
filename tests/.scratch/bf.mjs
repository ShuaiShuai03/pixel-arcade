import fs from 'node:fs';
const src = fs.readFileSync(new URL('../blockfall-quality.test.js', import.meta.url), 'utf8')
  .replace("import test from 'node:test';", 'const test = () => {};')
  .replaceAll("from './harness.js'", "from '../harness.js'")
  .replaceAll("from '../src/", "from '../../src/") + '\nexport { runBot, BLIND };\n';
fs.writeFileSync(new URL('./bf-copy.mjs', import.meta.url), src);
const m = await import('./bf-copy.mjs');
const [mode, ...rest] = process.argv.slice(2);
for (const level of rest.map(Number)) {
  if (mode === 'bot')
    for (const [hz, delay] of [[30, 0.35], [60, 0.25], [60, 0.35], [120, 0.25], [120, 0.35], [30, 0.25]]) {
      const r = m.runBot({ level, seed: level, hz, delay });
      console.log(r.won && r.time < 90 ? 'ok ' : 'BAD', level, hz, delay, r.state.phase, r.state.reason, r.time.toFixed(0) + 's', 'risen', r.state.risen);
    }
}
console.log('done');
