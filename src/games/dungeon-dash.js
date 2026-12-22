import { clamp } from '../shared/utils.js';
import { LEVELS, LEVEL_COUNT, buildLevel } from './dungeon-dash-levels.js';
import { MENU_COLUMNS, menuTarget } from './dungeon-dash-menu.js';
import { createDungeonState, stepDungeon } from './dungeon-dash-rules.js';
import { drawDungeon, objective } from './dungeon-dash-draw.js';
import { weaponSegment } from './dungeon-dash-world.js';
import {
  SET_KEY_CODE,
  baitCount,
  guardingCount,
  keyNote,
  keySpot,
  luredCount,
  stoneCount,
} from './dungeon-dash-key.js';

export { LEVELS, LEVEL_COUNT, buildLevel, createDungeonState, stepDungeon, weaponSegment };
export const meta = {
  id: 'dungeon-dash',
  name: { en: 'Dungeon Dash', zh: '地牢冲刺' },
  genre: 'action',
  players: '1',
  touch: true,
  description: {
    en: 'Clear thirty chambers, from a quiet hall to the Powder Vault. Hold the sword button to sweep, read enemy windups and spike warnings, pull levers, lift the key and reach the exit. Strike a powder keg and step back: its blast breaks cracked walls and foes, and hurts you too. Press Q to set the key down: guards and the warden that see it break off to stand guard over it until you come near, and statues you have not hurt turn back to stone, until you walk onto it and lift it again. Pick a cleared chamber from the select screen.',
    zh: '清理三十座密室，从安静的大厅一直到火药宝库。按住攻击键挥剑，观察敌人蓄力和尖刺警告，拉动拉杆，取得钥匙并抵达出口。用剑点燃火药桶后快退开：爆炸能炸开裂墙和敌人，也会伤到你。按Q可把钥匙放在脚边：看见它的守卫和守卫长会转去看守钥匙，直到你靠近；还没受伤的雕像会变回石头；走上去即可重新拿起它。可在选择界面重玩已通关的密室。',
  },
  keys: [
    { label: { en: 'Move / face', zh: '移动 / 朝向' }, keys: 'WASD / Arrows' },
    { label: { en: 'Hold to swing', zh: '按住挥剑' }, keys: 'Space / J' },
    { label: { en: 'Dodge step', zh: '闪步' }, keys: 'K / Shift' },
    { label: { en: 'Use lever / cache / shrine', zh: '拉杆 / 补给 / 神龛' }, keys: 'E / Enter' },
    { label: { en: 'Drink flask', zh: '饮用药水' }, keys: 'H / X' },
    { label: { en: 'Set the key down', zh: '放下钥匙' }, keys: 'Q' },
    {
      label: { en: 'Chamber select', zh: '选择密室' },
      keys: { en: 'Arrows + Space, or tap', zh: '方向键 + 空格，或点按' },
    },
  ],
  touchControls: [
    { code: 'ArrowLeft', side: 'left', label: { en: 'Left', zh: '左' } },
    { code: 'ArrowRight', side: 'left', label: { en: 'Right', zh: '右' } },
    { code: 'ArrowUp', side: 'left', label: { en: 'Up', zh: '上' } },
    { code: 'ArrowDown', side: 'left', label: { en: 'Down', zh: '下' } },
    { code: 'Space', side: 'right', label: { en: 'Sword', zh: '挥剑' } },
    { code: 'KeyK', side: 'right', label: { en: 'Dodge', zh: '闪步' } },
    { code: 'KeyE', side: 'right', label: { en: 'Use', zh: '使用' } },
    { code: 'KeyH', side: 'right', label: { en: 'Heal', zh: '喝药' } },
    { code: SET_KEY_CODE, side: 'right', label: { en: 'Key', zh: '钥匙' } },
  ],
  audio: {
    wave: 'square',
    pitch: 0.5,
    cues: {
      keyDown: [
        [1245, 932, 0.05, 'triangle'],
        [784, 587, 0.11, 'triangle', 0.06],
      ],
      keyUp: [
        [1568, 2093, 0.05, 'triangle'],
        [2637, 3136, 0.14, 'triangle', 0.06],
      ],
      stoneWake: [
        [1568, 2093, 0.05, 'triangle'],
        [58, 96, 0.2, 'sawtooth', 0.05],
        [74, 150, 0.18, 'sawtooth', 0.22],
        [120, 240, 0.12, 'square', 0.4],
      ],
      stoneSet: [
        [150, 74, 0.3, 'sawtooth'],
        [96, 48, 0.4, 'sawtooth', 0.26],
        [52, 36, 0.3, 'square', 0.62],
      ],
      keyRefuse: [
        [196, 147, 0.07],
        [147, 110, 0.11, 'square', 0.08],
      ],
      spikeSnap: [
        [2400, 900, 0.03, 'sawtooth'],
        [320, 90, 0.08, 'square', 0.02],
      ],
      gateRumble: [
        [72, 48, 0.34, 'sawtooth'],
        [54, 40, 0.4, 'sawtooth', 0.22],
        [988, 1319, 0.06, 'triangle', 0.6],
      ],
      drone: [
        [55, 52, 0.5, 'sine'],
        [82.5, 80, 0.36, 'triangle', 0.12],
      ],
      hit: [
        [150, 52, 0.13],
        [70, 38, 0.16, 'sawtooth', 0.03],
      ],
      shoot: [[620, 150, 0.07, 'sawtooth']],
    },
  },
  signature: {
    name: { en: 'Set the key down', zh: '放下钥匙' },
    description: {
      en: 'Q sets the key down as bait: guards gather to guard it and unhurt statues turn to stone until you walk back onto it to open the exit.',
      zh: '按Q放下钥匙当诱饵：守卫会聚过去看守它，未受伤的雕像变回石头；要开出口，得走回去把它拿起来。',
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
      en: `Choose a chamber · ${menu.cursor}/${LEVEL_COUNT} ${LEVELS[menu.cursor - 1].name.en}`,
      zh: `选择密室 · ${menu.cursor}/${LEVEL_COUNT} ${LEVELS[menu.cursor - 1].name.zh}`,
    };
  const name = LEVELS[s.level - 1].name,
    task = objective(s),
    note = keyNote(s);
  return {
    en: `${name.en} ${s.level}/${LEVEL_COUNT} · ${s.health} ${s.health === 1 ? 'heart' : 'hearts'} · ${s.flasks} ${s.flasks === 1 ? 'flask' : 'flasks'} · ${task.en} · ${note.en}`,
    zh: `${name.zh} ${s.level}/${LEVEL_COUNT} · ${s.health}颗心 · ${s.flasks}瓶药水 · ${task.zh} · ${note.zh}`,
  };
}

export function createGame(env) {
  let s = createDungeonState(1),
    unlocked = env.progress ? readUnlocked(env.progress) : 1,
    menu = unlocked > 1 ? { cursor: unlocked } : null;

  function menuStep(input) {
    const target = menuTarget(input, menu.cursor, unlocked);
    menu = { cursor: target.cursor };
    if (target.denied) env.sound('hit');
    else if (target.moved) env.sound('move');
    if (!target.start) return;
    s = createDungeonState(menu.cursor);
    menu = null;
  }
  return {
    update(dt, input) {
      if (s.phase !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
      if (menu) return menuStep(input);
      const before = s.level;
      stepDungeon(s, dt, input, env);
      if (s.level > before) {
        unlocked = Math.max(unlocked, s.level);
        if (env.progress) saveUnlocked(env.progress, s.level);
      }
    },
    draw: (ctx) => drawDungeon(ctx, s, env, menu && { cursor: menu.cursor, unlocked }),
    getState: () => ({
      ...structuredClone(s),
      totalLevels: LEVEL_COUNT,
      unlocked,
      keySpot: keySpot(s),
      stoneStatues: stoneCount(s),
      baitable: s.hasKey && keySpot(s) === 'ok' ? baitCount(s) : 0,
      lured: luredCount(s),
      guarding: guardingCount(s),
      menu: menu
        ? { cursor: menu.cursor, unlocked, total: LEVEL_COUNT, columns: MENU_COLUMNS }
        : null,
      status: statusText(s, menu),
    }),
  };
}
