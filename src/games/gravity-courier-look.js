import { drawPixelText as text } from '../shared/utils.js';

export const TONE = {
  night: '#1b110c',
  walnut: '#2a1b13',
  panel: '#33221a',
  strong: '#4a281b',
  weak: '#3b3322',
  still: '#23212c',
  grain: '#3d2a1e',
  shadow: '#21140e',
  frame: '#553a28',
  cabinet: '#6d4630',
  brassDark: '#7a5a2e',
  brass: '#b8893f',
  brassLight: '#e3bd6a',
  shine: '#f8e7a8',
  paper: '#f0e3c5',
  paperShade: '#cbb98f',
  kraft: '#c79a5c',
  kraftDark: '#8d6a3b',
  glass: '#b9c6d6',
  glassDark: '#7f8fa6',
  wax: '#c8382c',
  waxLight: '#f47a64',
  waxDark: '#7c2620',
  sage: '#a9c98a',
  ink: '#7f9cdc',
  sky: '#a9c0ee',
  dust: '#8c7448',
  dim: '#bfa982',
  amber: '#eda04a',
  red: '#ea6350',
};
export const COURIER_SPRITE = [
  '..cccccc..',
  '.caaaaaac.',
  'cabbwwbbac',
  'cabbwwbbac',
  '.caaaaaac.',
  'ddccccccdd',
  'ddaeeeeadd',
  'ddaeffeadd',
  '.daeeeead.',
  '..dddddd..',
  '.d......d.',
  'ddd....ddd',
];
export const COURIER_COLORS = {
  a: '#c9963f',
  b: '#2a2233',
  w: '#f6efd9',
  c: '#f0d48a',
  d: '#5673b4',
  e: '#3b4d80',
  f: '#e3bd6a',
};

export function waxSeal(ctx, x, y, cracked, unit = 1) {
  const u = unit;
  ctx.fillStyle = cracked ? TONE.waxDark : TONE.wax;
  ctx.fillRect(x - 3 * u, y - 2 * u, 6 * u, 4 * u);
  ctx.fillRect(x - 2 * u, y - 3 * u, 4 * u, 6 * u);
  if (!cracked) {
    ctx.fillStyle = TONE.waxLight;
    ctx.fillRect(x - 2 * u, y - 2 * u, 2 * u, u);
    ctx.fillStyle = TONE.waxDark;
    ctx.fillRect(x - u, y, 2 * u, u);
    return;
  }
  ctx.fillStyle = TONE.night;
  ctx.fillRect(x, y - 3 * u, u, 2 * u);
  ctx.fillRect(x - u, y - u, u, 2 * u);
  ctx.fillRect(x, y + u, u, 2 * u);
  ctx.fillStyle = TONE.waxDark;
  ctx.fillRect(x + 4 * u, y + 2 * u, 2 * u, u);
}
export function crate(ctx, x, y, parcel, glass = false) {
  ctx.fillStyle = glass ? TONE.glass : TONE.kraft;
  ctx.fillRect(x - 6, y - 5, 12, 10);
  ctx.fillStyle = glass ? TONE.paper : TONE.paperShade;
  ctx.fillRect(x - 6, y - 5, 12, 1);
  ctx.fillStyle = glass ? TONE.glassDark : TONE.kraftDark;
  ctx.fillRect(x - 6, y + 4, 12, 1);
  ctx.fillStyle = TONE.paper;
  ctx.fillRect(x - 6, y - 1, 12, 1);
  ctx.fillRect(x - 1, y - 5, 1, 10);
  if (parcel.integrity < parcel.maxIntegrity) {
    ctx.fillStyle = TONE.night;
    ctx.fillRect(x - 5, y - 4, 3, 1);
    ctx.fillRect(x - 4, y - 3, 1, 2);
    if (parcel.integrity === 0) {
      ctx.fillRect(x + 2, y + 1, 3, 1);
      ctx.fillRect(x + 3, y + 2, 1, 2);
      ctx.fillRect(x - 5, y + 2, 2, 1);
    }
  }
  waxSeal(ctx, x, y, parcel.seal !== 'intact');
}
export function envelope(ctx, x, y) {
  ctx.fillStyle = TONE.paper;
  ctx.fillRect(x, y, 12, 9);
  ctx.fillStyle = TONE.paperShade;
  ctx.fillRect(x, y, 12, 1);
  ctx.fillRect(x + 1, y + 1, 2, 1);
  ctx.fillRect(x + 9, y + 1, 2, 1);
  ctx.fillRect(x + 3, y + 2, 2, 1);
  ctx.fillRect(x + 7, y + 2, 2, 1);
  ctx.fillStyle = TONE.wax;
  ctx.fillRect(x + 5, y + 3, 2, 3);
  ctx.fillRect(x + 4, y + 4, 4, 1);
}
export function stampMark(ctx, env, pad, sealedDelivery) {
  const label = sealedDelivery ? env.t('SEALED', '封印完好') : env.t('POSTED', '已送达'),
    color = sealedDelivery ? TONE.waxLight : TONE.ink,
    top = pad.side > 0 ? 233 : 80,
    x = Math.max(60, Math.min(420, pad.x));
  ctx.fillStyle = TONE.night;
  ctx.fillRect(x - 34, top, 68, 20);
  ctx.fillStyle = color;
  ctx.fillRect(x - 34, top, 68, 1);
  ctx.fillRect(x - 34, top + 19, 68, 1);
  ctx.fillRect(x - 34, top, 1, 20);
  ctx.fillRect(x + 33, top, 1, 20);
  for (let tick = x - 31; tick < x + 31; tick += 4) {
    ctx.fillRect(tick, top + 2, 2, 1);
    ctx.fillRect(tick, top + 17, 2, 1);
  }
  text(ctx, label, x, top + 3, color, 14, 'center');
}
