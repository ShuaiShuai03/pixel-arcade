// Bilingual wording for results, Focus state and the status line.
import { LEVELS, LEVEL_COUNT } from './neon-snake-levels.js';
import { MOLT, moltState } from './neon-snake-molt.js';

const REASONS = Object.freeze({
  edge: ['Garden edge reached — turn before the border.', '到达花园边缘，请提前转向。'],
  stone: ['A garden obstacle blocked the route.', '花园障碍格挡住了路线。'],
  gate: [
    'The gate was closed — circle until the other gate opens.',
    '闸门关闭，请绕行等待另一闸门开放。',
  ],
  body: ['The body had not cleared that cell.', '身体尚未离开该格。'],
  husk: [
    `The shed husk was still solid — it blocks for ${MOLT.huskMoves} moves.`,
    `蜕下的壳还没消散，它会挡路${MOLT.huskMoves}步。`,
  ],
});

const MOLT_LABELS = Object.freeze({
  ready: [`X MOLT -${MOLT.cost}`, `X 蜕皮 -${MOLT.cost}`],
  used: ['MOLT USED', '蜕皮已用'],
  countdown: ['MOLT: WAIT', '蜕皮：稍候'],
  short: [`MOLT: LEN ${MOLT.minLength}+`, `蜕皮需长度${MOLT.minLength}`],
  poor: [`MOLT: ${MOLT.cost} PTS`, `蜕皮需${MOLT.cost}分`],
  renews: ['MOLT RENEWS', '蜕皮将重置'],
  unused: ['MOLT UNUSED', '蜕皮未用'],
});
const MOLT_STATUS = Object.freeze({
  ready: [`Molt ready (X, -${MOLT.cost})`, `蜕皮可用（X，-${MOLT.cost}）`],
  used: ['Molt used', '蜕皮已用'],
  countdown: ['Molt after the start', '开始后可蜕皮'],
  short: [`Molt needs length ${MOLT.minLength}`, `蜕皮需长度${MOLT.minLength}`],
  poor: [`Molt needs ${MOLT.cost} points`, `蜕皮需${MOLT.cost}分`],
  renews: ['Molt renews', '蜕皮将重置'],
  unused: ['Molt unused', '蜕皮未用'],
});
const NOTICES = Object.freeze({
  hint: [
    `X: MOLT sheds your tail third for ${MOLT.cost} points`,
    `按X蜕皮：花${MOLT.cost}分甩掉尾部三分之一`,
  ],
  molt: [
    `MOLTED -${MOLT.cost} · the husk blocks for ${MOLT.huskMoves} moves`,
    `已蜕皮 -${MOLT.cost} · 蜕壳会挡路${MOLT.huskMoves}步`,
  ],
  used: ['Already molted on this level', '本关已经蜕过皮'],
  short: [
    `Too short to molt: reach length ${MOLT.minLength}`,
    `身体太短：长度达到${MOLT.minLength}才能蜕皮`,
  ],
  poor: [
    `Molting costs ${MOLT.cost} points: eat more fruit first`,
    `蜕皮要花${MOLT.cost}分：先多吃些果实`,
  ],
  countdown: ['Wait for the start before you molt', '开始之后才能蜕皮'],
});

const moltKey = (s) => {
  const state = moltState(s);
  if (state !== 'closed') return state;
  if (s.phase === 'playing') return 'renews';
  return s.molted ? 'used' : 'unused';
};
export function moltLabel(s) {
  if (s.husk) return [`HUSK SOLID ${s.husk.left}`, `蜕壳挡路 ${s.husk.left}`];
  return MOLT_LABELS[moltKey(s)];
}
export const noticeText = (kind) => NOTICES[kind];

/** Message for env.end: the level reached plus either the win line or the cause of the crash. */
export function endMessage(s, env) {
  if (s.phase === 'won')
    return env.t(`All ${LEVEL_COUNT} levels harvested!`, `${LEVEL_COUNT}个关卡全部收获完成！`);
  const [en, zh] = REASONS[s.crash.reason];
  return env.t(`Level ${s.level}: ${en}`, `第${s.level}关：${zh}`);
}

export function focusLabel(s) {
  if (s.betweenGardens) return ['Travel refills', '前往时补满'];
  if (s.focusLocked) return ['Release Focus', '松开专注键'];
  if (s.braking) return ['Focus active', '专注生效中'];
  return s.brake < 0.1 ? ['Charge to 10%', '恢复到10%'] : ['Focus ready', '专注可用'];
}

export function statusText(s, menu) {
  if (menu) {
    const chosen = LEVELS[menu.cursor - 1];
    return {
      en: `Choose a level · ${menu.cursor}/${LEVEL_COUNT} ${chosen.name.en}`,
      zh: `选择关卡 · ${menu.cursor}/${LEVEL_COUNT} ${chosen.name.zh}`,
    };
  }
  const level = LEVELS[s.level - 1],
    focus = focusLabel(s);
  const hint = s.betweenGardens ? ['Enter to travel', '回车前往下一关'] : null,
    molt = s.husk
      ? [`Husk solid for ${s.husk.left}`, `蜕壳还挡路${s.husk.left}步`]
      : MOLT_STATUS[moltKey(s)];
  return {
    en: `${level.name.en} ${s.level}/${LEVEL_COUNT} · ${s.stageFruit}/${level.target} fruit · Length ${s.snake.length} · ${s.calm ? 'Calm' : 'Normal'} pace · ${focus[0]} · ${molt[0]} · ${hint ? hint[0] : level.tip.en}`,
    zh: `${level.name.zh} ${s.level}/${LEVEL_COUNT} · ${s.stageFruit}/${level.target}果实 · 长度${s.snake.length} · ${s.calm ? '舒缓' : '标准'}速度 · ${focus[1]} · ${molt[1]} · ${hint ? hint[1] : level.tip.zh}`,
  };
}
