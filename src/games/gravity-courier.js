import { clampLevel, COURIER_ROOMS, LEVEL_COUNT } from './gravity-courier-rooms.js';
import { MENU_COLUMNS, menuTarget } from './gravity-courier-menu.js';
import {
  courierBump,
  courierDockCue,
  courierField,
  courierLanding,
  room,
} from './gravity-courier-physics.js';
import { createCourierState, stepCourier } from './gravity-courier-step.js';
import { drawCourier } from './gravity-courier-draw.js';
import { statusText } from './gravity-courier-text.js';
import { sealSummary } from './gravity-courier-seal.js';

export {
  COURIER_ROOMS,
  courierDockCue,
  courierField,
  courierLanding,
  createCourierState,
  drawCourier,
  stepCourier,
};
export const meta = {
  id: 'gravity-courier',
  name: { en: 'Gravity Courier', zh: '重力信使' },
  genre: 'action',
  players: '1',
  touch: true,
  description: {
    en: 'Carry fragile mail through thirty powered-field chambers. Space reverses acceleration, never momentum: reverse near halfway to brake a landing. X collects, delivers, or repacks at the source. Bulkheads, windows and marked strong/weak field zones change your route and braking distance; in still-air bands there is no field at all, so you drift on the vertical speed you carried in. Three spare packs per chamber allow recovery, and you can pick up where you left off. Every parcel also carries a red wax seal that cracks on any bump above half the safe speed: hand it over unbroken for a sealed-delivery fee.',
    zh: '在三十座动力场舱室运送易碎邮件。空格只反转加速度，不改变动量：接近半程时反向制动。X收取、交付或在起点重新包装。隔板、窗口及标明的强弱场区会改变路线和制动距离；静止气流中完全没有动力场，只能沿进入时的纵向速度漂移。每个舱室有三个备用包装，并可从上次进度继续。每件包裹还带有红色火漆封印，碰撞速度超过安全速度的一半就会裂开：封印完好送达可另得封印费。',
  },
  signature: {
    name: { en: 'Wax seal', zh: '火漆封印' },
    description: {
      en: 'Each parcel starts sealed: a bump above half the safe speed or a repack cracks it; hand it over unbroken for a 150 seal fee.',
      zh: '每件包裹出发时封印完好：碰撞超过安全速度的一半或重新包装都会使火漆裂开；完好交付可另得150封印费。',
    },
  },
  audio: {
    wave: 'triangle',
    pitch: 1.1,
    cues: {
      whoosh: [
        [260, 760, 0.07, 'sine'],
        [760, 340, 0.06, 'sine', 0.06],
      ],
      thump: [[150, 62, 0.08, 'sine']],
      crack: [
        [2600, 1200, 0.025, 'square'],
        [1900, 700, 0.03, 'square', 0.03],
        [3100, 1500, 0.02, 'square', 0.075],
      ],
      stamp: [
        [210, 58, 0.09, 'sine'],
        [120, 48, 0.11, 'triangle', 0.01],
        [990, 1320, 0.09, 'triangle', 0.15],
        [1320, 1980, 0.16, 'triangle', 0.24],
      ],
      dull: [
        [130, 50, 0.11, 'sine'],
        [86, 42, 0.14, 'triangle', 0.02],
      ],
      rustle: [
        [1800, 2600, 0.03, 'sawtooth'],
        [2400, 1500, 0.03, 'sawtooth', 0.04],
        [1700, 2300, 0.025, 'sawtooth', 0.08],
        [2100, 1300, 0.04, 'sawtooth', 0.12],
      ],
      hit: [
        [230, 58, 0.13, 'sawtooth'],
        [1500, 480, 0.04, 'square', 0.01],
      ],
      win: [
        [660, 660, 0.12],
        [880, 880, 0.12, null, 0.11],
        [1320, 1320, 0.34, null, 0.22],
      ],
      lose: [
        [330, 220, 0.2],
        [220, 98, 0.34, null, 0.18],
      ],
    },
  },
  keys: [
    { label: { en: 'Thrusters / brake', zh: '推进 / 制动' }, keys: 'A D / ← →' },
    { label: { en: 'Reverse powered field', zh: '反转动力场' }, keys: 'Space / W / ↑' },
    {
      label: { en: 'Collect / hand off / repack / next', zh: '收取 / 交付 / 重新包装 / 下一舱' },
      keys: 'X / Enter',
    },
    {
      label: { en: 'Chamber select', zh: '选择舱室' },
      keys: { en: 'Arrows + Space, or tap a chamber', zh: '方向键 + 空格，或点按舱室' },
    },
  ],
  touchControls: [
    { code: 'ArrowLeft', label: { en: 'Left', zh: '向左' } },
    { code: 'ArrowRight', label: { en: 'Right', zh: '向右' } },
    { code: 'Space', label: { en: 'Reverse field', zh: '反转动力场' } },
    { code: 'KeyX', label: { en: 'Handle / Next', zh: '装卸 / 下一舱' } },
  ],
};

function readUnlocked(progress) {
  try {
    return clampLevel(progress.unlocked());
  } catch {
    return 1;
  }
}
function saveUnlocked(progress, level) {
  try {
    progress.unlock(level);
  } catch {
    // Progress is a convenience: a broken store must not stop the game.
  }
}

export function createGame(env) {
  let s = createCourierState(1),
    unlocked = env.progress ? readUnlocked(env.progress) : 1,
    menu = unlocked > 1 ? { cursor: unlocked } : null,
    savedFor = 0;

  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createCourierState(menu.cursor);
    menu = null;
  }
  // Clearing the last chamber stores LEVEL_COUNT + 1, so a later expansion opens its first new
  // chamber; reading clamps it back into range.
  function recordProgress() {
    if ((s.mode !== 'clear' && s.phase !== 'won') || savedFor === s.level) return;
    savedFor = s.level;
    unlocked = Math.min(LEVEL_COUNT, Math.max(unlocked, s.level + 1));
    if (env.progress) saveUnlocked(env.progress, s.level + 1);
  }
  return {
    update(dt, input) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      if (menu) return menuStep(input);
      stepCourier(s, dt, input, env);
      recordProgress();
    },
    draw: (ctx) => drawCourier(ctx, s, env, menu && { cursor: menu.cursor, unlocked }),
    getState: () => {
      const landing = courierLanding(s),
        { ahead, ...bump } = courierBump(s, landing);
      return {
        ...structuredClone(s),
        score: s.score + s.sealFees,
        deliveryScore: s.score,
        seal: sealSummary(s),
        totalLevels: LEVEL_COUNT,
        unlocked,
        menu: menu
          ? { cursor: menu.cursor, unlocked, total: LEVEL_COUNT, columns: MENU_COLUMNS }
          : null,
        fieldStrength: courierField(s),
        fieldAcceleration: s.gravity * courierField(s),
        flipCooldown: Math.max(0, s.flipReadyAt - s.time),
        walls: room(s).walls.map((w) => ({ ...w })),
        zones: room(s).zones.map((z) => ({ ...z })),
        source: { ...room(s).source },
        destination: { ...room(s).destination },
        landing,
        bump: { ...bump, forecast: ahead.kind },
        docking: courierDockCue(s),
        status: statusText(s, menu, { ...bump, ahead }),
      };
    },
  };
}
