// Chambers 26-35: mag-rails. A rail is a glowing floor strip that slides slow loose metal along its
// arrow (people and foes are not metal, so it never moves them). Pure data plus small helpers, so
// the module imports under Node with no canvas.

// Rails move slow metal at this speed. It is below the speed that could hurt a machine or
// make a clink, so a rail only ever delivers metal; it never throws it.
export const RAIL_V = 40;
export const RAIL_A = 140; // px/s^2 toward RAIL_V along the arrow
export const RAIL_HALF = 10; // a rail is 20 px wide
export const RAIL_DIRS = Object.freeze({
  '>': Object.freeze([1, 0]),
  '<': Object.freeze([-1, 0]),
  v: Object.freeze([0, 1]),
  '^': Object.freeze([0, -1]),
});
const MIRROR = { '>': '<', '<': '>', v: 'v', '^': '^' };

/** A rail from (x, y) running `len` px along `dir`'s axis (rightward or downward from x, y). */
export const rail = (x, y, len, dir) =>
  dir === '<' || dir === '>'
    ? { x0: x, y0: y - RAIL_HALF, x1: x + len, y1: y + RAIL_HALF, dir }
    : { x0: x - RAIL_HALF, y0: y, x1: x + RAIL_HALF, y1: y + len, dir };

/** The rail as placed in a (possibly mirrored) room. */
export const placeRail = (r, flip) =>
  flip
    ? { x0: 480 - r.x1, y0: r.y0, x1: 480 - r.x0, y1: r.y1, dir: MIRROR[r.dir] }
    : { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, dir: r.dir };

/** Where metal enters (`at` = 0) or leaves (`at` = 1) a rail, `inset` px in from that end. */
export function railPoint(r, at, inset = 0) {
  const [ax, ay] = RAIL_DIRS[r.dir];
  const forward = ax + ay > 0;
  const lo = (forward ? at === 0 : at === 1) ? 1 : -1; // +1 at the low-coordinate end
  if (ax !== 0) {
    const x = lo > 0 ? r.x0 + inset : r.x1 - inset;
    return { x, y: (r.y0 + r.y1) / 2 };
  }
  const y = lo > 0 ? r.y0 + inset : r.y1 - inset;
  return { x: (r.x0 + r.x1) / 2, y };
}

