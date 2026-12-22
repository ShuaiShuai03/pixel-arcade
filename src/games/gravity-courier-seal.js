export const SEAL_SHARE = 0.5,
  SEAL_FEE = 150,
  SEAL_NOTE_TIME = 3,
  THUMP_SPEED = 12,
  THUMP_GAP = 0.4,
  FX_LIMIT = 8;
export const sealSpeedOf = (safeSpeed) => Math.floor(safeSpeed * SEAL_SHARE);
export const sealIntact = (s) => s.parcel.seal === 'intact';
export const createSealFx = () => ({ drift: 0, thumpAt: -THUMP_GAP, events: [] });
export function softLanding(s, speed) {
  if (speed <= THUMP_SPEED || s.time - s.fx.thumpAt < THUMP_GAP) return false;
  s.fx.thumpAt = s.time;
  return true;
}

export function pushFx(s, kind, x, y, extra = {}) {
  s.fx.events.push({ kind, x, y, time: s.time, ...extra });
  if (s.fx.events.length > FX_LIMIT) s.fx.events.splice(0, s.fx.events.length - FX_LIMIT);
}
export function crackSeal(s, cause, speed) {
  if (!sealIntact(s)) return false;
  s.parcel.seal = 'cracked';
  s.sealBreak = { cause, speed, time: s.time };
  s.sealNote = cause === 'impact' ? SEAL_NOTE_TIME : 0;
  pushFx(s, 'crack', s.player.x, s.player.y);
  return true;
}
export function paySeal(s, pad) {
  if (!sealIntact(s)) {
    pushFx(s, 'ink', pad.x, pad.y, { side: pad.side });
    return false;
  }
  s.sealed++;
  s.sealFees += SEAL_FEE;
  pushFx(s, 'confetti', pad.x, pad.y, { side: pad.side });
  return true;
}
export const sealGrade = (s, carrying, speed, margin) => {
  const safe = !carrying || speed <= s.parcel.safeSpeed + margin,
    atRisk = carrying && sealIntact(s),
    sealSafe = !atRisk || speed <= s.parcel.sealSpeed + margin;
  return { safe, sealSafe, grade: !safe ? 'hard' : atRisk && sealSafe ? 'seal-safe' : 'safe' };
};
export const sealSummary = (s) => ({
  state: s.parcel.seal,
  speed: s.parcel.sealSpeed,
  fee: SEAL_FEE,
  sealed: s.sealed,
  fees: s.sealFees,
  deliveries: s.deliveries,
});
