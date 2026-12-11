import { playGarden, blindKeys, won } from './gm-copy.mjs';
const levels = process.argv[2].split(',').map(Number), mode = process.argv[3] || 'bot';
for (const level of levels) {
  if (mode === 'bot') {
    const out = [];
    for (const [hz, delay] of [[30, 0.35], [60, 0.25], [120, 0.35]])
      for (const seed of [1, 2]) {
        const r = playGarden(level, { hz, delay, seed });
        out.push(`${r.cleared ? 'W' : 'L'}${r.s.moves}:${r.s.objective.goals.map((g) => g.progress + '/' + g.target).join(',')}`);
      }
    console.log(level, out.join(' '));
  } else {
    const res = {};
    for (const policy of ['random', 'first'])
      res[policy] = [1, 2, 3, 4, 5, 6, 7, 8].filter((seed) => playGarden(level, { policy, seed }).cleared).length;
    const bl = {};
    for (const kind of ['mash', 'random', 'slow', 'mid', 'fast']) bl[kind] = [1, 2].filter((seed) => won(blindKeys(level, kind, seed))).length;
    console.log(level, JSON.stringify(res), JSON.stringify(bl));
  }
}
