// Player-facing text: the canvas cue, the host status line and tip wrapping.
import { LEVELS, LEVEL_COUNT } from './river-hop-levels.js';
import { frogletContact } from './river-hop-step.js';
import { frogletAway } from './river-hop-froglet.js';

const WIDE_GLYPH = /[　-〿一-鿿＀-￯]/;
const glyphWidth = (ch, size) => (WIDE_GLYPH.test(ch) ? size : size * 0.62);
/** Greedy line breaking by the monospace advance width; Latin text breaks at spaces. */
export function wrapText(text, size, maxWidth) {
  const lines = [];
  let line = '',
    width = 0,
    lastSpace = -1;
  for (const ch of text) {
    const w = glyphWidth(ch, size);
    if (width + w > maxWidth && line) {
      if (lastSpace > 0) {
        lines.push(line.slice(0, lastSpace));
        line = line.slice(lastSpace + 1);
      } else {
        lines.push(line);
        line = '';
      }
      width = [...line].reduce((sum, c) => sum + glyphWidth(c, size), 0);
      lastSpace = -1;
    }
    if (ch === ' ') lastSpace = line.length;
    line += ch;
    width += w;
  }
  if (line) lines.push(line);
  return lines;
}
export function riverPrompt(s) {
  if (s.transition > 0)
    return {
      en: 'Four frogs safe. Preparing the next crossing.',
      zh: '四只青蛙已到家，正在准备下一渡口。',
    };
  if (s.spawnDelay > 0 || s.needsRelease)
    return {
      en: 'Release direction keys to ready the next frog.',
      zh: '请松开方向键，准备下一只青蛙。',
    };
  if (s.feedback?.type === 'edge')
    return {
      en: 'At the edge: hop inward. Other directions remain available.',
      zh: '已到边界：请向内跳跃，其他方向仍然可用。',
    };
  if (s.feedback?.type === 'occupied')
    return {
      en: 'Filled pad: wait for a deck below, hop Down, then choose a free home.',
      zh: '荷叶已住满：等待下方浮台，向下跳回河面，再选择空家园。',
    };
  return LEVELS[s.level - 1].tip;
}
export function riverCue(s) {
  if (s.transition > 0) return { en: 'FOUR SAFE', zh: '四只青蛙已到家' };
  if (s.spawnDelay > 0) {
    if (s.frog.pose === 'rescued') return { en: 'HOME! RELEASE KEYS', zh: '到家了！请松开方向键' };
    return s.lastCause === 'water'
      ? { en: 'SPLASH · RELEASE', zh: '落水 · 请松开方向键' }
      : s.lastCause === 'sunk'
        ? { en: 'STONE SANK · RELEASE', zh: '石头沉了 · 请松开方向键' }
        : s.lastCause === 'traffic'
          ? { en: 'TRAFFIC · RELEASE', zh: '撞车 · 请松开方向键' }
          : { en: 'TIME UP · RELEASE', zh: '超时 · 请松开方向键' };
  }
  if (s.needsRelease) return { en: 'RELEASE DIRECTIONS', zh: '请松开方向键' };
  if (s.feedback?.type === 'edge') return { en: 'EDGE · HOP INWARD', zh: '边界 · 向内跳跃' };
  if (s.feedback?.type === 'occupied')
    return { en: 'FILLED · SAFE TO LEAVE', zh: '已住满 · 可安全离开' };
  return LEVELS[s.level - 1].cue;
}