/** The rail under a point, or null. */
export const railAt = (rails, x, y) =>
  rails.find((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) ?? null;

const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
const plate = (x, y) => ({ kind: 'plate', x, y });
const slab = (x, y) => ({ kind: 'slab', x, y });
const brute = (x, y, after = 0) => ({ type: 'brute', x, y, after });
const charger = (x, y, after = 0) => ({ type: 'charger', x, y, after });
const pillar = (x, y, w = 24, h = 24) => box(x, y, x + w, y + h);

export const RAIL_CHAMBERS = [
  {
    name: { en: 'Mag-Rail', zh: '磁轨' },
    tip: ['Rails loop loose metal: grab it as it passes', '发光磁轨循环运送金属：趁它经过时吸住'],
    start: { x: 436, y: 262 },
    pillars: [],
    rails: [rail(90, 70, 200, '>')],
    machines: [[56, 162]],
    metals: [plate(110, 70), plate(150, 70), plate(190, 70)],
    foes: [brute(330, 230), brute(330, 200, 1)],
  },
  {
    name: { en: 'Rail Depot', zh: '磁轨料仓' },
    tip: ['Rails stop at a wall: metal waits there for you', '磁轨尽头有墙：金属会在那里等你'],
    flip: true,
    start: { x: 436, y: 62 },
    pillars: [box(90, 50, 130, 60)],
    rails: [rail(110, 60, 200, '^')],
    machines: [[56, 162]],
    metals: [plate(110, 250), plate(110, 215), plate(110, 180)],
    foes: [brute(330, 100), brute(330, 220, 1), brute(330, 162, 1)],
  },
  {
    name: { en: 'Metal Express', zh: '金属快线' },
    tempo: 0.8,
    tip: ['Rails rush metal toward the foes: catch it', '磁轨把金属送向敌人：半路接住它'],
    start: { x: 436, y: 262 },
    pillars: [],
    rails: [rail(90, 162, 260, '>')],
    machines: [
      [56, 100],
      [56, 224],
    ],
    metals: [plate(100, 162), plate(130, 162), plate(160, 162)],
    foes: [brute(340, 80), charger(340, 250), brute(340, 100, 1)],
  },
  {
    name: { en: 'Crossing Rails', zh: '交错磁轨' },
    tempo: 0.8,
    tip: ['Two rails run opposite ways: read the arrows', '两条磁轨方向相反：看清箭头'],
    start: { x: 436, y: 162 },
    pillars: [pillar(230, 150)],
    rails: [rail(90, 80, 240, '>'), rail(90, 244, 240, '<')],
    machines: [[56, 162]],
    metals: [plate(110, 80), plate(150, 80), plate(130, 244), plate(100, 244)],
    foes: [brute(340, 120), brute(340, 200), charger(340, 162, 1), brute(340, 120, 2)],
  },
  {
    name: { en: 'Slab Conveyor', zh: '铁块传送带' },
    tempo: 0.75,
    tip: ['Slabs ride rails too: heavy, slow and hard hitting', '铁块也走磁轨：又重又慢，威力大'],
    start: { x: 436, y: 262 },
    pillars: [],
    rails: [rail(90, 162, 220, '>')],
    machines: [
      [56, 96],
      [56, 228],
    ],
    metals: [slab(110, 162), slab(145, 162), plate(90, 130)],
    foes: [brute(340, 70), brute(340, 250), brute(340, 70, 1), charger(340, 250, 2)],
  },
  {
    name: { en: 'Rails and Lanes', zh: '磁轨与通道' },
    tempo: 0.75,
    tip: ['Chargers cross the rails: dodge red, then reload', '冲锋者横穿磁轨：先躲红色，再补金属'],
    start: { x: 436, y: 62 },
    pillars: [],
    rails: [rail(110, 60, 200, '^'), rail(145, 60, 200, 'v')],
    machines: [[56, 162]],
    metals: [plate(110, 240), plate(110, 200), plate(145, 100), plate(145, 140)],
    foes: [charger(390, 100), brute(390, 220, 1), charger(390, 162, 1), charger(390, 100, 2)],
  },
  {
    name: { en: 'Rail Yard', zh: '磁轨货场' },
    tempo: 0.55,
    plating: 2,
    tip: ['Mastery: three rails carry metal to the foes', '精通之路：三条磁轨把金属送向敌人'],
    start: { x: 436, y: 162 },
    pillars: [],
    rails: [rail(90, 70, 240, '>'), rail(90, 162, 240, '>'), rail(90, 254, 240, '>')],
    machines: [
      [56, 100],
      [56, 224],
    ],
    metals: [plate(110, 70), plate(150, 70), plate(100, 162), plate(110, 254), plate(150, 254)],
    foes: [
      brute(340, 100),
      brute(340, 224),
      charger(340, 162, 1),
      brute(340, 100, 2),
      charger(340, 224, 3),
    ],
  },
  {
    name: { en: 'Twin Conveyors', zh: '双子传送带' },
    tempo: 0.6,
    plating: 1,
    flip: true,
    tip: ['Mastery: one rail runs out, one runs home', '精通之路：一条往外送，一条往回运'],
    start: { x: 436, y: 262 },
    pillars: [pillar(230, 110), pillar(230, 190)],
    rails: [rail(90, 70, 240, '>'), rail(90, 254, 240, '<')],
    machines: [
      [56, 100],
      [56, 224],
    ],
    metals: [plate(110, 70), plate(150, 70), plate(140, 254), plate(105, 254), plate(100, 162)],
    foes: [
      brute(340, 162),
      charger(340, 80),
      brute(340, 240, 1),
      charger(340, 162, 2),
      brute(340, 80, 3),
    ],
  },
  {
    name: { en: 'Heavy Rail', zh: '重载磁轨' },
    tempo: 0.55,
    plating: 1,
    tip: [
      'Mastery: slabs roll in slowly, so throw them well',
      '精通之路：铁块慢慢送来，每块都要用好',
    ],
    start: { x: 436, y: 62 },
    pillars: [pillar(250, 100, 24, 30), pillar(250, 194, 24, 30)],
    rails: [rail(120, 60, 200, 'v'), rail(90, 254, 220, '>')],
    machines: [
      [56, 96],
      [56, 228],
    ],
    metals: [slab(120, 80), slab(120, 120), plate(120, 160), slab(110, 254), plate(150, 254)],
    foes: [
      brute(350, 70),
      charger(350, 250),
      brute(350, 162, 1),
      brute(350, 70, 2),
      charger(350, 250, 3),
    ],
  },
  {
    name: { en: 'Rail Foundry', zh: '磁轨铸造厂' },
    tempo: 0.55,
    plating: 1,
    tip: ['Final rails: everything you know, on the move', '终极磁轨：学过的一切，全都在动'],
    start: { x: 436, y: 262 },
    pillars: [pillar(250, 100, 24, 40), pillar(250, 190, 24, 40)],
    rails: [rail(90, 70, 240, '>'), rail(110, 100, 130, 'v'), rail(90, 254, 200, '<')],
    machines: [
      [56, 100],
      [56, 224],
      [150, 162],
    ],
    metals: [
      plate(110, 70),
      plate(150, 70),
      slab(190, 70),
      slab(110, 120),
      plate(140, 254),
      plate(95, 162),
    ],
    foes: [
      brute(360, 62),
      charger(360, 130, 1),
      brute(360, 62, 2),
      brute(360, 200, 3),
      charger(360, 62, 4),
      charger(360, 162, 5),
      brute(360, 162, 6),
    ],
  },
];
