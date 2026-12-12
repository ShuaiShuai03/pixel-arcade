import { COURIER_ROOMS } from '../../src/games/gravity-courier-rooms.js';
COURIER_ROOMS.forEach((r, i) => {
  for (const z of r.zones.filter((q) => q.g === 0)) {
    const inBand = r.walls.filter((w) => w.x < z.to && w.x + w.w > z.from);
    const ys = new Set([64, 264, ...inBand.flatMap((w) => [w.y - 12, w.y + w.h + 12])]);
    const hits = (x, y, w) => x + 10 > w.x && x - 10 < w.x + w.w && y + 12 > w.y && y - 12 < w.y + w.h;
    for (const y of ys) { if (y < 64 || y > 264) continue;
      for (let x = z.from; x <= z.to; x += 2) {
        if (inBand.some((w) => hits(x, y, w))) continue;
        const free = (dir) => { for (let xx = x; dir > 0 ? xx <= z.to + 10 : xx >= z.from - 10; xx += dir) if (inBand.some((w) => hits(xx, y, w))) return false; return true; };
        if (!free(1) && !free(-1)) { console.log('TRAP room', i + 1, 'x', x, 'y', y); break; }
      }
    }
  }
});
console.log('done');
