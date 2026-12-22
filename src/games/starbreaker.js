import { clamp } from '../shared/utils.js';
import { LEVELS, LEVEL_COUNT, makeBricks } from './starbreaker-levels.js';
import { MENU_COLUMNS, menuTarget } from './starbreaker-menu.js';
import { createBreakerState, stepBreaker, circleRect, chartLock } from './starbreaker-step.js';
import { CHART_BONUS, STAR_SHOT_BRICKS } from './starbreaker-stars.js';
import { drawBreaker } from './starbreaker-draw.js';

const BOUNCE_GAP = 0.15;

export { makeBricks, createBreakerState, stepBreaker, circleRect };
export const meta = {
  id: 'starbreaker',
  name: { en: 'Starbreaker', zh: '星砖破坏者' },
  genre: 'arcade',
  players: '1',
  touch: true,
  touchControls: [
    { code: 'ArrowLeft', side: 'left', label: { en: 'Left', zh: '左' } },
    { code: 'ArrowRight', side: 'left', label: { en: 'Right', zh: '右' } },
    { code: 'Space', side: 'right', label: { en: 'Launch', zh: '发球' } },
    { code: 'ArrowDown', side: 'right', label: { en: 'Catch', zh: '接球' } },
  ],
  description: {
    en: 'Clear thirty orbital fields, from a plain lattice to chain reactors, drifting fleets and unbreakable steel vaults. Steer with the paddle edge, aim launches with the guide, catch upgrades, use emergency catches (Down), and pick up where you left off.',
    zh: '清除三十片轨道砖阵，从简单晶格到连锁反应堆、漂移舰队和打不碎的钢铁金库。用球拍边缘控制反弹，按辅助线瞄准发球，接住强化，下键可紧急接球，并可从上次进度继续。',
  },
  keys: [
    { label: { en: 'Move paddle', zh: '移动球拍' }, keys: 'Left / Right or A / D; drag' },
    { label: { en: 'Launch ball', zh: '发球' }, keys: 'Space / Up / click' },
    {
      label: { en: 'Emergency catch', zh: '紧急接球' },
      keys: { en: 'Down / S (3 charges)', zh: '↓ / S（3次）' },
    },
    {
      label: { en: 'Field select', zh: '选择区域' },
      keys: { en: 'Arrows + Space, or tap a field', zh: '方向键 + 空格，或点按区域' },
    },
  ],
  signature: {
    name: { en: 'Constellations', zh: '星座连线' },
    description: {
      en: `Break a field's stars 1-4 in order: +${CHART_BONUS} and a star shot piercing ${STAR_SHOT_BRICKS} of its bricks; one lost out of order or to a reactor dims the chart.`,
      zh: `按 1 到 4 的编号顺序击碎每区的四块星标砖，可得 ${CHART_BONUS} 分和在本区穿透 ${STAR_SHOT_BRICKS} 块砖的星弹；顺序一错或被反应堆炸掉，星图就会暗掉。`,
    },
  },
  audio: {
    wave: 'sine',
    pitch: 1.4,
    cues: {
      coin: [
        [1397, 1865, 0.05, 'sine'],
        [2794, 2637, 0.04, 'triangle', 0.02],
      ],
      star1: [
        [1047, 1040, 0.22, 'sine'],
        [3136, 3100, 0.06, 'sine'],
      ],
      star2: [
        [1319, 1310, 0.22, 'sine'],
        [3951, 3900, 0.06, 'sine'],
      ],
      star3: [
        [1568, 1560, 0.22, 'sine'],
        [3136, 3120, 0.07, 'triangle'],
      ],
      constellation: [
        [1047, 1047, 0.5, 'sine'],
        [1319, 1319, 0.45, 'sine', 0.07],
        [1568, 1568, 0.4, 'sine', 0.14],
        [2093, 2093, 0.5, 'sine', 0.21],
        [3136, 3136, 0.3, 'triangle', 0.28],
      ],
      dimmed: [
        [196, 147, 0.3, 'sine'],
        [98, 82, 0.35, 'triangle', 0.05],
      ],
      launch: [
        [392, 784, 0.09, 'sine'],
        [1175, 1568, 0.06, 'sine', 0.05],
      ],
      paddle: [[294, 262, 0.05, 'triangle']],
      wall: [[1760, 1720, 0.03, 'sine']],
    },
  },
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
function statusText(s, menu) {
  if (menu)
    return {
      en: `Choose a field · ${menu.cursor}/${LEVEL_COUNT} ${LEVELS[menu.cursor - 1].name.en}`,
      zh: `选择区域 · ${menu.cursor}/${LEVEL_COUNT} ${LEVELS[menu.cursor - 1].name.zh}`,
    };
  const chart = chartText(s);
  return {
    en: `Field ${s.level}/${LEVEL_COUNT} · ${s.lives} balls · ${chart.en}`,
    zh: `区域 ${s.level}/${LEVEL_COUNT} · ${s.lives} 个球 · ${chart.zh}`,
  };
}
function chartText(s) {
  const { state, lit, total } = s.chart;
  if (state === 'dim') return { en: 'Chart dimmed', zh: '星图已暗' };
  if (state === 'open') return { en: `Chart ${lit}/${total}`, zh: `星图 ${lit}/${total}` };
  return s.starShot > 0
    ? { en: `Star shot ×${s.starShot}`, zh: `星弹 ×${s.starShot}` }
    : { en: 'Chart complete', zh: '星图完成' };
}
function chartCue(s, was) {
  if (s.charted > was.charted) return 'constellation';
  if (s.dimmed > was.dimmed) return 'dimmed';
  if (s.level === was.level && s.chart.lit > was.lit) return `star${Math.min(3, s.chart.lit)}`;
  return null;
}
function bounceCue(s, was) {
  if (was.docked && !s.docked) return 'launch';
  if (s.bounces.paddle > was.paddle) return 'paddle';
  return s.bounces.wall > was.wall || s.clangs > was.clangs ? 'wall' : null;
}
const marks = (s) => ({
  level: s.level,
  charted: s.charted,
  dimmed: s.dimmed,
  lit: s.chart.lit,
  docked: s.docked,
  paddle: s.bounces.paddle,
  wall: s.bounces.wall,
  clangs: s.clangs,
});

export function createGame(env) {
  let s = createBreakerState(1),
    unlocked = env.progress ? readUnlocked(env.progress) : 1,
    menu = unlocked > 1 ? { cursor: unlocked } : null,
    ended = false,
    lastScore = 0,
    lastLives = s.lives,
    lastLevel = 1,
    lastBounce = -1,
    clock = 0;

  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createBreakerState(menu.cursor);
    lastLevel = s.level;
    lastBounce = -1;
    menu = null;
  }
  function voice(was) {
    const cue = chartCue(s, was),
      scored = s.score > lastScore,
      lostBall = s.lives < lastLives;
    if (cue) env.sound(cue);
    else if (scored) env.sound('coin');
    if (lostBall) env.sound('hit');
    if (cue || scored || lostBall) return;
    const bounce = bounceCue(s, was);
    if (!bounce || (bounce !== 'launch' && s.time - lastBounce < BOUNCE_GAP)) return;
    lastBounce = s.time;
    env.sound(bounce);
  }
  function finish() {
    ended = true;
    env.sound(s.phase === 'won' ? 'win' : 'lose');
    env.end({
      won: s.phase === 'won',
      score: s.score,
      message:
        s.phase === 'won'
          ? env.t('All orbital fields cleared!', '所有轨道砖阵已清除！')
          : env.t('Out of balls. The stars await another try.', '小球用完了，再次挑战星空吧。'),
    });
  }
  return {
    update(dt, input) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      clock += Math.min(dt, 0.1);
      if (ended) return;
      if (menu) return menuStep(input);
      const was = marks(s);
      stepBreaker(s, dt, input, env.random);
      voice(was);
      lastScore = s.score;
      lastLives = s.lives;
      if (s.level > lastLevel) {
        lastLevel = s.level;
        unlocked = Math.max(unlocked, s.level);
        if (env.progress) saveUnlocked(env.progress, s.level);
      }
      if (s.phase !== 'playing') finish();
    },
    draw: (ctx) =>
      drawBreaker(ctx, s, env, menu && { cursor: menu.cursor, unlocked }, {
        clock,
        lock: !menu && chartLock(s),
      }),
    getState: () => ({
      ...structuredClone(s),
      totalLevels: LEVEL_COUNT,
      unlocked,
      menu: menu
        ? { cursor: menu.cursor, unlocked, total: LEVEL_COUNT, columns: MENU_COLUMNS }
        : null,
      status: statusText(s, menu),
    }),
  };
}
