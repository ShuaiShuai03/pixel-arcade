// The thirty chambers: teaching 1-6, combination 7-14, mastery 15-20, then still air 21-30:
// bands with no field (g 0) where the courier drifts on its momentum. Pure data, frozen.
const TOP = 64,
  BOTTOM = 264,
  CEILING_EDGE = 52,
  FLOOR_EDGE = 276,
  WALL_WIDTH = 24;
const FIELD_LEFT = 24,
  FIELD_RIGHT = 456;

const deepFreeze = (value) => {
  if (value && typeof value === 'object') Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
};
/** A wall hanging from the ceiling: the flyer passes underneath. */
const hang = (x, h) => ({ x, y: CEILING_EDGE, w: WALL_WIDTH, h });
/** A post rising from the floor: the flyer passes over the top. */
const post = (x, h) => ({ x, y: FLOOR_EDGE - h, w: WALL_WIDTH, h });
/** Two blocks leaving a window whose body room runs from `from` to `to`. */
const windowWall = (x, from, to) => [
  { x, y: CEILING_EDGE, w: WALL_WIDTH, h: from - CEILING_EDGE },
  { x, y: to, w: WALL_WIDTH, h: FLOOR_EDGE - to },
];
const pad = (x, side) => ({ x, y: side > 0 ? BOTTOM : TOP, side });
const uniform = (g) => [{ from: FIELD_LEFT, to: FIELD_RIGHT, g }];
const bands = (...cuts) =>
  cuts.map(([to, g], i) => ({ from: i ? cuts[i - 1][0] : FIELD_LEFT, to, g }));
/** Field bands with a still-air band (no field) from `from` to `to`. */
const still = (from, to, g = 180) => bands([from, g], [to, 0], [FIELD_RIGHT, g]);
const room = (name, tip, rest) => ({
  name,
  tip,
  walls: [],
  zones: uniform(180),
  integrity: 3,
  safeSpeed: 115,
  mass: 0.65,
  ...rest,
});

