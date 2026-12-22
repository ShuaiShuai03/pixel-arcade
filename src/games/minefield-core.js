import { splitCells } from './minefield-field.js';
import { cellName } from './minefield-solver.js';

export const CORE_BONUS = 50;

export const coreGroups = (s, index) =>
  splitCells(index, s.width, s.height, s.cross).map((group) => group.filter((n) => s.mask[n]));

const hidden = (s, group) => group.filter((n) => !s.revealed[n] && !s.verified[n]).length;

export function coreRefusal(s, index) {
  if (s.phase !== 'playing' || s.betweenStages) return 'closed';
  if (!s.field) return 'unopened';
  if (s.cores <= 0) return 'empty';
  if (s.flags[index]) return 'flag';
  if (!s.revealed[index]) return 'covered';
  if (s.samples[index]) return 'sampled';
  if (s.field.numbers[index] === 0) return 'zero';
  const [first, second] = coreGroups(s, index);
  if (!hidden(s, first) || !hidden(s, second)) return 'onesided';
  return null;
}

export const coreReady = (s) => coreRefusal(s, s.cursor) === null;

const REFUSALS = Object.freeze({
  unopened: [
    'A core sample needs a revealed number. Open a tile first.',
    '岩芯取样需要已揭开的数字，请先揭开一格。',
  ],
  empty: [
    'No core samples left on this field. H still explains deductions for free.',
    '本处的岩芯取样已用完，H仍可免费解释推理。',
  ],
  flag: [
    'A flag is in the way: core samples only read revealed numbers.',
    '这里插着旗：岩芯取样只能读取已揭开的数字。',
  ],
  covered: [
    'Covered ground: take the core sample on a revealed number.',
    '这格还没揭开：请对已揭开的数字取样。',
  ],
  sampled: ['This clue is already split. Core sample saved.', '这条线索已经拆分过，保留取样次数。'],
  zero: [
    'A blank tile has nothing to split. Core sample saved.',
    '空白格没有可拆分的雷数，保留取样次数。',
  ],
  onesided: [
    'All hidden ground here lies on one side, so a core adds nothing. Sample saved.',
    '这里未知的地块都在同一侧，取样得不到新信息，保留次数。',
  ],
});

export function coreAction(s, env) {
  const index = s.cursor,
    refusal = coreRefusal(s, index);
  if (refusal === 'closed') return;
  if (refusal) {
    const [en, zh] = REFUSALS[refusal];
    s.notice = { en, zh };
    env.sound('thunk');
    return;
  }
  const [first, second] = coreGroups(s, index).map(
      (group) => group.filter((n) => s.field.mines[n]).length,
    ),
    name = cellName(index, s.width),
    cross = s.cross[index];
  s.cores--;
  s.samples[index] = [first, second];
  s.inspect = index;
  s.hint = null;
  s.notice = cross
    ? {
        en: `${name} cross core: ${first} along its row, ${second} along its column. ${s.cores} of ${s.coreMax} samples left.`,
        zh: `${name}十字岩芯：横向${first}雷，纵向${second}雷。取样剩${s.cores}/${s.coreMax}次。`,
      }
    : {
        en: `${name} core: ${first} on its sides, ${second} on its corners. ${s.cores} of ${s.coreMax} samples left.`,
        zh: `${name}岩芯：正向${first}雷，斜角${second}雷。取样剩${s.cores}/${s.coreMax}次。`,
      };
  env.sound('core');
}

export function coreSummary(s, index) {
  const sample = s.samples[index];
  if (!sample) return { en: '', zh: '' };
  return s.cross[index]
    ? {
        en: ` Core: row ${sample[0]}, column ${sample[1]}.`,
        zh: `岩芯：横${sample[0]}纵${sample[1]}。`,
      }
    : {
        en: ` Core: sides ${sample[0]}, corners ${sample[1]}.`,
        zh: `岩芯：正${sample[0]}斜${sample[1]}。`,
      };
}
