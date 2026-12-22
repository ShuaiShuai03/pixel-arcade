import { clamp } from '../shared/utils.js';
import { createFieldState, updateField } from './minefield-actions.js';
import { drawField, drawMenu } from './minefield-draw.js';
import { CORE_BONUS, coreReady } from './minefield-core.js';
import { advanceFx, createFx, watchFx } from './minefield-fx.js';
import { CORE_CHARGES, LEVEL_COUNT, LEVELS, levelOf } from './minefield-levels.js';
import { MENU_COLUMNS, menuTarget } from './minefield-menu.js';

export const meta = {
  id: 'minefield',
  name: { en: 'Minefield', zh: '扫雷远征' },
  genre: 'puzzle',
  players: '1',
  touch: true,
  description: {
    en: 'Survey 30 fields by logic alone. Reveal every safe tile; clues count mines in the eight neighboring active cells, and + cross sensors count two tiles straight out in four directions. Rubble is inactive, sectors show truthful totals, and some fields pre-open tiles or ration flags. The first opening is safe and every field can be cleared without guessing. F cycles marks, C chords exact flags, I inspects, H explains a deduction, X spends a probe, B a core sample that splits a number into side and corner counts (row and column on a + sensor). V changes tap mode; Enter travels after a clear.',
    zh: '用逻辑勘探30处雷场，揭开所有安全地块；数字统计周围八个有效格内的雷，带+的十字探头统计上下左右各两格。废石格无效，分区显示真实雷数，部分场地预开安全格或限制旗帜。首次揭开安全，每处都无需猜测。F循环标记，C按旗数展开，I检查，H解释推理，X消耗探针，B消耗岩芯取样，把数字拆成正向与斜角雷数（十字探头为横向与纵向）。V切换点击模式，通关后回车前进。',
  },
  signature: {
    name: { en: 'Core sample', zh: '岩芯取样' },
    description: {
      en: `Press B on a revealed number to spend one of ${CORE_CHARGES} cores a field and split it into side and corner counts; each unspent core scores ${CORE_BONUS}.`,
      zh: `对已揭开的数字按B，消耗每处${CORE_CHARGES}次取样中的一次，把它拆成正向与斜角两个雷数；过关时每剩一次加${CORE_BONUS}分。`,
    },
  },
  audio: {
    wave: 'sine',
    pitch: 0.7,
    cues: {
      core: [
        [95, 150, 0.2, 'sawtooth'],
        [150, 110, 0.16, 'sawtooth', 0.18],
        [70, 55, 0.08, 'triangle', 0.34],
        [330, 330, 0.09, 'sine', 0.5],
        [660, 660, 0.09, 'sine', 0.66],
      ],
      thunk: [
        [150, 70, 0.07, 'triangle'],
        [90, 50, 0.09, 'sine', 0.05],
      ],
      proof: [
        [520, 620, 0.06, 'sine'],
        [780, 930, 0.09, 'sine', 0.08],
      ],
      scan: [[900, 700, 0.05, 'sine']],
      probe: [
        [1100, 1100, 0.05, 'sine'],
        [1100, 820, 0.16, 'sine', 0.12],
        [140, 90, 0.08, 'triangle', 0.3],
      ],
      travel: [
        [240, 480, 0.1, 'triangle'],
        [360, 720, 0.1, 'triangle', 0.1],
        [540, 1080, 0.14, 'sine', 0.2],
      ],
      coin: [
        [1180, 1180, 0.04, 'sine'],
        [1180, 760, 0.22, 'sine', 0.04],
      ],
      move: [
        [1900, 1300, 0.025, 'triangle'],
        [700, 500, 0.03, 'sine', 0.03],
      ],
      hit: [
        [130, 60, 0.1, 'triangle'],
        [80, 45, 0.1, 'sine', 0.06],
      ],
      lose: [
        [70, 34, 0.5, 'sine'],
        [110, 40, 0.35, 'triangle', 0.02],
        [240, 60, 0.18, 'sawtooth', 0.01],
        [52, 32, 0.45, 'sine', 0.4],
      ],
      win: [
        [392, 392, 0.1, 'sine'],
        [523, 523, 0.1, 'sine', 0.11],
        [659, 659, 0.1, 'sine', 0.22],
        [784, 1046, 0.28, 'sine', 0.33],
      ],
    },
  },
  keys: [
    {
      label: { en: 'Move cursor', zh: '移动光标' },
      keys: { en: 'Arrows / WASD', zh: '方向键 / WASD' },
    },
    { label: { en: 'Reveal / travel', zh: '揭开 / 前进' }, keys: 'Space / Enter' },
    { label: { en: 'Flag / question / clear', zh: '旗帜 / 存疑 / 清除' }, keys: 'F' },
    { label: { en: 'Chord exact flags', zh: '按准确旗数展开' }, keys: 'C' },
    { label: { en: 'Inspect neighbors', zh: '检查相邻格' }, keys: 'I' },
    { label: { en: 'Explain a deduction', zh: '解释推理' }, keys: 'H' },
    { label: { en: 'Probe selected tile', zh: '探测选中格' }, keys: 'X' },
    { label: { en: 'Core sample a number', zh: '对数字取岩芯' }, keys: 'B' },
    { label: { en: 'Tap: reveal / mark / select', zh: '点击：揭开 / 标记 / 选择' }, keys: 'V' },
    {
      label: { en: 'Field select', zh: '选择勘探地' },
      keys: { en: 'Arrows + Space, or tap a field', zh: '方向键 + 空格，或点按勘探地' },
    },
  ],
  touchControls: [
    { code: 'KeyV', side: 'left', label: { en: 'Tap mode', zh: '点击模式' } },
    { code: 'KeyI', side: 'left', label: { en: 'Inspect', zh: '检查' } },
    { code: 'KeyH', side: 'left', label: { en: 'Hint', zh: '推理' } },
    { code: 'Space', side: 'right', label: { en: 'Reveal', zh: '揭开' } },
    { code: 'KeyF', side: 'right', label: { en: 'Mark', zh: '标记' } },
    { code: 'KeyC', side: 'right', label: { en: 'Chord', zh: '展开' } },
    { code: 'KeyX', side: 'right', label: { en: 'Probe', zh: '探针' } },
    { code: 'KeyB', side: 'right', label: { en: 'Core', zh: '取芯' } },
    { code: 'Enter', side: 'right', label: { en: 'Next', zh: '下一关' } },
  ],
};

