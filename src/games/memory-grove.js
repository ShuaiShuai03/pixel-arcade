import { clamp } from '../shared/utils.js';
import { LEVELS, LEVEL_COUNT } from './memory-grove-levels.js';
import { MENU_COLUMNS, menuTarget } from './memory-grove-menu.js';
import {
  STEP_CAP,
  createLevelState,
  memoryCardOpen,
  nextLevelState,
  stepMemory,
} from './memory-grove-rules.js';
import { drawMemory, drawSelect } from './memory-grove-draw.js';
import { moonStatus, promptLines } from './memory-grove-text.js';
import { BEAM, BEAM_KEY, beamCost, beamRefusal, beamRow } from './memory-grove-moon.js';

export { createLevelState, drawMemory, memoryCardOpen, stepMemory };
export { makeDeck } from './memory-grove-rules.js';
export const meta = {
  id: 'memory-grove',
  name: { en: 'Memory Grove', zh: '记忆森林' },
  genre: 'puzzle',
  players: '1',
  touch: true,
  description: {
    en: 'Restore thirty woodland clearings: match pairs, follow numbered lanterns, find triples, repeat lit echoes, and track the cards the wind swaps. Watch the timing strip, keep your leaves, and pick up where you left off.',
    zh: '修复三十片林间空地：配对、按编号灯笼顺序配对、寻找三张一组、重复亮起的回声顺序，并盯住被风交换的牌。留意计时条，保住叶子，并可从上次进度继续。',
  },
  keys: [
    { label: { en: 'Move focus', zh: '移动焦点' }, keys: 'Arrows / WASD' },
    {
      label: {
        en: 'Turn card / next / skip preview (or tap)',
        zh: '翻牌 / 下一关 / 跳过预览（或点按）',
      },
      keys: 'Space / Enter',
    },
    { label: { en: 'Choose a card or clearing', zh: '选择卡片或空地' }, keys: 'Tap' },
    { label: { en: 'Relaxed mode (no clock)', zh: '休闲模式（不计时）' }, keys: 'T' },
    {
      label: {
        en: 'Moonbeam: light the focused row for one leaf',
        zh: '月光：花一片叶子照亮焦点所在的一行',
      },
      keys: 'M',
    },
  ],
  touchControls: [
    { code: 'ArrowLeft', side: 'left', label: { en: 'Left', zh: '向左' } },
    { code: 'ArrowRight', side: 'left', label: { en: 'Right', zh: '向右' } },
    { code: 'ArrowUp', side: 'left', label: { en: 'Up', zh: '向上' } },
    { code: 'ArrowDown', side: 'left', label: { en: 'Down', zh: '向下' } },
    { code: 'Space', side: 'right', label: { en: 'Turn / Next', zh: '翻牌 / 下一关' } },
    { code: 'KeyT', side: 'right', label: { en: 'Relax', zh: '休闲' } },
    { code: BEAM_KEY, side: 'right', label: { en: 'Beam', zh: '月光' } },
  ],
  signature: {
    name: { en: 'Moonbeam', zh: '月光' },
    description: {
      en: "Press M: one leaf shows the focused row's hidden cards for 1.2 s. Wrong turns cost leaves too, none grow back, and the last leaf is kept.",
      zh: '按 M 花一片叶子，让焦点所在一行的暗牌亮出 1.2 秒。翻错同样掉叶子，叶子不会再长，最后一片叶子会留着。',
    },
  },
  audio: {
    wave: 'sine',
    pitch: 1.1,
    cues: {
      pluckLow: [
        [392, 388, 0.16, 'triangle'],
        [784, 780, 0.06, 'sine'],
      ],
      pluckMid: [
        [494, 490, 0.16, 'triangle'],
        [988, 984, 0.06, 'sine'],
      ],
      pluckHigh: [
        [587, 583, 0.16, 'triangle'],
        [1175, 1170, 0.06, 'sine'],
      ],
      moonbeam: [
        [660, 1320, 0.22, 'sine'],
        [990, 1980, 0.22, 'sine', 0.1],
        [1320, 2640, 0.24, 'sine', 0.2],
        [1980, 2970, 0.3, 'triangle', 0.32],
      ],
      beamDenied: [
        [233, 196, 0.1, 'triangle'],
        [185, 147, 0.14, 'triangle', 0.1],
      ],
      leafFall: [
        [988, 740, 0.12, 'sine'],
        [740, 494, 0.2, 'sine', 0.1],
      ],
      gust: [
        [180, 420, 0.3, 'sine'],
        [420, 240, 0.34, 'sine', 0.24],
        [900, 1400, 0.2, 'triangle', 0.1],
      ],
      hit: [
        [370, 330, 0.16, 'sine'],
        [294, 262, 0.3, 'sine', 0.2],
      ],
      coin: [
        [523, 523, 0.2, 'triangle'],
        [659, 659, 0.2, 'triangle', 0.05],
        [784, 784, 0.26, 'triangle', 0.1],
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
function saveUnlocked(progress, level) {
  try {
    progress.unlock(level);
  } catch {
    // Progress is a convenience: a broken store must not stop the game.
  }
}
/** A JSON copy of the state without the hidden deck and echo answer. */
function publicCopy(s) {
  const copy = structuredClone(s);
  delete copy.deck;
  delete copy.sequence;
  delete copy.rolls;
  return copy;
}

export function createGame(env) {
  let unlocked = env.progress ? readUnlocked(env.progress) : 1,
    s = createLevelState(1, env.random),
    menu = unlocked > 1 ? { cursor: unlocked } : null,
    menuTime = 0,
    ended = false,
    savedFor = 0;

  function finish() {
    ended = true;
    env.end({
      won: s.phase === 'won',
      score: s.score,
      message:
        s.phase === 'won'
          ? env.t('All thirty clearings restored!', '三十片林间空地全部修复！')
          : env.t('The clearing fell asleep. Visit again.', '林间空地睡着了。再来探访一次吧。'),
    });
  }
  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createLevelState(menu.cursor, env.random);
    menu = null;
  }
  function record() {
    // The store keeps LEVEL_COUNT + 1 once the last clearing is done, so a later expansion opens
    // its first new clearing; reading clamps it back into range.
    if (savedFor === s.level) return;
    savedFor = s.level;
    unlocked = Math.max(unlocked, Math.min(LEVEL_COUNT, s.level + 1));
    if (env.progress) saveUnlocked(env.progress, s.level + 1);
  }
  return {
    update(dt, input) {
      if (ended || !Number.isFinite(dt) || dt <= 0) return;
      if (menu) {
        menuTime += Math.min(dt, STEP_CAP);
        return menuStep(input);
      }
      stepMemory(s, dt, input, env.sound);
      if (s.mode === 'level-clear' || s.phase === 'won') record();
      if (s.next) s = nextLevelState(s, env.random);
      if (s.phase !== 'playing') finish();
    },
    draw: (ctx) =>
      menu ? drawSelect(ctx, env, { ...menu, unlocked, time: menuTime }) : drawMemory(ctx, s, env),
    getState: () => {
      const visible = s.deck.map((value, i) => (memoryCardOpen(s, i) >= 0.5 ? value : null)),
        def = LEVELS[s.level - 1],
        prompt = (t) => promptLines(s, t)[0],
        refusal = beamRefusal(s);
      return {
        ...publicCopy(s),
        visible,
        deck: visible.slice(),
        totalLevels: LEVEL_COUNT,
        unlocked,
        columns: def.layout.cols,
        cards: def.layout.cards,
        timing: {
          preview: def.preview,
          show: def.show,
          cue: def.echo?.cue ?? 0,
          gap: def.echo?.gap ?? 0,
        },
        lit: s.echo ? s.echo.lit : -1,
        moonbeam: {
          key: BEAM_KEY,
          seconds: BEAM,
          ready: !menu && !refusal,
          refusal: menu ? 'wait' : refusal,
          cost: beamCost(s),
          row: beamRow(s),
          lit: s.beam ? s.beam.row : -1,
          used: s.beams,
        },
        menu: menu
          ? { cursor: menu.cursor, unlocked, total: LEVEL_COUNT, columns: MENU_COLUMNS }
          : null,
        status: {
          en: `Clearing ${s.level}/${LEVEL_COUNT} ${def.name.en} · ${prompt((en) => en)} · ${moonStatus(s, (en) => en)}`,
          zh: `空地 ${s.level}/${LEVEL_COUNT} ${def.name.zh} · ${prompt((_, zh) => zh)} · ${moonStatus(s, (_, zh) => zh)}`,
        },
      };
    },
  };
}
