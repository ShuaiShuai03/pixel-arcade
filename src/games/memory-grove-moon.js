import { LEVELS } from './memory-grove-levels.js';

export const BEAM = 1.2;
export const BEAM_KEY = 'KeyM';
export const BEAM_NOTE = 1.8;
export const BEAM_DENY = 1.5;
export const LEAF_DROP = 0.9;
export const SPARE_LEAVES = 2;
export const BEAM_BUTTON = Object.freeze({ x: 381, y: 244, w: 87, h: 25 });

export const beamRow = (s) => Math.floor(s.cursor / LEVELS[s.level - 1].layout.cols);
export const beamCost = (s) => (s.lives === null ? 0 : 1);

export function rowCells(s, row) {
  const { cols } = LEVELS[s.level - 1].layout;
  return Array.from({ length: cols }, (_, k) => row * cols + k);
}
export function beamCards(s, row = beamRow(s)) {
  const cells = rowCells(s, row);
  if (s.rule !== 'echo') return cells.filter((i) => !s.matched[i] && !s.flipped.includes(i));
  const cue = s.sequence.slice(0, s.echo.length);
  return cells.filter((i) => cue.includes(i));
}
export function beamRefusal(s) {
  if (s.phase !== 'playing' || s.mode !== 'ready') return 'wait';
  if (s.lives !== null && s.lives < SPARE_LEAVES) return 'leaf';
  if (s.rule !== 'echo' && !beamCards(s).length) return 'row';
  return null;
}
export function onBeamButton(p) {
  const b = BEAM_BUTTON,
    x = Number(p.x),
    y = Number(p.y);
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}