export const COURIER_ROOMS = deepFreeze([
  room(
    ['Polarity Post', '极性邮站'],
    [
      'Reverse near halfway to brake; ease off before walls',
      '接近半程时反转动力场制动；靠近舱壁前先松开推进',
    ],
    { source: pad(64, 1), destination: pad(416, -1) },
  ),
  room(
    ['Floor Dock', '地面装卸台'],
    ['Counter-thrust with A/D to stop on the pad', '用A/D反向推进，在装卸台上停稳'],
    { source: pad(64, 1), destination: pad(400, 1) },
  ),
  room(
    ['Ceiling Pickup', '顶部取件'],
    ['Point the field at the pad you want to land on', '让动力场朝向要降落的装卸台'],
    { source: pad(64, -1), destination: pad(416, 1) },
  ),
  room(
    ['First Post', '第一根立柱'],
    ['Fly over the post, then brake onto the pad', '飞越立柱，再制动降落到装卸台'],
    { walls: [post(228, 100)], source: pad(64, 1), destination: pad(410, 1) },
  ),
  room(
    ['Hanging Wall', '悬挂隔板'],
    ['Pass under the hanging wall, then climb', '从悬挂隔板下方通过，再向上爬升'],
    { walls: [hang(232, 120)], source: pad(64, 1), destination: pad(410, -1) },
  ),
  room(
    ['Two Gates', '双重闸门'],
    ['Go under the first gate and over the second', '从第一道闸门下方、第二道上方通过'],
    {
      walls: [hang(156, 144), post(290, 120)],
      source: pad(64, 1),
      destination: pad(416, 1),
    },
  ),
  room(
    ['Field Step', '场强阶梯'],
    ['The field is weaker right of the dashed line', '虚线右侧动力场较弱，制动更慢'],
    { zones: bands([240, 180], [FIELD_RIGHT, 110]), source: pad(64, 1), destination: pad(416, -1) },
  ),
  room(
    ['Strong Side', '强场一侧'],
    ['The field is stronger right of the dashed line', '虚线右侧动力场更强，需提前反转'],
    { zones: bands([250, 130], [FIELD_RIGHT, 240]), source: pad(64, -1), destination: pad(416, 1) },
  ),
  room(
    ['Heavy Parcel', '沉重包裹'],
    ['A heavy parcel turns slowly: brake sideways early', '沉重包裹转向迟缓，提前横向制动'],
    {
      walls: [post(240, 90)],
      zones: uniform(160),
      mass: 1.2,
      source: pad(64, 1),
      destination: pad(410, -1),
    },
  ),
  room(
    ['Glass Parcel', '玻璃包裹'],
    ['Glass breaks above speed 90: land gently', '玻璃包裹速度超过90会破损：轻柔降落'],
    {
      zones: uniform(150),
      integrity: 2,
      safeSpeed: 90,
      source: pad(64, 1),
      destination: pad(416, -1),
    },
  ),
  room(
    ['Middle Window', '中部窗口'],
    ['Cross the wall through its middle window', '从隔板中部的窗口穿过'],
    {
      walls: windowWall(240, 128, 228),
      source: pad(64, 1),
      destination: pad(410, 1),
    },
  ),
  room(
    ['Zigzag', '之字形通道'],
    ['Go over, under, then over: reverse in each gap', '依次越过、穿下、再越过：每个间隙都要换向'],
    {
      walls: [post(120, 100), hang(220, 100), post(320, 100)],
      source: pad(64, 1),
      destination: pad(416, 1),
    },
  ),
  room(
    ['Thin Field', '稀薄力场'],
    ['The field is weak: slow to start, slow to stop', '动力场很弱：起步慢，停得也慢'],
    {
      walls: [post(250, 120)],
      zones: uniform(90),
      source: pad(64, 1),
      destination: pad(416, -1),
    },
  ),
  room(
    ['Glass Coil Relay', '玻璃邮件中继'],
    ['Three field strengths and fragile glass', '三种场强，包裹易碎'],
    {
      walls: [
        { x: 164, y: 180, w: 24, h: 96 },
        { x: 300, y: 52, w: 24, h: 108 },
      ],
      zones: bands([180, 150], [310, 90], [FIELD_RIGHT, 240]),
      integrity: 2,
      safeSpeed: 90,
      mass: 0.8,
      source: pad(64, 1),
      destination: pad(416, -1),
    },
  ),
  room(
    ['Glass Gates', '玻璃闸门'],
    ['Alternate low and high lanes through four gates', '依次穿过四道闸门，高低通道交替'],
    {
      walls: [hang(120, 130), post(190, 130), hang(260, 130), post(330, 130)],
      zones: uniform(170),
      integrity: 2,
      safeSpeed: 100,
      source: pad(64, 1),
      destination: pad(420, -1),
    },
  ),
  room(
    ['Strong Windows', '强场窗口'],
    ['Field 180 is strong: hold your height in three windows', '场强180很强：保持高度穿过三个窗口'],
    {
      walls: [
        ...windowWall(140, 86, 164),
        ...windowWall(250, 166, 244),
        ...windowWall(360, 96, 174),
      ],
      zones: uniform(180),
      safeSpeed: 100,
      source: pad(64, -1),
      destination: pad(420, 1),
    },
  ),
  room(
    ['One Hit Only', '只能撞一次'],
    ['One hit breaks it: brake before every wall', '一次撞击即破损：每道隔板前都要制动'],
    {
      walls: [hang(120, 120), post(190, 120), ...windowWall(270, 136, 214), hang(350, 120)],
      zones: uniform(170),
      integrity: 1,
      safeSpeed: 100,
      source: pad(64, 1),
      destination: pad(420, 1),
    },
  ),
  room(
    ['Heavy Coil', '重载线圈'],
    ['Heavy glass crosses strong and weak fields', '沉重的玻璃包裹穿越强弱不同的场区'],
    {
      walls: [post(130, 110), hang(220, 120), ...windowWall(345, 136, 214)],
      zones: bands([190, 160], [320, 100], [FIELD_RIGHT, 180]),
      integrity: 2,
      safeSpeed: 105,
      mass: 1,
      source: pad(64, -1),
      destination: pad(420, 1),
    },
  ),
  room(
    ['Window Steps', '窗口阶梯'],
    ['Four windows step up and down: change height', '四个窗口高低错落：每个间隙都要调整高度'],
    {
      walls: [
        ...windowWall(110, 76, 144),
        ...windowWall(190, 126, 194),
        ...windowWall(270, 176, 244),
        ...windowWall(350, 116, 184),
      ],
      zones: uniform(160),
      integrity: 2,
      safeSpeed: 100,
      source: pad(64, 1),
      destination: pad(420, -1),
    },
  ),
  room(
    ['Master Courier', '信使大师'],
    ['Everything at once: walls, windows, fields, glass', '综合挑战：隔板、窗口、场区与易碎玻璃'],
    {
      walls: [hang(110, 120), post(184, 120), ...windowWall(258, 132, 212), hang(332, 120)],
      zones: bands([160, 140], [300, 180], [FIELD_RIGHT, 110]),
      integrity: 2,
      safeSpeed: 100,
      mass: 0.8,
      source: pad(64, -1),
      destination: pad(430, -1),
    },
  ),
  room(
    ['Still Air', '静止气流'],
    [
      'The middle band is still air: no field, so you drift',
      '中间是静止气流：没有动力场，只能靠惯性漂移',
    ],
    { zones: still(180, 300), source: pad(64, 1), destination: pad(416, -1) },
  ),
  room(
    ['Drift Over', '漂越立柱'],
    ['Rise before the still air, then drift over the post', '进入静止气流前先升高，再漂过立柱'],
    {
      walls: [post(228, 110)],
      zones: still(176, 300),
      source: pad(64, 1),
      destination: pad(416, 1),
    },
  ),
  room(
    ['Quiet Window', '静气窗口'],
    ['Line up with the window before the still air', '进入静止气流前先对准窗口'],
    {
      walls: windowWall(240, 120, 196),
      zones: still(170, 310),
      source: pad(64, -1),
      destination: pad(416, 1),
    },
  ),
  room(
    ['Rising Drift', '上升漂流'],
    [
      'Enter low and climbing: still air keeps your slope',
      '低位带着上升速度进入：静止气流会保持斜率',
    ],
    {
      walls: [hang(124, 120), post(320, 120)],
      zones: still(120, 360),
      source: pad(64, 1),
      destination: pad(416, 1),
    },
  ),
  room(
    ['Still Glass', '静气玻璃'],
    ['Glass in still air: drift gently through the window', '玻璃包裹在静止气流中：轻柔漂过窗口'],
    {
      walls: windowWall(240, 110, 186),
      zones: still(196, 300, 150),
      integrity: 2,
      safeSpeed: 90,
      source: pad(64, 1),
      destination: pad(416, -1),
    },
  ),
  room(
    ['Heavy Drift', '沉重漂流'],
    [
      'Heavy parcel, still air: drift under the hanging wall',
      '沉重包裹进入静止气流：漂过悬挂隔板下方',
    ],
    {
      walls: [post(140, 100), hang(256, 120)],
      zones: still(200, 320, 160),
      mass: 1.2,
      source: pad(64, 1),
      destination: pad(416, 1),
    },
  ),
  room(
    ['Twin Still Air', '双重静气'],
    ['Two still bands: set your height before each one', '两段静止气流：进入前分别调整高度'],
    {
      walls: [post(176, 110), hang(296, 110)],
      zones: bands([150, 180], [230, 0], [270, 180], [350, 0], [FIELD_RIGHT, 180]),
      integrity: 2,
      safeSpeed: 100,
      source: pad(64, 1),
      destination: pad(416, 1),
    },
  ),
  room(
    ['Still Steps', '静气阶梯'],
    ['Two still bands, two windows: climb between them', '两段静止气流、两个窗口：在两段之间爬升'],
    {
      walls: [...windowWall(176, 150, 226), ...windowWall(300, 86, 162)],
      zones: bands([130, 170], [230, 0], [262, 170], [350, 0], [FIELD_RIGHT, 170]),
      integrity: 2,
      safeSpeed: 100,
      source: pad(64, 1),
      destination: pad(420, -1),
    },
  ),
  room(
    ['Still One Hit', '静气一击'],
    ['One hit, still air: drift under the hanging wall', '一击即碎：在静止气流中漂过悬挂隔板'],
    {
      walls: [post(110, 120), hang(210, 110), post(330, 110)],
      zones: still(170, 270, 170),
      integrity: 1,
      safeSpeed: 100,
      source: pad(64, 1),
      destination: pad(420, 1),
    },
  ),
  room(
    ['Still Air Master', '静气大师'],
    ['Walls, a still-air window, strong fields and glass', '隔板、静气窗口、强弱场区与易碎玻璃'],
    {
      walls: [hang(100, 120), ...windowWall(214, 100, 176), post(330, 110)],
      zones: bands([170, 140], [280, 0], [370, 220], [FIELD_RIGHT, 110]),
      integrity: 2,
      safeSpeed: 100,
      mass: 0.8,
      source: pad(64, -1),
      destination: pad(426, 1),
    },
  ),
]);
export const LEVEL_COUNT = COURIER_ROOMS.length;
export const clampLevel = (n) => {
  const level = Math.floor(Number(n));
  return Number.isFinite(level) ? Math.min(LEVEL_COUNT, Math.max(1, level)) : 1;
};
