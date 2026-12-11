import { blindWins, POLICIES } from './gc.mjs';
const levels = process.argv[2].split(',').map(Number);
for (const n of levels) { const out=[]; for (const policy of Object.keys(POLICIES)) { const seeds = policy === 'random' ? [1,2,3] : [1]; const w = seeds.filter(sd => blindWins(policy, n, sd)).length; if (w) out.push(`${policy}:${w}/${seeds.length}`); } console.log(n, out.join(' ')); }
