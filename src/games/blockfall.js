import { LEVELS, LEVEL_COUNT } from './blockfall-levels.js';
import { SHAPES, rotatePiece, turnPiece, canPlace, clearRows } from './blockfall-board.js';
import { MENU_COLUMNS, menuTarget, readUnlocked, saveUnlocked } from './blockfall-menu.js';
import {
  createBlockState,
  stepBlock,
  grounded,
  landingY,
  hoistRefusal,
  hoistHint,
  HOIST_CHARGES,
} from './blockfall-rules.js';
import { endMessage, statusText } from './blockfall-text.js';
import { drawGame, drawMenu } from './blockfall-draw.js';
import { createFx, stepFx, clearFx, fxView } from './blockfall-fx.js';

export {
  LEVELS,
  LEVEL_COUNT,
  SHAPES,
  rotatePiece,
  turnPiece,
  canPlace,
  clearRows,
  createBlockState,
  stepBlock,
};

export const meta = {
  id: 'blockfall',
  name: { en: 'Blockfall', zh: '方块降临' },
  genre: 'puzzle',
  players: '1',
  touch: true,
  description: {
    en: `Rebuild ${LEVEL_COUNT} city districts. Clear lines, dig out marked rubble, drop an I down a shaft for a four-row burst, finish within a fixed supply of pieces, or keep ahead of a rising floor that pushes up rubble rows. Preview the next three pieces and hold one for later. V has the site crane hoist the falling piece back to the top, three hooks a district. X retries a district with its original board, queue, score and hooks. Cleared districts unlock a level select.`,
    zh: `重建${LEVEL_COUNT}个城区：消除行数、挖出标记碎砖、让长条落入竖井一次消除四行、在固定数量的方块内完成目标，或赶在不断上升的地面顶起碎砖前完成任务。可预览接下来三个方块，并暂存一个留待后用。按V让工地吊车把下落中的方块吊回井顶，每个城区三个吊钩。X会用原始棋盘、队列、分数和吊钩重试本城区。通关后可在城区选择中继续。`,
  },
  keys: [
    { label: { en: 'Move / soft drop', zh: '移动 / 软降' }, keys: 'Arrows / WASD' },
    { label: { en: 'Rotate / reverse', zh: '旋转 / 反转' }, keys: 'Up / W / Z' },
    { label: { en: 'Hard drop / start district', zh: '瞬间落下 / 开始城区' }, keys: 'Space' },
    { label: { en: 'Hold once per lock', zh: '每次锁定前暂存一次' }, keys: 'C / Shift' },
    {
      label: {
        en: 'Crane hoist: lift the falling piece back to the top',
        zh: '吊车回升：把下落中的方块吊回井顶',
      },
      keys: 'V',
    },
    {
      label: {
        en: 'Retry this district (restores entry score, queue and hooks)',
        zh: '重试本城区（恢复初始分数、队列和吊钩）',
      },
      keys: 'X',
    },
  ],
  touchControls: [
    { code: 'ArrowLeft', label: { en: 'Left', zh: '左' } },
    { code: 'ArrowRight', label: { en: 'Right', zh: '右' } },
    { code: 'ArrowUp', label: { en: 'Turn ↻', zh: '顺转↻' } },
    { code: 'KeyZ', label: { en: 'Turn ↺', zh: '逆转↺' } },
    { code: 'ArrowDown', label: { en: 'Soft drop', zh: '软降' } },
    { code: 'Space', label: { en: 'Drop', zh: '落下' } },
    { code: 'KeyC', label: { en: 'Hold', zh: '暂存' } },
    { code: 'KeyV', label: { en: 'Hoist ↑', zh: '吊回↑' } },
    { code: 'KeyX', label: { en: 'Retry district', zh: '重试城区' } },
  ],
  signature: {
    name: { en: 'Crane hoist', zh: '吊车回升' },
    description: {
      en: 'V hoists the falling piece back to the top to re-aim it. Three hooks a district: a hoist spends one, clearing 2+ lines at once returns one.',
      zh: '按V把下落中的方块吊回井顶重新瞄准。每个城区有三个吊钩：回升一次用掉一个，一次消除两行以上收回一个。',
    },
  },
  audio: {
    wave: 'square',
    pitch: 0.8,
    cues: {
      hit: [
        [190, 88, 0.07, 'square'],
        [1480, 1160, 0.05, 'triangle', 0.015],
        [2320, 1900, 0.04, 'triangle', 0.05],
      ],
      winch: [
        [150, 430, 0.26, 'sawtooth'],
        [300, 860, 0.22, 'square', 0.04],
      ],
      hook: [
        [430, 210, 0.04, 'square'],
        [150, 78, 0.08, 'triangle', 0.035],
      ],
      jam: [
        [132, 110, 0.07, 'sawtooth'],
        [128, 98, 0.09, 'sawtooth', 0.1],
      ],
      rumble: [
        [62, 40, 0.32, 'sawtooth'],
        [92, 48, 0.28, 'square', 0.06],
        [55, 36, 0.3, 'triangle', 0.2],
      ],
      raise: [
        [392, 392, 0.07, 'square'],
        [494, 494, 0.07, 'square', 0.07],
        [587, 587, 0.07, 'square', 0.14],
        [784, 1047, 0.16, 'square', 0.21],
      ],
      lit: [
        [262, 262, 0.09, 'triangle'],
        [330, 330, 0.09, 'triangle', 0.09],
        [392, 392, 0.09, 'triangle', 0.18],
        [523, 523, 0.2, 'square', 0.27],
        [1047, 1047, 0.12, 'triangle', 0.3],
      ],
    },
  },
};

