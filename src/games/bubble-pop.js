import { LEVELS, deepFreeze } from './bubble-pop-levels.js';
import {
  cellsLeft,
  createBubbleState,
  creaturesLeft,
  resolveBubble,
  neighbors,
  bubblePoint,
} from './bubble-pop-rules.js';
import { stepBubble } from './bubble-pop-step.js';
import { drawBubble } from './bubble-pop-draw.js';
import { MENU_COLUMNS, menuTarget, readUnlocked } from './bubble-pop-menu.js';
import { BLOW_KEY, TANK_FULL, tankRefusal, tankStatus } from './bubble-pop-tank.js';

export { createBubbleState, stepBubble, resolveBubble, neighbors, bubblePoint };
export const meta = deepFreeze({
  id: 'bubble-pop',
  name: { en: 'Bubble Pop', zh: '泡泡消消乐' },
  description: {
    en: `Clear ${LEVELS.length} air-table caverns. Match three symbols to open drain sockets, cut anchored links to drop whole groups, free the trapped crabs and burst puffers that pop every bubble around them. Bank off the rails, swap the next capsule and watch the moving pusher. Groups dropped by an anchor cut fill the air tank: when it is full, press B to blow the pusher back a row, or to stop it as it warns. Every symbol has its own shape. Progress is saved, so you can pick any cleared cavern.`,
    zh: `挑战 ${LEVELS.length} 座气垫洞穴。连接三个同符号泡泡开启排放槽，切断锚定连接让整组掉落，放出被困的螃蟹，并引爆能炸掉周围泡泡的河豚。利用导轨反弹、交换下个泡泡，并留意移动推板。切断锚点掉落的泡泡会给气罐充气，充满后按 B 可把推板顶回一排，或在推板警告时顶住它。每种符号都有独特形状。进度会保存，可选择任何已通关的洞穴。`,
  },
  genre: 'puzzle',
  players: '1',
  touch: true,
  keys: [
    {
      label: { en: 'Aim', zh: '瞄准' },
      keys: { en: 'A / D · Left / Right · Drag to aim', zh: 'A / D · 左右方向键 · 拖动瞄准' },
    },
    {
      label: { en: 'Shoot', zh: '发射' },
      keys: {
        en: 'Space / Enter · Click target to aim and shoot',
        zh: '空格 / 回车 · 点击目标后瞄准发射',
      },
    },
    {
      label: { en: 'Swap next bubble', zh: '交换下一个泡泡' },
      keys: { en: 'X · Tap the NEXT bubble', zh: 'X · 点按下个泡泡' },
    },
    {
      label: { en: 'Blow-back tank (when full)', zh: '回气罐（充满后）' },
      keys: { en: 'B · Tap the air tank', zh: 'B · 点按气罐' },
    },
    {
      label: { en: 'Level select: choose / launch / or tap', zh: '选关：选择 / 出发 / 或点按' },
      keys: { en: 'Arrows · Space / Enter · Tap a cavern', zh: '方向键 · 空格 / 回车 · 点按洞穴' },
    },
  ],
  touchControls: [
    { code: 'ArrowLeft', side: 'left', label: { en: 'Aim left', zh: '左瞄准' } },
    { code: 'ArrowRight', side: 'left', label: { en: 'Aim right', zh: '右瞄准' } },
    { code: 'Space', side: 'right', label: { en: 'Shoot', zh: '发射' } },
    { code: 'KeyX', side: 'right', label: { en: 'Swap', zh: '交换' } },
    { code: BLOW_KEY, side: 'right', label: { en: 'Blow', zh: '回气' } },
  ],
  audio: {
    wave: 'sine',
    pitch: 1.6,
    cues: {
      coin: [
        [620, 980, 0.05],
        [820, 1320, 0.06, 'sine', 0.06],
      ],
      popMid: [
        [560, 900, 0.05],
        [740, 1180, 0.05, 'sine', 0.055],
        [980, 1560, 0.07, 'sine', 0.11],
      ],
      popBig: [
        [520, 840, 0.05],
        [660, 1060, 0.05, 'sine', 0.05],
        [840, 1340, 0.05, 'sine', 0.1],
        [1060, 1700, 0.06, 'sine', 0.15],
        [1340, 2140, 0.1, 'sine', 0.21],
      ],
      plink: [
        [1500, 1100, 0.05, 'triangle'],
        [1180, 860, 0.05, 'triangle', 0.07],
        [900, 640, 0.07, 'triangle', 0.14],
      ],
      tankFull: [
        [784, 784, 0.09, 'triangle'],
        [1046, 1046, 0.09, 'triangle', 0.09],
        [1568, 1568, 0.22, 'sine', 0.18],
      ],
      blow: [
        [3200, 900, 0.32, 'sawtooth'],
        [2400, 600, 0.3, 'sawtooth', 0.04],
        [150, 48, 0.2, 'sine', 0.3],
      ],
      creak: [
        [92, 128, 0.16, 'sawtooth'],
        [118, 84, 0.18, 'sawtooth', 0.17],
        [70, 60, 0.22, 'triangle', 0.36],
      ],
      refuse: [
        [300, 180, 0.07],
        [220, 140, 0.09, 'sine', 0.08],
      ],
      shoot: [
        [240, 620, 0.07],
        [900, 500, 0.04, 'sine', 0.05],
      ],
      hit: [
        [196, 150, 0.12, 'triangle'],
        [150, 110, 0.16, 'triangle', 0.13],
      ],
      move: [[380, 760, 0.045]],
    },
  },
  signature: {
    name: { en: 'Blow-back tank', zh: '回气罐' },
    description: {
      en: 'Drops from anchor cuts fill the air tank (emptied each cavern); B spends a full tank to shove the pusher back a row or stop a warned move.',
      zh: '切断锚点掉落的泡泡为气罐充气（每座洞穴清空）；充满后按 B 放空气罐，把推板顶回一排，或顶住即将下压的推板。',
    },
  },
});

