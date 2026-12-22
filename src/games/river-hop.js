import { clamp } from '../shared/utils.js';
import { LEVEL_COUNT, riverLanes } from './river-hop-levels.js';
import { MENU_COLUMNS, menuTarget } from './river-hop-menu.js';
import { createRiverState, stepRiver, riverFeet, riverSupport } from './river-hop-step.js';
import { drawRiver } from './river-hop-draw.js';
import { statusText } from './river-hop-text.js';

export { createRiverState, stepRiver, riverLanes, riverFeet, riverSupport };
export const meta = {
  id: 'river-hop',
  name: { en: 'River Hop', zh: '青蛙过河' },
  genre: 'arcade',
  players: '1',
  touch: true,
  description: {
    en: 'Bring four frogs home across each of thirty crossings, from a quiet ford to turtle marshes, cable ferries and sinking stepping stones. Tap a direction for one hop; hold for repeated hops and release to wait. Both feet need a deck at landing. Cars are taller than your hop. Striped turtles warn before diving; the cable ferry reverses; a stepping stone sinks if you stand on it too long. Reach each home within 45 seconds. One stranded froglet waits on a deck of every crossing: land beside it and hold still half a second so it climbs on your back; its home then pays double, but lose that frog and the froglet is lost. Pick up from your latest crossing.',
    zh: '在三十处渡口各护送四只青蛙回家，从安静的浅滩到龟沼、缆绳渡船和会下沉的踏脚石。轻点方向跳一次，按住连续跳跃，松开等待。落地时双脚都需要浮台支撑，跳跃无法越过车辆。带条纹的乌龟潜水前会预警；踏脚石上站太久会下沉。每只青蛙须在45秒内到家。每处渡口都有一只小蛙困在某个浮台上：落在它身旁停半秒，它就会爬上背，带它到家奖励翻倍；背着它的青蛙一旦失误，小蛙也就走丢了。可从最新渡口继续。',
  },
  signature: {
    name: { en: 'Froglet escort', zh: '护送小蛙' },
    description: {
      en: 'Wait half a second beside the froglet stranded on a deck to carry it: its home pays double, but lose that frog and it is gone.',
      zh: '在困在浮台上的小蛙身旁停半秒就能背上它：带它到家，那片荷叶的奖励翻倍；背着它的青蛙一旦失误，小蛙也就走丢了。',
    },
  },
  audio: {
    wave: 'triangle',
    pitch: 1.6,
    cues: {
      croak: [
        [170, 120, 0.045, 'square'],
        [205, 140, 0.06, 'square', 0.055],
      ],
      plop: [
        [620, 210, 0.06, 'sine'],
        [980, 1240, 0.03, 'sine', 0.05],
      ],
      splash: [
        [900, 140, 0.16, 'sine'],
        [1500, 420, 0.09, 'triangle', 0.03],
        [320, 80, 0.22, 'sine', 0.12],
      ],
      peep: [
        [1900, 2500, 0.05, 'sine'],
        [2300, 3000, 0.07, 'sine', 0.07],
      ],
      escort: [
        [784, 880, 0.1, 'triangle'],
        [1175, 1320, 0.2, 'triangle', 0.12],
        [2350, 2640, 0.08, 'sine', 0.3],
      ],
      forlorn: [
        [300, 90, 0.08, 'triangle'],
        [660, 330, 0.24, 'sine', 0.1],
        [440, 185, 0.34, 'sine', 0.36],
      ],
    },
  },
  keys: [
    {
      label: { en: 'Hop / hold to repeat; release to wait', zh: '跳跃 / 按住连跳；松开等待' },
      keys: 'Arrows / WASD',
    },
    {
      label: {
        en: 'Adjust in the air; a late tap buffers the next hop',
        zh: '空中微调；落地前轻点可预存下一跳',
      },
      keys: 'Arrows / WASD',
    },
    {
      label: {
        en: 'Froglet escort: land beside the froglet, hold still, then carry it home',
        zh: '护送小蛙：落在小蛙身旁停一下背上它，再带它回家',
      },
      keys: 'Arrows / WASD',
    },
    {
      label: { en: 'Crossing select', zh: '选择渡口' },
      keys: { en: 'Arrows + Space, or tap a crossing', zh: '方向键 + 空格，或点按渡口' },
    },
  ],
  touchControls: [
    ['ArrowLeft', 'Left', '左'],
    ['ArrowRight', 'Right', '右'],
    ['ArrowUp', 'Up', '上'],
    ['ArrowDown', 'Down', '下'],
  ].map(([code, en, zh]) => ({ code, side: 'left', label: { en, zh } })),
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
/** The highest crossing a run has earned: a cleared crossing opens the next one. */
const earnedLevel = (s) => (s.phase === 'won' ? LEVEL_COUNT : s.level + Number(s.transition > 0));
const CROAK_REST = 0.5;
function eventSound(s, was) {
  const happened = (event) => s.events.includes(event);
  if (happened('stray')) return 'forlorn';
  if (s.lives < was.lives)
    return s.lastCause === 'water' || s.lastCause === 'sunk' ? 'splash' : 'hit';
  if (happened('escort')) return 'escort';
  if (s.rescued > was.rescued) return 'coin';
  if (happened('pickup')) return 'peep';
  if (happened('deck')) return 'plop';
  if (s.score > was.score) return 'move';
  return null;
}

export function createGame(env) {
  let s = createRiverState(1),
    unlocked = env.progress ? readUnlocked(env.progress) : 1,
    menu = unlocked > 1 ? { cursor: unlocked } : null,
    lastHop = -CROAK_REST,
    ended = false;

  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createRiverState(menu.cursor);
    lastHop = -CROAK_REST;
    menu = null;
  }
  function finish() {
    ended = true;
    const won = s.phase === 'won';
    env.sound(won ? 'win' : 'lose');
    env.end({
      won,
      score: s.score,
      message: won
        ? env.t(
            'All 120 frogs home across thirty crossings!',
            '三十处渡口的一百二十只青蛙全部到家！',
          )
        : env.t(
            'The crossing needs another try. Wait on grass; watch deck edges, turtle arrows and sinking stones.',
            '再试一次。可在草地等待，留意浮台边缘、乌龟潜水箭头和下沉的踏脚石。',
          ),
    });
  }
  return {
    update(dt, input) {
      if (ended || !Number.isFinite(dt) || dt <= 0) return;
      if (menu) return menuStep(input);
      const was = { lives: s.lives, rescued: s.rescued, score: s.score };
      stepRiver(s, dt, input);
      const hopped = s.events.includes('hop'),
        rested = s.totalTime - lastHop >= CROAK_REST,
        cue = eventSound(s, was) ?? (hopped && rested ? 'croak' : null);
      if (hopped) lastHop = s.totalTime;
      if (cue) env.sound(cue);
      const earned = earnedLevel(s);
      if (earned > unlocked) {
        unlocked = earned;
        if (env.progress) saveUnlocked(env.progress, earned);
      }
      if (s.phase !== 'playing') finish();
    },
    draw: (ctx) => drawRiver(ctx, s, env, menu && { cursor: menu.cursor, unlocked }),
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