const DECK_NAMES = Object.freeze({
  logs: { en: 'LOG', zh: '木头' },
  turtles: { en: 'TURTLES', zh: '乌龟' },
  ferry: { en: 'FERRY', zh: '渡船' },
  stones: { en: 'STONE', zh: '踏脚石' },
});
export function escortCue(s) {
  const q = s.froglet;
  if (!q) return null;
  if (q.state === 'riding')
    return { tone: 'riding', en: 'FROGLET ABOARD · HOME PAYS ×2', zh: '小蛙在背上 · 到家奖励×2' };
  if (q.state === 'home')
    return { tone: 'home', en: `FROGLET HOME! +${q.bonus}`, zh: `小蛙到家！+${q.bonus}` };
  if (q.state === 'lost')
    return { tone: 'lost', en: 'FROGLET LOST THIS CROSSING', zh: '这处渡口的小蛙走丢了' };
  if (!q.afloat)
    return { tone: 'waiting', en: 'FROGLET IS SWIMMING · WAIT', zh: '小蛙在踩水 · 等它上来' };
  if (frogletAway(q))
    return {
      tone: 'waiting',
      en: 'FROGLET DRIFTED OFF · IT RETURNS',
      zh: '小蛙漂出画面 · 它会漂回来',
    };
  const contact = frogletContact(s);
  if (contact?.reach)
    return { tone: 'near', en: 'HOLD STILL · FROGLET CLIMBS ON', zh: '别动 · 小蛙正在爬上背' };
  if (contact)
    return contact.dx > 0
      ? { tone: 'near', en: 'SIDESTEP RIGHT → TO THE FROGLET', zh: '向右挪一步 → 靠近小蛙' }
      : { tone: 'near', en: 'SIDESTEP LEFT ← TO THE FROGLET', zh: '向左挪一步 ← 靠近小蛙' };
  if (s.escortLesson)
    return {
      tone: 'lesson',
      en: 'WAIT BY THE FROGLET · HOME ×2',
      zh: '到小蛙身旁等它上背 · 到家×2',
    };
  const deck = DECK_NAMES[q.kind] ?? DECK_NAMES.logs;
  return { tone: 'waiting', en: `FROGLET ON THE ${deck.en}`, zh: `小蛙在${deck.zh}上` };
}
export function escortStatus(s) {
  const q = s.froglet;
  if (!q) return { en: 'No froglet here', zh: '这里没有小蛙' };
  if (q.state === 'riding')
    return {
      en: 'Froglet aboard: its home pays double; lose this frog and it is lost',
      zh: '小蛙在背上：带它到家奖励翻倍；这只青蛙失误它就走丢',
    };
  if (q.state === 'home')
    return { en: `Froglet home: +${q.bonus} escort bonus`, zh: `小蛙已到家：护送奖励 +${q.bonus}` };
  if (q.state === 'lost')
    return { en: 'Froglet lost for this crossing', zh: '这处渡口的小蛙已走丢' };
  if (!q.afloat)
    return {
      en: 'Froglet is treading water until its deck comes back up',
      zh: '小蛙正在踩水，等它的浮台重新浮起',
    };
  if (frogletAway(q))
    return {
      en: 'Froglet has drifted off the screen: its deck comes back round',
      zh: '小蛙漂出了画面：它的浮台会再漂回来',
    };
  if (frogletContact(s)?.reach)
    return {
      en: 'Hold still: the froglet is climbing onto your back',
      zh: '别动：小蛙正在爬上你的背',
    };
  const deck = DECK_NAMES[q.kind] ?? DECK_NAMES.logs;
  return {
    en: `Froglet waiting on the ${deck.en.toLowerCase()}: land beside it and hold still half a second to carry it; its home pays double`,
    zh: `小蛙在${deck.zh}上等着：落在它身旁停半秒就能背上它，带它到家奖励翻倍`,
  };
}

const seconds = (s) => Math.ceil(Math.max(0, s.timeLeft));
/** The host status line: detailed lessons live here so the canvas stays uncluttered. */
export function statusText(s, menu) {
  if (menu) {
    const { name } = LEVELS[menu.cursor - 1];
    return {
      en: `Choose a crossing · ${menu.cursor}/${LEVEL_COUNT} ${name.en}`,
      zh: `选择渡口 · ${menu.cursor}/${LEVEL_COUNT} ${name.zh}`,
    };
  }
  const prompt = riverPrompt(s),
    escort = escortStatus(s);
  return {
    en: `Crossing ${s.level}/${LEVEL_COUNT} · Homes ${s.homes.length}/4 · ${s.lives} frogs · ${seconds(s)}s · ${escort.en} · ${prompt.en}`,
    zh: `渡口 ${s.level}/${LEVEL_COUNT} · 家园 ${s.homes.length}/4 · ${s.lives}只青蛙 · ${seconds(s)}秒 · ${escort.zh} · ${prompt.zh}`,
  };
}
