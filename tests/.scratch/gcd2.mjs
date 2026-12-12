import { open, makePilot } from './gc.mjs';
const [n, hz, d] = process.argv.slice(2).map(Number); const { g } = open(n); const pilot = makePilot(hz, d, d ? { noise: 1 } : {});
let integ = 9;
for (let f = 0; f < hz*90; f++) { const s = g.getState(); if (s.level>n) { console.log('clear', f/hz); break; }
 if (s.parcel.integrity < integ && integ !== 9) console.log('DAMAGE', JSON.stringify(s.impacts.at(-1)), s.player.x.toFixed(0), s.player.y.toFixed(0));
 integ = s.parcel.integrity;
 if (f % (hz/2) === 0 && process.argv[5]) console.log((f/hz).toFixed(2), s.player.x.toFixed(0), s.player.y.toFixed(0), s.player.vx.toFixed(0), s.player.vy.toFixed(0), s.gravity, s.fieldStrength, s.parcel.status);
 g.update(1/hz, pilot(s)); }
