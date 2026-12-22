import { clamp } from '../shared/utils.js';
export const HANG_KEY = 'KeyC',
  HANG_FLOOR = 40,
  HANG_SHARE = 0.5,
  HANG_INSET = 8,
  HUNG_GLOW = 34,
  HUNG_REACH = 0.6,
  REFUSE_LIFE = 1.4,
  REFUSE_GAP = 0.4;
export const HANG_REASONS = {
  hung: {
    en: 'YOUR LAMP ALREADY HANGS · ONE HOOK A SECTION',
    zh: '灯已挂好 · 每段只有一个挂钩',
    short: { en: 'lamp already hung', zh: '灯已挂好' },
  },
  spent: {
    en: "HOOK SPENT · THE NEXT SECTION'S BRAZIER RETURNS IT",
    zh: '挂钩已用 · 到下一段的火盆才归还',
    short: { en: 'spent', zh: '已用' },
  },
  rail: {
    en: 'NO HOOK ON A RAIL · STAND ON STILL STONE',
    zh: '扶轨上挂不了灯 · 先站到静止石台',
    short: { en: 'not on a rail', zh: '扶轨上不行' },
  },
  air: {
    en: 'NO HOOK IN THE AIR · STAND ON STILL STONE',
    zh: '空中挂不了灯 · 先站到静止石台',
    short: { en: 'land first', zh: '先落地' },
  },
  deck: {
    en: 'A SWAYING DECK CANNOT HOLD THE HOOK',
    zh: '摆动的石台挂不住灯',
    short: { en: 'not on a swaying deck', zh: '摆动石台不行' },
  },
  brazier: {
    en: 'A BRAZIER ALREADY HOLDS YOUR PLACE',
    zh: '已有火盆为你守位',
    short: { en: 'a brazier holds your place', zh: '已有火盆守位' },
  },
  low: {
    en: `TOO LITTLE OIL TO SHARE · NEED ${HANG_FLOOR}`,
    zh: `灯油太少，分不出一半 · 至少${HANG_FLOOR}`,
    short: { en: `needs ${HANG_FLOOR} oil`, zh: `需灯油${HANG_FLOOR}` },
  },
  moving: {
    en: 'STAND STILL TO HANG THE LAMP',
    zh: '先停稳再挂灯',
    short: { en: 'stand still', zh: '先停稳' },
  },
};
export const sectionOf = (id) => Math.min(3, 1 + Math.floor(id / 6));
export const anchorOf = (s) =>
  s.hung && s.hung.ledge > s.checkpoint ? s.hung.ledge : s.checkpoint;
export const hungHere = (s) => (s.hung && s.hung.ledge === anchorOf(s) ? s.hung : null);
export function hangBlock(s, ledge, rest) {
  if (s.respawn > 0) return 'away';
  if (!s.hookReady) return s.hung ? 'hung' : 'spent';
  if (s.player.grip !== null) return 'rail';
  if (!ledge) return 'air';
  if (ledge.moving) return 'deck';
  if (ledge.shrine || ledge.id <= s.checkpoint) return 'brazier';
  if (s.light < HANG_FLOOR) return 'low';
  if (!rest) return 'moving';
  return null;
}
export const hangOffered = (s, ledge, rest) => {
  const block = hangBlock(s, ledge, rest);
  return block === null || block === 'moving';
};
export function hangLantern(s, ledge) {
  const p = s.player,
    fuel = s.light * HANG_SHARE;
  s.light -= fuel;
  s.hung = {
    ledge: ledge.id,
    x: clamp(p.x + p.w / 2, ledge.x + HANG_INSET, ledge.x + ledge.w - HANG_INSET),
    fuel,
  };
  s.hookReady = false;
  s.hookSection = sectionOf(s.checkpoint);
  s.hangs++;
  s.feedback = { type: 'hang', life: 1.2 };
}
export function refuseHang(s, reason) {
  if (s.feedback?.type === 'refuse' && s.feedback.life > REFUSE_LIFE - REFUSE_GAP) return;
  s.refusals++;
  s.feedback = { type: 'refuse', reason, life: REFUSE_LIFE };
}
export function pressHang(s, ledge, rest) {
  const block = hangBlock(s, ledge, rest);
  if (block === 'away') return;
  if (block) refuseHang(s, block);
  else hangLantern(s, ledge);
}
export function reachBrazier(s, ledge) {
  if (s.hung && s.hung.ledge < ledge.id) s.hung = null;
  if (!s.hookReady && sectionOf(ledge.id) > s.hookSection) s.hookReady = true;
}
export function hookStatus(s, ledge, rest) {
  const block = hangBlock(s, ledge, rest);
  if (s.hung)
    return {
      en: `Lantern hung (${Math.ceil(s.hung.fuel)} oil)`,
      zh: `已挂灯（存油${Math.ceil(s.hung.fuel)}）`,
    };
  if (!s.hookReady) return { en: 'Hook spent', zh: '挂钩已用' };
  if (block === null) return { en: 'Hook: C hangs the lamp here', zh: '挂钩：按C在此挂灯' };
  const short = HANG_REASONS[block]?.short;
  return short
    ? { en: `Hook ready (${short.en})`, zh: `挂钩可用（${short.zh}）` }
    : { en: 'Hook ready', zh: '挂钩可用' };
}