function readUnlocked(progress) {
  try {
    const n = Math.floor(Number(progress.unlocked()));
    return Number.isFinite(n) ? clamp(n, 1, LEVEL_COUNT) : 1;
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
  let s = createFieldState(1),
    unlocked = env.progress ? readUnlocked(env.progress) : 1,
    menu = unlocked > 1 ? { cursor: unlocked } : null,
    saved = 0;
  const fx = createFx();

  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createFieldState(menu.cursor);
    menu = null;
  }
  function recordClear() {
    if (!(s.betweenStages || s.phase === 'won') || saved >= s.level) return;
    saved = s.level;
    unlocked = Math.max(unlocked, Math.min(LEVEL_COUNT, s.level + 1));
    if (env.progress) saveUnlocked(env.progress, unlocked);
  }
  return {
    update(dt, input) {
      if (s.ended || !Number.isFinite(dt) || dt <= 0) return;
      if (menu) {
        advanceFx(fx, null, dt);
        return menuStep(input);
      }
      watchFx(fx, s);
      updateField(s, dt, input, env);
      advanceFx(fx, s, dt);
      recordClear();
    },
    draw: (ctx) =>
      menu ? drawMenu(ctx, env, { ...menu, unlocked }, fx) : drawField(ctx, s, env, fx),
    getState() {
      const { field, ...view } = structuredClone({ ...s, field: null }),
        solved = s.phase !== 'playing';
      return {
        ...view,
        started: !!s.field,
        totalLevels: LEVEL_COUNT,
        unlocked,
        menu: menu
          ? { cursor: menu.cursor, unlocked, total: LEVEL_COUNT, columns: MENU_COLUMNS }
          : null,
        coreReady: !menu && coreReady(s),
        coreBonusEach: CORE_BONUS,
        numbers: s.revealed.map((open, i) => (open ? s.field.numbers[i] : null)),
        mines: solved && s.field ? s.field.mines.slice() : [],
        status: statusOf(s, menu),
      };
    },
  };
}

function statusOf(s, menu) {
  if (menu) {
    const level = LEVELS[menu.cursor - 1];
    return {
      en: `Choose a field · ${menu.cursor}/${LEVEL_COUNT} ${level.name.en}`,
      zh: `选择勘探地 · ${menu.cursor}/${LEVEL_COUNT} ${level.name.zh}`,
    };
  }
  const level = levelOf(s.level),
    safe = s.mask.filter(Boolean).length - s.mineCount,
    done = s.revealed.filter(Boolean).length,
    core = coreReady(s)
      ? { en: ', ready', zh: '，可取' }
      : s.cores
        ? { en: '', zh: '' }
        : { en: ', all spent', zh: '，已用完' };
  return {
    en: `${level.name.en} ${s.level}/${LEVEL_COUNT} · ${done}/${safe} safe · ${s.probes} ${s.probes === 1 ? 'probe' : 'probes'} · cores left ${s.cores}/${s.coreMax}${core.en} · ${s.notice.en}`,
    zh: `${level.name.zh} ${s.level}/${LEVEL_COUNT} · 安全${done}/${safe} · ${s.probes}探针 · 岩芯剩${s.cores}/${s.coreMax}${core.zh} · ${s.notice.zh}`,
  };
}
