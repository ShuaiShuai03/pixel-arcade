import { searchLevel, parseLevel, moveState, DIRECTIONS } from '../../src/games/crate-keeper-solver.js';
const [W, H, K, P, WALLS, COUNT, SEED, MIN_PUSH, MAX_NODES] = process.argv.slice(2).map(Number);
let seed = SEED;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const out = [];
for (let tries = 0; tries < COUNT * 400 && out.length < COUNT; tries++) {
  const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? '#' : ' ')));
  const inner = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) inner.push([x, y]);
  for (let i = inner.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [inner[i], inner[j]] = [inner[j], inner[i]]; }
  let k = 0;
  const nw = Math.round(inner.length * WALLS);
  for (let i = 0; i < nw; i++) { const [x, y] = inner[k++]; g[y][x] = '#'; }
  for (let i = 0; i < K; i++) { const [x, y] = inner[k++]; g[y][x] = '.'; }
  for (let i = 0; i < P; i++) { const [x, y] = inner[k++]; g[y][x] = '^'; }
  for (let i = 0; i < K + P; i++) { const [x, y] = inner[k++]; g[y][x] = '$'; }
  { const [x, y] = inner[k++]; g[y][x] = '@'; }
  const rows = g.map((r) => r.join(''));
  const r = searchLevel(rows, MAX_NODES);
  if (r.status !== 'solved' || r.pushes < MIN_PUSH) continue;
  // Pits must matter: solid pits (walls) make it unsolvable.
  const solid = searchLevel(rows.map((row) => row.replaceAll('^', '#')), MAX_NODES);
  if (solid.status === 'solved') continue;
  // count pits filled in the optimal path
  let s = parseLevel(rows);
  for (const key of r.path) { const [, dx, dy] = DIRECTIONS.find((d) => d[0] === key); s = moveState(s, dx, dy); }
  if (s.filled.length !== P) continue;
  out.push({ rows, pushes: r.pushes, nodes: r.nodes, filled: s.filled.length });
}
out.sort((a, b) => a.nodes - b.nodes);
for (const o of out) console.log(`pushes ${o.pushes} nodes ${o.nodes} filled ${o.filled}\n${o.rows.join('\n')}\n`);
