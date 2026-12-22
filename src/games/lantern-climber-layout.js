export const SECTIONS = [
  {
    en: 'Moonlit Atrium',
    zh: '月光前庭',
    hint: {
      en: 'Run to an edge, then jump across. Rest at the braziers.',
      zh: '靠近边缘起跳，跨向下一石台；可在火盆处休息。',
    },
    sky: '#0a1018',
    stone: '#7a7268',
  },
  {
    en: 'Cable Gallery',
    zh: '缆索长廊',
    hint: {
      en: 'Gaps widen and decks sway. Mind your Grip and lamp.',
      zh: '间隙变宽、石台摆动；留意体力与灯油。',
    },
    sky: '#0b0f1c',
    stone: '#7d7470',
  },
  {
    en: 'Broken Spire',
    zh: '断裂尖塔',
    hint: {
      en: 'Braziers are far apart. Pace your lamp and Grip.',
      zh: '火盆相隔很远；合理分配灯油与体力。',
    },
    sky: '#0e0c1c',
    stone: '#857078',
  },
];
export const HINTS = {
  rail: { en: 'Grip the rail, then climb', zh: '抓住扶轨，再向上攀爬' },
  rest: { en: 'Rest to full Grip before this rail', zh: '上轨前先休息，把体力补满' },
  deck: { en: 'Time your jump to the swaying deck', zh: '看准摆动石台的节奏再起跳' },
  lamp: { en: 'Lamp low: relight at a brazier (X)', zh: '灯油不足：到火盆旁按X补油' },
  ember: {
    en: 'Hop up to the ember above: lamp oil and chain time',
    zh: '跳起接住上方火种：补灯油、延长连攀',
  },
  hang: {
    en: 'Stop, press C: hang the lamp as a checkpoint for half its oil',
    zh: '停稳按C挂灯：此处成为重生点，留下一半灯油',
  },
};
// Drifting embers hang above the ledge over each of these steps (lower ledge id).
export const EMBER_STEPS = [1, 3, 5, 7, 10, 12, 14, 16];
export const EMBER_RADIUS = 7,
  EMBER_HEIGHT = 72,
  EMBER_LIGHT = 20,
  EMBER_SCORE = 50;
// Lighting new ledges within this many seconds of each other builds the ascent chain.
export const CHAIN_WINDOW = 5,
  CHAIN_MAX = 4;
export const MEDALS = [
  { id: 'gold', name: { en: 'Gold lantern', zh: '金灯' }, time: 39, bonus: 1000 },
  { id: 'silver', name: { en: 'Silver lantern', zh: '银灯' }, time: 48, bonus: 600 },
  { id: 'bronze', name: { en: 'Bronze lantern', zh: '铜灯' }, time: 65, bonus: 300 },
];
export const LIFE_BONUS = 250;
export const medalFor = (time) => MEDALS.find((m) => time <= m.time) ?? null;
export const BEACONS = [6, 12, 18];
export const SHRINES = [0, 3, 6, 9, 13, 18];
// Lower ledge of each step that is too high to jump and must be climbed on a rail.
export const RAIL_STEPS = [5, 9, 13, 17];
export const LIGHT_DRAIN = [1.3, 2, 2.5];
export const LEDGE_COUNT = 19;
const RAIL_X = 194,
  FLOOR_Y = 282,
  RAIL_REACH_BELOW = 28,
  RAIL_REACH_ABOVE = 62,
  JITTER = 4;
// Rise from ledge i to ledge i + 1.
const RISE = [48, 48, 48, 48, 50, 100, 50, 50, 52, 140, 52, 52, 54, 175, 54, 54, 54, 215];
const WIDTH = [
  120, 120, 116, 114, 112, 110, 110, 100, 94, 100, 96, 84, 100, 100, 86, 76, 70, 92, 96,
];
// Even ledges list their right edge, odd ledges their left edge.
const EDGE = [
  186, 216, 184, 218, 184, 220, 190, 226, 190, 220, 190, 232, 190, 220, 190, 226, 182, 220, 190,
];
// Swaying decks: amplitude in px, spring constant, and a group that shares a phase.
const SWAY = {
  4: { amp: 18, k: 1.1, group: 0 },
  7: { amp: 22, k: 1.2, group: 1 },
  8: { amp: 28, k: 1.2, group: 1 },
  11: { amp: 24, k: 1.8, group: 2 },
  15: { amp: 22, k: 2.3, group: 3 },
  16: { amp: 22, k: 2.3, group: 3 },
};
const fixedEdge = (id) => RAIL_STEPS.includes(id) || RAIL_STEPS.includes(id - 1);
export function createLayout(random = null) {
  const draw = () => (random ? random() : 0.5),
    signs = [];
  let y = FLOOR_Y;
  const ledges = Array.from({ length: LEDGE_COUNT }, (_, id) => {
    const wobble = Math.round((draw() - 0.5) * 2 * JITTER),
      grow = Math.round((draw() - 0.5) * 2 * JITTER),
      free = !fixedEdge(id) && id > 2,
      w = WIDTH[id] + (free ? grow : 0),
      edge = EDGE[id] + (free ? wobble : 0),
      x = id % 2 ? edge : edge - w,
      sway = SWAY[id],
      here = y;
    if (sway && signs[sway.group] === undefined) signs[sway.group] = draw() < 0.5 ? -1 : 1;
    const amp = sway ? sway.amp * (0.9 + 0.2 * draw()) : 0;
    y -= RISE[id] ?? 0;
    return {
      id,
      x,
      y: here,
      w,
      h: 8,
      home: x,
      vx: sway ? signs[sway.group] * amp * Math.sqrt(sway.k) : 0,
      ax: 0,
      moving: Boolean(sway),
      k: sway?.k ?? 0,
      shrine: SHRINES.includes(id),
      beacon: BEACONS.includes(id),
      lit: id === 0,
    };
  });
  const rails = RAIL_STEPS.map((low, id) => {
    const top = ledges[low + 1].y - RAIL_REACH_ABOVE;
    return { id, x: RAIL_X, y: top, h: ledges[low].y + RAIL_REACH_BELOW - top };
  });
  return { ledges, rails, embers: placeEmbers(ledges) };
}
// Embers float high over the middle of the ledge above each listed step: out of reach of the
// climbing arc, so catching one costs an extra straight hop from that ledge.
export function placeEmbers(ledges) {
  return EMBER_STEPS.map((low, id) => {
    const to = ledges[low + 1];
    return {
      id,
      step: low,
      x: Math.round(to.home + to.w / 2),
      y: to.y - EMBER_HEIGHT,
      taken: false,
    };
  });
}
export function stepHint(s, hangOffered = false) {
  const here = s.ledges[s.at],
    next = s.ledges[Math.min(s.at + 1, LEDGE_COUNT - 1)];
  if (s.light < 25) return HINTS.lamp;
  if (s.at === EMBER_STEPS[0] + 1 && s.embers?.[0] && !s.embers[0].taken) return HINTS.ember;
  if (RAIL_STEPS.includes(s.at) || s.player.grip !== null)
    return s.stamina < 85 && s.player.grip === null ? HINTS.rest : HINTS.rail;
  if (hangOffered && s.hangs === 0 && s.checkpoint === 0) return HINTS.hang;
  if (here.moving || next.moving) return HINTS.deck;
  return SECTIONS[s.level - 1].hint;
}
