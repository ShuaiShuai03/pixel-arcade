import { searchLevel, parseLevel } from '../../src/games/crate-keeper-solver.js';
import { readFileSync } from 'node:fs';
const maps = readFileSync(process.argv[2], 'utf8').split(/\n\s*\n/).map((b) => b.split('\n').filter(Boolean));
maps.forEach((rows, i) => {
  const s = parseLevel(rows), t = Date.now(), r = searchLevel(rows, 400000);
  const widthOk = rows.every((x) => x.length === rows[0].length);
  console.log(i + 1, r.status, 'pushes', r.pushes, 'nodes', r.nodes, Date.now() - t + 'ms', 'crates', s.crates.length, 'goals', s.goals.length, 'pits', s.pits.length, widthOk ? '' : 'WIDTH!');
});
