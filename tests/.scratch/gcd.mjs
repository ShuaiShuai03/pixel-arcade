import { open, makePilot } from './gc.mjs';
const n = Number(process.argv[2]); const { g } = open(n); const pilot = makePilot(60, 0);
for (let f = 0; f < 60*30; f++) { const s = g.getState(); if (s.level>n) { console.log('clear', f/60); break; }
 if (f % 15 === 0) console.log((f/60).toFixed(2), s.player.x.toFixed(0), s.player.y.toFixed(0), s.player.vx.toFixed(0), s.player.vy.toFixed(0), s.gravity, s.fieldStrength, s.parcel.status);
 g.update(1/60, pilot(s)); }
