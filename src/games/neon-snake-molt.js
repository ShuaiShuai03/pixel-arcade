export const MOLT = Object.freeze({ cost: 150, minLength: 5, huskMoves: 3 });
export const NOTICE_SECONDS = 1.8;
export const HINT_SECONDS = 4.5;
export const SHED_SECONDS = 0.4;
export const PUFF_SECONDS = 0.45;
const MAX_PUFFS = 12;

export const moltShed = (length) => Math.round(length / 3);
export const huskCells = (s) => s.husk?.cells ?? [];

export function moltState(s) {
  if (s.phase !== 'playing' || s.betweenGardens) return 'closed';
  if (s.molted) return 'used';
  if (s.ready > 0) return 'countdown';
  if (s.snake.length < MOLT.minLength) return 'short';
  if (s.score < MOLT.cost) return 'poor';
  return 'ready';
}

export function resetMolt(s) {
  s.molted = false;
  s.husk = null;
  s.notice = null;
  s.shedFlash = 0;
  s.puffs = [];
}

export function tryMolt(s, env) {
  const state = moltState(s);
  if (state !== 'ready') {
    if (state === 'closed' || s.notice?.kind === state) return false;
    s.notice = { kind: state, life: NOTICE_SECONDS };
    env.sound('moltNo');
    return false;
  }
  const shed = moltShed(s.snake.length);
  s.husk = {
    cells: s.snake.splice(s.snake.length - shed, shed).map((p) => ({ x: p.x, y: p.y })),
    left: MOLT.huskMoves,
  };
  s.score -= MOLT.cost;
  s.molted = true;
  s.molts++;
  s.shedFlash = SHED_SECONDS;
  s.notice = { kind: 'molt', life: NOTICE_SECONDS };
  env.sound('molt');
  return true;
}

export function wearHusk(s) {
  if (!s.husk || --s.husk.left > 0) return false;
  s.puffs = s.husk.cells.slice(0, MAX_PUFFS).map((p) => ({ x: p.x, y: p.y, life: PUFF_SECONDS }));
  s.husk = null;
  return true;
}

export function dropHusk(s) {
  s.husk = null;
  s.shedFlash = 0;
}

export function offerMolt(s) {
  if (s.moltHinted || moltState(s) !== 'ready') return;
  s.moltHinted = true;
  s.notice = { kind: 'hint', life: HINT_SECONDS };
}

export function fadeMolt(s, seconds) {
  s.shedFlash = Math.max(0, s.shedFlash - seconds);
  if (s.notice && (s.notice.life -= seconds) <= 0) s.notice = null;
  if (s.puffs.length) s.puffs = s.puffs.filter((p) => (p.life -= seconds) > 0);
}

export function moltView(s) {
  const state = moltState(s);
  return {
    state,
    ready: state === 'ready',
    used: s.molted,
    count: s.molts,
    cost: MOLT.cost,
    minLength: MOLT.minLength,
    sheds: state === 'ready' ? moltShed(s.snake.length) : 0,
    huskMoves: s.husk ? s.husk.left : 0,
  };
}