function statusText(s, menu) {
  const spec = LEVELS[(menu ? menu.cursor : s.level) - 1];
  if (menu)
    return {
      en: `Choose a cavern · ${menu.cursor}/${LEVELS.length} ${spec.name.en}`,
      zh: `选择洞穴 · ${menu.cursor}/${LEVELS.length} ${spec.name.zh}`,
    };
  const goal =
    s.goal === 'free'
      ? { en: `${creaturesLeft(s)} crabs to free`, zh: `还需放出 ${creaturesLeft(s)} 只螃蟹` }
      : { en: `${cellsLeft(s)} capsules`, zh: `${cellsLeft(s)} 个泡泡` };
  const budget = s.shotBudget
    ? { en: ` · ${s.shotsLeft} shots left`, zh: ` · 还剩 ${s.shotsLeft} 发` }
    : { en: '', zh: '' };
  const tank = tankStatus(s);
  return {
    en: `Cavern ${s.level}/${s.totalLevels} · ${goal.en}${budget.en} · ${s.maxMisses - s.misses} misses before pusher · ${tank.en}`,
    zh: `洞穴 ${s.level}/${s.totalLevels} · ${goal.zh}${budget.zh} · 再失误 ${s.maxMisses - s.misses} 次后推板移动 · ${tank.zh}`,
  };
}

export function createGame(env) {
  const unlocked = readUnlocked(env);
  let s = createBubbleState(env, 1),
    menu = unlocked > 1 ? { cursor: unlocked } : null;
  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createBubbleState(env, menu.cursor);
    menu = null;
  }
  return {
    update(dt, input) {
      if (menu) {
        if (Number.isFinite(dt) && dt > 0) menuStep(input);
        return;
      }
      stepBubble(s, dt, input, env);
    },
    draw: (ctx) => drawBubble(ctx, s, env, menu && { cursor: menu.cursor, unlocked }),
    getState: () => ({
      ...structuredClone(s),
      unlocked,
      menu: menu
        ? { cursor: menu.cursor, unlocked, total: LEVELS.length, columns: MENU_COLUMNS }
        : null,
      remaining: cellsLeft(s),
      creatures: creaturesLeft(s),
      cavern: { en: LEVELS[s.level - 1].name.en, zh: LEVELS[s.level - 1].name.zh },
      tip: LEVELS[s.level - 1].tip,
      tank: {
        air: s.air,
        full: TANK_FULL,
        ready: !menu && !tankRefusal(s),
        refusal: tankRefusal(s),
      },
      status: statusText(s, menu),
    }),
  };
}
