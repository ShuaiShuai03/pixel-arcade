import { COLS, ROWS, TILE, solid, cellAt } from './dungeon-dash-world.js';
import { BLAST_RADIUS } from './dungeon-dash-kegs.js';

const BLOCK = 10;
const LEFT = 20,
  TOP = 30;
const SHADES = [
  [0.62, 'rgba(255,170,84,0.2)'],
  [0.42, 'rgba(255,160,76,0.09)'],
  [0.24, 'rgba(5,3,8,0.2)'],
  [0.001, 'rgba(5,3,8,0.42)'],
  [-1, 'rgba(5,3,8,0.62)'],
];
const TORCH_RADIUS = 50;
const TORCH_GAP = { x: 6, y: 4 };
const DUST_MOTES = 18;
const torchCache = new WeakMap();

const crowded = (spots, cx, cy) =>
  spots.some((t) => Math.abs(t.cx - cx) < TORCH_GAP.x && Math.abs(t.cy - cy) < TORCH_GAP.y);

export function torchSpots(tiles) {
  const cached = torchCache.get(tiles);
  if (cached) return cached;
  const spots = [];
  for (let cy = 0; cy < ROWS - 1; cy++)
    for (let cx = 2; cx < COLS - 1; cx++)
      if (tiles[cy]?.[cx] === 1 && tiles[cy + 1]?.[cx] === 0 && !crowded(spots, cx, cy))
        spots.push({ cx, cy, x: LEFT + cx * TILE + TILE / 2, y: TOP + cy * TILE + 16, glowX: 0 });
  for (let cy = 2; cy < ROWS - 2; cy++)
    for (let cx = 0; cx < COLS; cx++) {
      if (tiles[cy]?.[cx] !== 1 || crowded(spots, cx, cy)) continue;
      const side = tiles[cy][cx + 1] === 0 ? 1 : tiles[cy][cx - 1] === 0 ? -1 : 0;
      if (side)
        spots.push({
          cx,
          cy,
          x: LEFT + cx * TILE + TILE / 2 + side * 6,
          y: TOP + cy * TILE + 14,
          glowX: side * 8,
        });
    }
  torchCache.set(tiles, spots);
  return spots;
}
const flicker = (time, k) =>
  1 + 0.07 * Math.sin(time * 9 + k * 2.1) + 0.05 * Math.sin(time * 23.7 + k * 5.3);

export function lightsFor(s, exitReady) {
  const lights = torchSpots(s.tiles).map((spot, k) => ({
    x: spot.x + spot.glowX,
    y: spot.y + (spot.glowX ? -2 : 6),
    r: TORCH_RADIUS * flicker(s.time, k),
  }));
  lights.push({ x: s.player.x, y: s.player.y, r: s.hasKey ? 62 : 54 });
  if (!s.hasKey)
    lights.push({
      x: s.key.x,
      y: s.key.y,
      r: s.keyDown ? 32 + 3 * Math.sin(s.time * 5) : 26,
    });
  if (exitReady) lights.push({ x: s.exit.x, y: s.exit.y, r: 42 + 3 * Math.sin(s.time * 4) });
  for (const shrine of s.shrines)
    if (!shrine.used) lights.push({ x: shrine.x, y: shrine.y, r: 28 });
  for (const keg of s.kegs) if (keg.fuse !== null) lights.push({ x: keg.x, y: keg.y, r: 36 });
  for (const p of s.particles)
    if (p.kind === 'blast') lights.push({ x: p.x, y: p.y, r: BLAST_RADIUS * 1.7 });
  return lights;
}
export function lightAt(lights, x, y) {
  let best = 0;
  for (const l of lights) {
    const level = 1 - Math.hypot(l.x - x, l.y - y) / l.r;
    if (level > best) best = level;
  }
  return best;
}
const shadeOf = (level) => SHADES.find(([floor]) => level >= floor)[1];

export function drawDarkness(ctx, lights) {
  for (let by = 0; by < (ROWS * TILE) / BLOCK; by++) {
    let run = null,
      from = 0;
    for (let bx = 0; bx <= (COLS * TILE) / BLOCK; bx++) {
      const shade =
        bx < (COLS * TILE) / BLOCK
          ? shadeOf(lightAt(lights, LEFT + bx * BLOCK + BLOCK / 2, TOP + by * BLOCK + BLOCK / 2))
          : null;
      if (shade === run) continue;
      if (run) {
        ctx.fillStyle = run;
        ctx.fillRect(LEFT + from * BLOCK, TOP + by * BLOCK, (bx - from) * BLOCK, BLOCK);
      }
      run = shade;
      from = bx;
    }
  }
}
export function drawTorches(ctx, s) {
  torchSpots(s.tiles).forEach((spot, k) => {
    const lick = Math.floor(s.time * 8 + k * 3) % 3;
    ctx.fillStyle = '#2a1c12';
    ctx.fillRect(spot.x - 1, spot.y - 3, 3, 6);
    ctx.fillRect(spot.x - 3, spot.y - 4, 7, 2);
    ctx.fillStyle = '#e8792c';
    ctx.fillRect(spot.x - 3, spot.y - 11 - lick, 6, 7 + lick);
    ctx.fillStyle = '#ffd36a';
    ctx.fillRect(spot.x - 2 + (lick === 1 ? 1 : 0), spot.y - 9, 3, 5);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(spot.x - 1, spot.y - 7, 2, 2);
    for (let n = 0; n < 2; n++) {
      const rise = (s.time * 0.8 + k * 0.37 + n * 0.5) % 1;
      ctx.fillStyle = rise < 0.5 ? '#ffb04a' : '#b8502a';
      ctx.fillRect(
        Math.round(spot.x + Math.sin((rise + k + n) * 9) * 4),
        Math.round(spot.y - 12 - rise * 20),
        rise < 0.7 ? 2 : 1,
        rise < 0.7 ? 2 : 1,
      );
    }
  });
}
export function drawDust(ctx, s, lights) {
  for (let n = 0; n < DUST_MOTES; n++) {
    const x = 24 + ((n * 97.3 + s.time * (4 + (n % 5))) % 432),
      y = 36 + ((n * 61.7 + s.time * (2 + (n % 3)) + Math.sin(s.time * 0.7 + n) * 6 + 250) % 250),
      level = lightAt(lights, x, y);
    if (level < 0.3 || solid(s, ...cellAt(x, y))) continue;
    ctx.fillStyle = level > 0.6 ? '#e2c391' : '#8a7458';
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}
