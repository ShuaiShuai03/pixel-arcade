export const SIDES = ['L', 'R', 'T', 'B'];
export const STEPS = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };

export function openSheet(level) {
  const { front } = level,
    width = front[0].length,
    height = front.length,
    layers = new Map();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) layers.set(y * width + x, [{ x, y, up: true }]);
  return { level, width, height, box: { x0: 0, y0: 0, x1: width, y1: height }, layers, folds: [] };
}
export function flapOf(sheet, side, size) {
  const { x0, y0, x1, y1 } = sheet.box;
  if (side === 'L')
    return {
      from: { x0, y0, x1: x0 + size, y1 },
      onto: { x0: x0 + size, y0, x1: x0 + 2 * size, y1 },
    };
  if (side === 'R')
    return {
      from: { x0: x1 - size, y0, x1, y1 },
      onto: { x0: x1 - 2 * size, y0, x1: x1 - size, y1 },
    };
  if (side === 'T')
    return {
      from: { x0, y0, x1, y1: y0 + size },
      onto: { x0, y0: y0 + size, x1, y1: y0 + 2 * size },
    };
  return {
    from: { x0, y0: y1 - size, x1, y1 },
    onto: { x0, y0: y1 - 2 * size, x1, y1: y1 - size },
  };
}
export const within = (r, p) => p.x >= r.x0 && p.x < r.x1 && p.y >= r.y0 && p.y < r.y1;
export function mirrored(sheet, side, size, p) {
  const { x0, y0, x1, y1 } = sheet.box;
  if (side === 'L') return { x: 2 * (x0 + size) - 1 - p.x, y: p.y };
  if (side === 'R') return { x: 2 * (x1 - size) - 1 - p.x, y: p.y };
  if (side === 'T') return { x: p.x, y: 2 * (y0 + size) - 1 - p.y };
  return { x: p.x, y: 2 * (y1 - size) - 1 - p.y };
}
export function topAt(sheet, x, y) {
  if (!within(sheet.box, { x, y })) return null;
  return sheet.layers.get(y * sheet.width + x)?.at(-1) ?? null;
}
export function markAt(sheet, x, y) {
  const top = topAt(sheet, x, y);
  if (!top) return null;
  return (top.up ? sheet.level.front : sheet.level.back)[top.y][top.x];
}
export function foldProblem(sheet, side, size, bug) {
  const { x0, y0, x1, y1 } = sheet.box,
    span = side === 'L' || side === 'R' ? x1 - x0 : y1 - y0;
  if (size < 1 || size * 2 > span) return 'size';
  if (sheet.folds.length >= sheet.level.folds) return 'limit';
  const { from, onto } = flapOf(sheet, side, size);
  if (within(from, bug) || within(onto, bug)) return 'bug';
  for (let y = from.y0; y < from.y1; y++)
    for (let x = from.x0; x < from.x1; x++) if (markAt(sheet, x, y) === '^') return 'pin';
  return null;
}
export function fold(sheet, side, size) {
  const { from, onto } = flapOf(sheet, side, size),
    layers = new Map(sheet.layers);
  for (let y = from.y0; y < from.y1; y++)
    for (let x = from.x0; x < from.x1; x++) {
      const to = mirrored(sheet, side, size, { x, y }),
        source = y * sheet.width + x,
        target = to.y * sheet.width + to.x,
        moved = sheet.layers
          .get(source)
          .map((c) => ({ ...c, up: !c.up }))
          .reverse();
      layers.set(target, [...sheet.layers.get(target), ...moved]);
      layers.delete(source);
    }
  const box = { ...sheet.box };
  if (side === 'L') box.x0 = from.x1;
  if (side === 'R') box.x1 = from.x0;
  if (side === 'T') box.y0 = from.y1;
  if (side === 'B') box.y1 = from.y0;
  return { ...sheet, box, layers, folds: [...sheet.folds, { side, size, onto, before: sheet }] };
}
export const canUnfold = (sheet, bug) =>
  sheet.folds.length > 0 && !within(sheet.folds.at(-1).onto, bug);
export const unfold = (sheet) => sheet.folds.at(-1).before;
export function canStep(sheet, bug, key) {
  const [dx, dy] = STEPS[key],
    mark = markAt(sheet, bug.x + dx, bug.y + dy);
  return mark !== null && mark !== '#';
}
export function findBug(level) {
  for (let y = 0; y < level.front.length; y++) {
    const x = level.front[y].indexOf('@');
    if (x >= 0) return { x, y };
  }
  return null;
}
export const starCount = (level) => [...level.front, ...level.back].join('').split('*').length - 1;
export const cellKey = (cell) => `${cell.up ? 'f' : 'b'}${cell.x},${cell.y}`;
export function route(sheet, bug, goal) {
  const seen = new Map([[`${bug.x},${bug.y}`, '']]),
    queue = [bug];
  while (queue.length) {
    const p = queue.shift(),
      path = seen.get(`${p.x},${p.y}`);
    if (p.x === goal.x && p.y === goal.y) return path;
    for (const key of Object.keys(STEPS)) {
      if (!canStep(sheet, p, key)) continue;
      const q = { x: p.x + STEPS[key][0], y: p.y + STEPS[key][1] },
        id = `${q.x},${q.y}`;
      if (seen.has(id)) continue;
      seen.set(id, path + key);
      queue.push(q);
    }
  }
  return null;
}
