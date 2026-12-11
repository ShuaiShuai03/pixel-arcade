const m = await import('./rh-copy2.mjs');
const [n, hz, delay] = [29, 30, 0.35];
const { g } = m.open(n, { seed: 1 }), bot = m.reactionBot({ hz, delay });
let last = Date.now(), lives = 4;
for (let f = 0; f < 300 * hz; f++) {
  const s = g.getState();
  if (s.level > n || s.phase !== 'playing') { console.log('end', s.phase, s.level, f / hz); break; }
  const t = Date.now();
  g.update(1 / hz, bot(s));
  const dt = Date.now() - t;
  if (dt > 200 || s.lives !== lives || f % (hz * 10) === 0) console.log((f / hz).toFixed(1), 'ms', dt, 'row', s.frog.row, 'x', s.frog.x.toFixed(0), 'lives', s.lives, 'rescued', s.rescued, s.lastCause);
  lives = s.lives;
  if (Date.now() - last > 120000) { console.log('wall limit'); break; }
}
