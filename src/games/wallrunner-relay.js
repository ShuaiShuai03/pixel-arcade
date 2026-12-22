import { clamp } from '../shared/utils.js';
import { COURSES, LEVEL_COUNT, PADS, SPRINGS, getCourse } from './wallrunner-relay-levels.js';
import { MENU_COLUMNS, drawSelect, menuTarget } from './wallrunner-relay-menu.js';
import {
  LIMITS,
  createRunState,
  movementMode,
  padUnder,
  springUnder,
  stepRun,
  wallContact,
} from './wallrunner-relay-step.js';
import { drawRun } from './wallrunner-relay-draw.js';
import { BATON, SPLITS, batonStatus, batonView } from './wallrunner-relay-baton.js';

export { createRunState, getCourse, padUnder, springUnder, stepRun, wallContact };

export const meta = {
  id: 'wallrunner-relay',
  name: { en: 'Wallrunner Relay', zh: '飞檐接力' },
  genre: 'action',
  players: '1',
  touch: true,
  description: {
    en: 'Run the rooftops through thirty courses and touch each beacon. Hold X against a chalk-marked wall to run up it: that spends energy and needs real wall contact. Space jumps, or kicks away from a non-slick wall for a bounded push. Jumping from a coiled SPRING launches you about twice as high. Energy refills only on glowing RELAY pads. You carry a baton: reach the next pad, or the beacon, before the split clock runs out and it is handed off HOT, with 25 spare energy for the next leg and relay points; arrive late and it passes cold with no bonus. Falling or running out of energy costs a life, drops the baton where you last stood and returns you to your last relay pad: touch the baton to pick it up, or run on without it. Pick any unlocked course and continue where you left off.',
    zh: '穿越三十条屋顶赛道，触碰每条赛道的终点信标。贴着白粉笔标记的墙按住X即可沿墙奔跑，这会消耗能量，并且必须真实贴墙。空格跳跃；贴着非湿滑的墙时空格会蹬离墙面，获得有限的反推力。从盘簧弹板上起跳，高度约为平时的两倍。能量只能在发光的接力台上恢复。你带着一根接力棒：在分段计时走完前赶到下一个接力台或信标就是热交接，下一段多出25点备用能量并记接力分；迟到则是冷交接，没有奖励。坠落或能量耗尽会失去一条生命，接力棒掉在你最后站稳的地方，你则回到最近的接力台：碰到接力棒即可捡回，也可以不带它继续跑。可选择任一已解锁赛道，并从上次进度继续。',
  },
  keys: [
    { label: { en: 'Move', zh: '移动' }, keys: 'A D / Left Right' },
    { label: { en: 'Jump; kick away from a wall', zh: '跳跃；贴墙时蹬墙' }, keys: 'Space' },
    { label: { en: 'Hold to run up a chalk wall', zh: '按住沿粉笔墙奔跑' }, keys: 'X' },
    {
      label: { en: 'Course select', zh: '选择赛道' },
      keys: { en: 'Arrows + Space, or tap a course', zh: '方向键 + 空格，或点按赛道' },
    },
    {
      label: {
        en: 'Baton: beat the split to the next pad; touch a dropped baton to pick it up',
        zh: '接力棒：赶在分段时间内到下一个接力台；碰到掉落的接力棒即可捡回',
      },
      keys: { en: 'No key: just run', zh: '无需按键：跑就行' },
    },
  ],
  touchControls: [
    ['ArrowLeft', 'Left', '左', 'left'],
    ['ArrowRight', 'Right', '右', 'left'],
    ['Space', 'Jump / Kick', '跳跃 / 蹬墙', 'right'],
    ['KeyX', 'Wall-run (hold)', '沿墙跑（按住）', 'right'],
  ].map(([code, en, zh, side]) => ({ code, side, label: { en, zh } })),
  signature: {
    name: { en: 'Baton', zh: '接力棒' },
    description: {
      en: 'Beat the split to the next pad and the baton passes hot (+25 spare energy); late is cold, a lost life drops it, touch it to pick it up.',
      zh: '赶在分段时间内到下一个接力台，接力棒热交接（备用能量+25）；迟到变冷，失去生命会掉落，碰到即可捡回。',
    },
  },
  audio: {
    wave: 'square',
    pitch: 1.4,
    cues: {
      sprint: [[1500, 1050, 0.03, 'triangle']],
      handoff: [
        [660, 660, 0.07],
        [880, 880, 0.07, 'square', 0.08],
        [1320, 1320, 0.16, 'square', 0.16],
      ],
      coldpass: [
        [330, 330, 0.1, 'triangle'],
        [311, 296, 0.18, 'triangle', 0.12],
      ],
      clatter: [
        [1900, 900, 0.04],
        [1500, 700, 0.04, 'square', 0.07],
        [1100, 500, 0.06, 'square', 0.15],
      ],
      pickup: [
        [520, 780, 0.06],
        [780, 1040, 0.08, 'square', 0.07],
      ],
      nopass: [[200, 150, 0.12, 'sawtooth']],
      warn: [[1760, 1760, 0.05]],
      relay: [
        [784, 784, 0.08],
        [988, 988, 0.08, 'square', 0.09],
        [1175, 1175, 0.08, 'square', 0.18],
        [1568, 1568, 0.3, 'square', 0.27],
      ],
      shoot: [
        [180, 520, 0.09, 'triangle'],
        [520, 900, 0.12, 'triangle', 0.08],
      ],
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
function saveUnlocked(progress, course) {
  try {
    progress.unlock(course);
  } catch {
    // Progress is a convenience: a broken store must not stop the game.
  }
}
const STATE_NAMES = Object.freeze({
  run: { en: 'WALL-RUN', zh: '沿墙跑' },
  cling: { en: 'CLINGING', zh: '贴墙' },
  air: { en: 'AIRBORNE', zh: '空中' },
  ground: { en: 'RUNNING', zh: '地面' },
  pad: { en: 'RELAYING', zh: '接力补能' },
});
function statusText(s, menu) {
  if (menu)
    return {
      en: `Choose a course · ${menu.cursor}/${LEVEL_COUNT} ${COURSES[menu.cursor - 1].name.en}`,
      zh: `选择赛道 · ${menu.cursor}/${LEVEL_COUNT} ${COURSES[menu.cursor - 1].name.zh}`,
    };
  const mode = STATE_NAMES[movementMode(s)],
    baton = batonStatus(s);
  return {
    en: `Course ${s.course}/${LEVEL_COUNT} · Energy ${Math.ceil(s.energy)} · Lives ${s.lives} · ${mode.en} · ${baton.en}`,
    zh: `赛道${s.course}/${LEVEL_COUNT} · 能量${Math.ceil(s.energy)} · 生命${s.lives} · ${mode.zh} · ${baton.zh}`,
  };
}
const totalScore = (s) => s.score + s.relay.points;
const LOUD_CUES = ['handoff', 'coldpass', 'pickup', 'nopass', 'clatter'];
const SOFT_CUES = ['warn', 'sprint'];
const EVENT_SOUNDS = { spring: 'shoot', jump: 'move', kick: 'move', pad: 'coin' };
function frameSound(s, before) {
  if (s.lives < before.lives) return 'hit';
  if (s.course > before.course) return s.relay.last?.perfect ? 'relay' : 'coin';
  return (
    LOUD_CUES.find((name) => s.cues.includes(name)) ||
    EVENT_SOUNDS[s.event] ||
    SOFT_CUES.find((name) => s.cues.includes(name)) ||
    ''
  );
}

const END_TEXT = Object.freeze({
  won: Object.freeze([
    'The relay is complete! All thirty courses cleared.',
    '接力完成！三十条赛道全部通关。',
  ]),
  energy: Object.freeze([
    'The energy reserve ran out. Refill at relay pads.',
    '能量耗尽了。请在接力台补充能量。',
  ]),
  fall: Object.freeze(['You fell between the rooftops.', '你从屋顶间坠落了。']),
});
/** The closing line for a finished run: a win, or the reason the last life was lost. */
export function endMessage(t, s) {
  const reason = s.phase === 'won' ? 'won' : s.cause === 'energy' ? 'energy' : 'fall';
  return t(...END_TEXT[reason]);
}

export function createGame(env) {
  let s = createRunState(1),
    unlocked = env.progress ? readUnlocked(env.progress) : 1,
    menu = unlocked > 1 ? { cursor: unlocked } : null,
    ended = false;

  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createRunState(menu.cursor);
    menu = null;
  }
  function finishRun() {
    ended = true;
    const won = s.phase === 'won';
    env.sound(won ? 'win' : 'lose');
    env.end({
      won,
      score: totalScore(s),
      message: won
        ? env.t(
            'The relay is complete! All thirty courses cleared.',
            '接力完成！三十条赛道全部通关。',
          )
        : env.t(
            s.cause === 'energy'
              ? 'The energy reserve ran out. Refill at relay pads.'
              : 'You fell between the rooftops.',
            s.cause === 'energy' ? '能量耗尽了。请在接力台补充能量。' : '你从屋顶间坠落了。',
          ),
    });
  }
  return {
    update(dt, input) {
      if (ended || !Number.isFinite(dt) || dt <= 0) return;
      if (menu) return menuStep(input);
      const course = s.course,
        before = { course, lives: s.lives };
      stepRun(s, dt, input);
      const sound = frameSound(s, before);
      if (sound) env.sound(sound);
      if (s.phase === 'won' && s.relay.last?.perfect) env.sound('relay');
      if (s.course > course) {
        unlocked = Math.max(unlocked, s.course);
        if (env.progress) saveUnlocked(env.progress, s.course);
      }
      // A finished campaign stores one past the last course, so courses added later open for it.
      if (s.phase === 'won' && env.progress) saveUnlocked(env.progress, LEVEL_COUNT + 1);
      if (s.phase !== 'playing') finishRun();
    },
    draw(ctx) {
      if (menu) drawSelect(ctx, env, { cursor: menu.cursor, unlocked });
      else drawRun(ctx, s, env);
    },
    getState() {
      const c = COURSES[s.course - 1],
        p = s.player;
      return {
        ...structuredClone(s),
        score: totalScore(s),
        baseScore: s.score,
        batonView: batonView(s),
        splits: [...SPLITS[s.course - 1]],
        relayRules: BATON,
        courseName: c.name,
        tip: c.tip,
        solids: structuredClone(c.solids),
        pads: structuredClone(PADS[s.course - 1]),
        springs: structuredClone(SPRINGS[s.course - 1]),
        onSpring: Boolean(springUnder(s)),
        goal: { ...c.goal },
        mode: movementMode(s),
        onPad: Boolean(padUnder(s)),
        wallContact: wallContact(p, c.solids),
        totalLevels: LEVEL_COUNT,
        unlocked,
        menu: menu
          ? { cursor: menu.cursor, unlocked, total: LEVEL_COUNT, columns: MENU_COLUMNS }
          : null,
        limits: LIMITS,
        status: statusText(s, menu),
      };
    },
  };
}
