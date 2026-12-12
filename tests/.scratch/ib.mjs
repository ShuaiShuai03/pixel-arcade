import fs from 'node:fs';
const src = fs.readFileSync(new URL('../iron-bastion-quality.test.js', import.meta.url), 'utf8')
  .replace('if (isMainThread) defineTests();', '')
  .replaceAll("from './harness.js'", "from '../harness.js'")
  .replaceAll("from '../src/", "from '../../src/") + '\nexport { runBot, runBlind };\n';
fs.writeFileSync(new URL('./ib-copy.mjs', import.meta.url), src);
const m = await import('./ib-copy.mjs');
for (const field of process.argv.slice(2).map(Number))
  for (const mode of ['kb', 'ptr'])
    for (const hz of [30, 60, 120])
      for (const seed of [1, 2]) {
        const r = m.runBot({ field, hz, mode, seed });
        if (!r.cleared || r.violations) console.log(field, mode, hz, seed, r.phase, r.time, 'violations', r.violations, JSON.stringify(r).slice(0, 300));
      }
console.log('done');
