import { playGarden } from './gm-copy.mjs';
const levels = process.argv[2].split(',').map(Number);
for (const level of levels) {
  const out = [];
  for (let seed = 1; seed <= 12; seed++) {
    const r = playGarden(level, { hz: 60, delay: 0.25, seed });
    out.push(r.cleared ? r.s.moves : 'L' + r.s.objective.goals.map((g) => g.progress).join('/'));
  }
  console.log(level, out.join(' '));
}
