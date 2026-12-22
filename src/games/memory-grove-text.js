// Memory Grove wording: the one-line prompt, and line breaking for long tips.
import { LEVELS } from './memory-grove-levels.js';
import { beamCost, beamRefusal, beamRow } from './memory-grove-moon.js';

const WIDE_GLYPH = /[　-〿一-鿿＀-￯]/;
const glyphWidth = (ch, size) => (WIDE_GLYPH.test(ch) ? size : size * 0.62);

/** Greedy line breaking by monospace advance width; Latin text breaks at spaces. */
export function wrapText(text, size, maxWidth) {
  const lines = [];
  let line = '',
    width = 0,
    lastSpace = -1;
  for (const ch of text) {
    const w = glyphWidth(ch, size);
    if (width + w > maxWidth && line) {
      const cut = lastSpace > 0 ? lastSpace : line.length;
      lines.push(line.slice(0, cut));
      line = line.slice(cut).trimStart();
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

const FEEDBACK = Object.freeze({
  order: ['A later pair: follow the numbered list', '这组在后面：请按编号列表配对'],
  mismatch: ['Different symbols: remember their places', '图案不同：记住它们的位置'],
  'echo-slip': ['Wrong card: the cues will play again', '翻错了：提示会重新播放'],
  'echo-ok': ['Right card! Keep the order going', '翻对了！继续按顺序'],
  match: ['Match! Well remembered', '配对成功！记得真准'],
  already: ['Choose another card', '请选择另一张牌'],
  relaxed: ['RELAXED: no clock, leaves still count', '休闲模式：不计时，叶子仍然有效'],
  timed: ['TIMED: the clock runs between turns', '计时模式：翻牌之间计时'],
  'no-clock': ['This clearing has no clock', '这片空地没有计时'],
  gust: ['WIND! Two hidden cards trade places', '起风了！两张暗牌交换了位置'],
});
const HINT = Object.freeze({
  pairs: ['Turn two cards with the same symbol', '翻开两张相同图案的牌'],
  route: [
    'Match the symbol marked NEXT, then the one after',
    '先配对标有“下一个”的图案，再依次继续',
  ],
  triples: ['Turn three cards with the same symbol', '翻开三张相同图案的牌'],
});

const MOON_NOTES = Object.freeze({
  'lit-pairs': ['this row shows its hidden cards', '这一行的暗牌现出图案'],
  'lit-triples': ['this row shows its hidden cards', '这一行的暗牌现出图案'],
  'lit-route': ['this row shows, tagged with lantern numbers', '这一行现出图案和灯笼编号'],
  'lit-echo': ['cue cards in this row show their numbers', '这一行的提示牌现出顺序编号'],
  'lit-none': ['no cue card is in this row', '这一行没有提示牌'],
  'deny-wait': ['wait until the cards are still', '等牌停稳再用'],
  'deny-leaf': ['the last leaf cannot be spent', '最后一片叶子不能花'],
  'deny-row': ['no hidden card is in this row', '这一行没有暗牌'],
});
function moonNote(s, t) {
  const [en, zh] = MOON_NOTES[s.beamNote];
  if (s.beamNote.startsWith('deny')) return t(`MOONBEAM: ${en}`, `月光：${zh}`);
  return s.lives === null
    ? t(`MOONBEAM (free here): ${en}`, `月光（此处免费）：${zh}`)
    : t(`MOONBEAM (-1 leaf): ${en}`, `月光（-1 叶）：${zh}`);
}
function moonHint(s, t) {
  const cue = s.rule === 'echo',
    en = cue ? "shows this row's cue numbers" : 'lights this row',
    zh = cue ? '现出这一行的提示编号' : '照亮这一行';
  return beamCost(s)
    ? t(`M or Beam: a moonbeam ${en} for one leaf`, `M 键或“月光”：花一片叶子，${zh}`)
    : t(`M or Beam: a moonbeam ${en} (free here)`, `M 键或“月光”：${zh}（此处免费）`);
}
export function moonStatus(s, t) {
  if (s.phase !== 'playing' || s.mode === 'level-clear') return t('Moonbeam resting', '月光歇息');
  if (s.mode === 'beam' && s.beam)
    return t(`Moonbeam on row ${s.beam.row + 1}`, `月光照着第 ${s.beam.row + 1} 行`);
  const why = beamRefusal(s);
  if (why === 'wait') return t('Moonbeam waits for still cards', '月光等牌停稳');
  if (why === 'leaf') return t('Moonbeam unavailable: last leaf', '月光不可用：只剩最后一片叶子');
  if (why === 'row')
    return t(
      `Moonbeam: no hidden card in row ${beamRow(s) + 1}`,
      `月光：第 ${beamRow(s) + 1} 行没有暗牌`,
    );
  return beamCost(s)
    ? t(
        `Moonbeam ready: M spends 1 of ${s.lives} leaves`,
        `月光可用：按 M 花掉 ${s.lives} 片叶子中的 1 片`,
      )
    : t('Moonbeam ready: M is free here', '月光可用：按 M，此处免费');
}

function mainPrompt(s, t) {
  if (s.phase === 'won') return t('THE GROVE IS RESTORED', '森林已经修复');
  if (s.phase === 'lost') return t('THE GROVE SLEEPS: VISIT AGAIN', '森林睡着了：重新探访');
  if (s.mode === 'level-clear')
    return t('CLEARING RESTORED: NEXT WHEN READY', '空地已修复：准备好后继续');
  if (s.beamNoteTime > 0 && MOON_NOTES[s.beamNote]) return moonNote(s, t);
  if (s.mode === 'preview')
    return t('Study the cards: Space or a tap skips', '记住这些牌：空格键或点按跳过');
  if (s.mode === 'listen') return t('Get ready to watch the cues', '准备观看提示');
  if (s.mode === 'cue-on' || s.mode === 'cue-gap')
    return t(
      `WATCH cue ${s.echo.step + 1} of ${s.echo.length}`,
      `观看第 ${s.echo.step + 1} / ${s.echo.length} 个提示`,
    );
  const note = FEEDBACK[s.feedback];
  if (s.feedbackTime > 0 && note) return t(...note);
  if (s.feedback === 'welcome' && s.feedbackTime > 0) {
    const { tip } = LEVELS[s.level - 1];
    return t(tip.en, tip.zh);
  }
  if (s.mode !== 'ready') return t('Remember the symbols: clock paused', '记住这些图案：计时暂停');
  return null;
}
function idlePrompt(s, t) {
  if (s.rule === 'echo')
    return t(
      `REPEAT ${s.echo.input + 1} of ${s.echo.length}`,
      `重复第 ${s.echo.input + 1} / ${s.echo.length} 个`,
    );
  return t(...HINT[s.rule]);
}
export function promptLines(s, t) {
  const main = mainPrompt(s, t);
  if (main !== null) return [main];
  return s.beamHint && !beamRefusal(s) ? [idlePrompt(s, t), moonHint(s, t)] : [idlePrompt(s, t)];
}
/** The single line shown under the board for the current moment. */
export const promptText = (s, t) => promptLines(s, t).join(' · ');
