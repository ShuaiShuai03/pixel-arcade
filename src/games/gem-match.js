import { clamp } from '../shared/utils.js';
import { LEVELS, LEVEL_COUNT } from './gem-match-levels.js';
import { MENU_COLUMNS, menuTarget } from './gem-match-menu.js';
import { createGemState, stepGem, gemObjective, rakeOffer, RAKE } from './gem-match-step.js';
import { drawGame, drawMenu, gemSwapPose, instruction, rakeLine } from './gem-match-draw.js';

export { findMatches, applySwap, legalSwaps, makeBoard, rakeRow } from './gem-match-rules.js';
export { LEVELS, LEVEL_COUNT, createGemState, stepGem, gemObjective, gemSwapPose, RAKE };
const VOICE = {
  wave: 'triangle',
  pitch: 1.8,
  cues: {
    chime1: [
      [1047, 1047, 0.08],
      [1568, 1568, 0.14, 'sine', 0.05],
    ],
    chime2: [
      [1175, 1175, 0.08],
      [1760, 1760, 0.14, 'sine', 0.05],
    ],
    chime3: [
      [1319, 1319, 0.08],
      [1976, 1976, 0.14, 'sine', 0.05],
    ],
    chime4: [
      [1568, 1568, 0.08],
      [2349, 2349, 0.16, 'sine', 0.05],
      [3136, 3136, 0.12, 'sine', 0.12],
    ],
    rake: [
      [420, 180, 0.07, 'sawtooth'],
      [380, 160, 0.07, 'sawtooth', 0.08],
      [340, 140, 0.07, 'sawtooth', 0.16],
      [300, 120, 0.09, 'sawtooth', 0.24],
    ],
    thud: [
      [150, 60, 0.14, 'sine'],
      [90, 45, 0.12, 'sine', 0.05],
    ],
    pat: [
      [260, 150, 0.05],
      [200, 110, 0.07, 'sine', 0.07],
    ],
    coin: [
      [700, 1500, 0.05, 'sine'],
      [1900, 900, 0.06, null, 0.06],
      [2400, 2400, 0.08, 'sine', 0.13],
    ],
    win: [
      [1047, 1047, 0.12],
      [1319, 1319, 0.12, null, 0.11],
      [1568, 1568, 0.12, null, 0.22],
      [2093, 2093, 0.3, 'sine', 0.33],
    ],
  },
};
export const meta = {
  id: 'gem-match',
  name: { en: 'Gem Match', zh: '宝石花园' },
  genre: 'puzzle',
  players: '1',
  touch: true,
  description: {
    en: 'Restore thirty conservatory gardens: match gems to score, gather leaf, sun and dew specimens, uncover soil beds and walk seed pods down to harvest within a move budget. Tap or drag gems to swap, or rake the cursor row sideways with Q / E for a move. Illegal swaps cost nothing, dead boards remix for free, and you can pick up where you left off.',
    zh: '修复三十座温室花园：在步数限制内连线得分、收集叶、阳光和露珠标本、清理土壤，并把种荚移到底行收获。点按或拖动宝石即可交换，也可以按Q / E花一步把光标所在行横耙一格。无效交换不扣步数，无解棋盘会免费重排，并可从上次进度继续。',
  },
  keys: [
    { label: { en: 'Move cursor', zh: '移动光标' }, keys: 'Arrows / WASD' },
    {
      label: { en: 'Select / swap / next garden', zh: '选择 / 交换 / 下一花园' },
      keys: 'Space / Enter',
    },
    {
      label: { en: 'Swap by touch', zh: '触屏交换' },
      keys: {
        en: 'Tap two gems, or drag a gem onto its neighbour',
        zh: '依次点两颗宝石，或把宝石拖向相邻宝石',
      },
    },
    { label: { en: 'Pick a garden', zh: '选择花园' }, keys: 'Tap' },
    { label: { en: 'Hint', zh: '提示' }, keys: 'H' },
    {
      label: {
        en: 'Rake the cursor row left / right (1 move)',
        zh: '把光标所在行向左 / 右耙一格（花1步）',
      },
      keys: 'Q / E',
    },
  ],
  touchControls: [
    { code: 'ArrowLeft', label: { en: 'Left', zh: '向左' } },
    { code: 'ArrowRight', label: { en: 'Right', zh: '向右' } },
    { code: 'ArrowUp', label: { en: 'Up', zh: '向上' } },
    { code: 'ArrowDown', label: { en: 'Down', zh: '向下' } },
    { code: 'Space', label: { en: 'Select / Next', zh: '选择 / 下一关' } },
    { code: 'KeyH', label: { en: 'Hint', zh: '提示' } },
    { code: 'KeyQ', label: { en: 'Rake ◀', zh: '左耙' } },
    { code: 'KeyE', label: { en: 'Rake ▶', zh: '右耙' } },
  ],
  signature: {
    name: { en: 'Rake', zh: '耙地' },
    description: {
      en: `Press Q or E to slide the cursor row one step sideways, wrapping round the edge; it always costs ${RAKE.cost} move, even when nothing matches.`,
      zh: `按Q或E把光标所在的整行横移一格，越过边缘的宝石从另一侧绕回；不管有没有连线都要花${RAKE.cost}步。`,
    },
  },
  audio: VOICE,
};

function readUnlocked(progress) {
  try {
    const n = Math.floor(Number(progress.unlocked()));
    return Number.isFinite(n) ? clamp(n, 1, LEVEL_COUNT + 1) : 1;
  } catch {
    return 1;
  }
}
const ENGLISH = { t: (en) => en },
  CHINESE = { t: (_, zh) => zh };

export function createGame(env) {
  let unlocked = env.progress ? readUnlocked(env.progress) : 1,
    menu = unlocked > 1 ? { cursor: Math.min(unlocked, LEVEL_COUNT) } : null,
    menuTime = 0,
    s = createGemState(env, 1);
  const status = (key, lang, moves) =>
    [
      `${LEVELS[s.level - 1].name[key]} ${s.level}/${LEVEL_COUNT}`,
      moves,
      instruction(s, lang),
      rakeLine(s, lang),
    ]
      .filter(Boolean)
      .join(' · ');
  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, Math.min(unlocked, LEVEL_COUNT));
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createGemState(env, menu.cursor);
    menu = null;
  }
  return {
    update(dt, input) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      if (menu) {
        menuTime += Math.min(dt, 1 / 30);
        return menuStep(input);
      }
      stepGem(s, dt, input, env);
      unlocked = Math.max(
        unlocked,
        s.phase === 'won' ? LEVEL_COUNT + 1 : s.level + (s.mode === 'garden-clear' ? 1 : 0),
      );
    },
    draw: (ctx) =>
      menu
        ? drawMenu(ctx, env, { cursor: menu.cursor, unlocked, time: menuTime })
        : drawGame(ctx, s, env),
    getState: () => ({
      ...structuredClone(s),
      totalLevels: LEVEL_COUNT,
      unlocked,
      menu: menu
        ? { cursor: menu.cursor, unlocked, total: LEVEL_COUNT, columns: MENU_COLUMNS }
        : null,
      objective: gemObjective(s),
      resolving: !['ready', 'garden-clear', 'terminal'].includes(s.mode),
      rakeOffer: rakeOffer(s),
      status: {
        en: status('en', ENGLISH, `${s.moves} moves`),
        zh: status('zh', CHINESE, `${s.moves} 步`),
      },
    }),
  };
}
