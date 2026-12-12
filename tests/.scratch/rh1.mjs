const m = await import('./rh-copy.mjs');
const [n, hz, delay] = process.argv.slice(2).map(Number);
const t0 = Date.now();
const r = m.playLevel(n, hz, delay);
console.log(n, hz, delay, m.cleared(r.state, n) ? 'cleared' : 'NOT', 'lost', r.lost, 'game s', r.seconds.toFixed(1), 'wall s', ((Date.now() - t0) / 1000).toFixed(0), r.state.lastCause, 'rescued', r.state.rescued);