export function createGame(env) {
  const seed = Math.floor(env.random() * 4294967296);
  let unlocked = readUnlocked(env.progress),
    menu = unlocked > 1 ? { cursor: unlocked } : null,
    s = createBlockState(seed, menu ? menu.cursor : 1),
    ended = false;
  const fx = createFx();

  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createBlockState(seed, menu.cursor);
    menu = null;
    clearFx(fx);
  }
  function voice(before, reeling, lit) {
    if (s.litTimer > 0 && !lit) return 'lit';
    if (s.lines > before.lines) return s.lines - before.lines >= 2 ? 'raise' : 'coin';
    if (s.risen > before.risen) return 'rumble';
    if (s.locks > before.locks) return 'hit';
    if (s.hoisted > before.hoisted) return 'winch';
    if (s.hoistRefused > before.refused) return 'jam';
    if (s.retries > before.retries || s.hold !== before.hold) return 'move';
    if (reeling && s.hoistTimer === 0) return 'hook';
    return null;
  }
  function recordClear() {
    const next = s.phase === 'won' ? LEVEL_COUNT : s.litTimer > 0 ? s.level + 1 : 0;
    if (next <= unlocked) return;
    unlocked = Math.min(LEVEL_COUNT, next);
    saveUnlocked(env.progress, unlocked);
  }
  function finish() {
    ended = true;
    clearFx(fx);
    const won = s.phase === 'won';
    env.sound(won ? 'win' : 'lose');
    env.end({ won, score: s.score, message: endMessage(s, env) });
  }
  return {
    update(dt, input) {
      if (s.phase !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
      if (menu) {
        stepFx(fx, Math.min(dt, 1 / 30));
        menuStep(input);
        return;
      }
      const before = fxView(s),
        reeling = s.hoistTimer > 0,
        lit = s.litTimer > 0;
      stepBlock(s, dt, input);
      const cue = voice(before, reeling, lit);
      if (cue) env.sound(cue);
      stepFx(fx, Math.min(dt, 1 / 30), before, s);
      recordClear();
      if (s.phase !== 'playing' && !ended) finish();
    },
    draw(ctx) {
      if (menu) drawMenu(ctx, { cursor: menu.cursor, unlocked }, env, fx);
      else drawGame(ctx, s, env, fx);
    },
    getState: () => {
      const clone = structuredClone(s);
      delete clone.checkpoint;
      const level = LEVELS[s.level - 1];
      return {
        ...clone,
        totalLevels: LEVEL_COUNT,
        unlocked,
        next: s.preview[0],
        grounded: Boolean(grounded(s)),
        ghostY: landingY(s),
        hoistMax: HOIST_CHARGES,
        hoistReady: hoistRefusal(s) === null,
        hoistRefusal: hoistRefusal(s),
        hoistHint: hoistHint(s),
        objective: structuredClone(level),
        menu: menu
          ? { cursor: menu.cursor, unlocked, total: LEVEL_COUNT, columns: MENU_COLUMNS }
          : null,
        status: statusText(s, menu),
      };
    },
  };
}
