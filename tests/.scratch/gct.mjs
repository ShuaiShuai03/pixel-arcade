import { fly } from './gc.mjs';
const levels = process.argv[2] ? process.argv[2].split(',').map(Number) : [21,22,23,24,25,26,27,28,29,30];
const cfgs = process.argv[3] === 'all' ? [[30,0.25],[30,0.35],[60,0.25],[60,0.35],[120,0.25],[120,0.35]] : [[60,0]];
for (const n of levels) { const out=[]; for (const [hz,d] of cfgs) { const r = fly(n, hz, d, d ? { noise: 1 } : {}); out.push(`${hz}/${d}:${r.cleared?'ok':'FAIL'} ${r.seconds.toFixed(1)}s dmg${r.damage} sp${r.end.spares}`); } console.log(n, out.join(' | ')); }
