// Rendering: the chamber, HUD, forecast path and the chamber select screen.
import { background, drawPixelText as text, pixelSprite } from '../shared/utils.js';
import {
  HH,
  HW,
  carried,
  courierBump,
  courierField,
  heldAxis,
  room,
} from './gravity-courier-physics.js';
import { sealIntact } from './gravity-courier-seal.js';
import {
  COURIER_COLORS,
  COURIER_SPRITE,
  TONE,
  crate,
  stampMark,
  waxSeal,
} from './gravity-courier-look.js';
import { drawEvents, drawMotes, drawTubes, shakeOf } from './gravity-courier-fx.js';
import { drawHud, drawMenu } from './gravity-courier-hud.js';

const SHELVES = [39, 216, 385];
const isGlass = (s) => room(s).integrity < 3;
const zoneTone = (z) =>
  z.g === 0 ? TONE.still : z.g >= 200 ? TONE.strong : z.g < 120 ? TONE.weak : TONE.panel;

function pad(ctx, p, label, color) {
  const top = p.side > 0 ? 250 : 52;
  ctx.fillStyle = TONE.shadow;
  ctx.fillRect(p.x - 24, top, 48, 26);
  ctx.fillStyle = TONE.grain;
  for (let x = p.x - 20; x < p.x + 24; x += 8) ctx.fillRect(x, top + 2, 1, 22);
  ctx.fillStyle = color;
  ctx.fillRect(p.x - 24, p.side > 0 ? 271 : 52, 48, 5);
  ctx.fillStyle = TONE.brassLight;
  for (const x of [-18, 12]) ctx.fillRect(p.x + x, p.side > 0 ? 265 : 57, 6, 6);
  if (label) text(ctx, label, p.x, p.side > 0 ? 236 : 83, color, 14, 'center');
}
function shelves(ctx) {
  for (const x of SHELVES) {
    ctx.fillStyle = TONE.grain;
    ctx.fillRect(x, 112, 53, 63);
    for (let column = 0; column < 3; column++)
      for (let row = 0; row < 3; row++) {
        const cx = x + 3 + column * 17,
          cy = 115 + row * 20;
        ctx.fillStyle = TONE.shadow;
        ctx.fillRect(cx, cy, 14, 17);
        if ((column * 5 + row * 3 + x) % 4 === 0) continue;
        ctx.fillStyle = TONE.kraftDark;
        ctx.fillRect(cx + 2, cy + 10, 10, 6);
        ctx.fillStyle = TONE.waxDark;
        ctx.fillRect(cx + 6, cy + 12, 2, 2);
      }
  }
}
function chamber(ctx, s, r) {
  for (const z of r.zones) {
    ctx.fillStyle = zoneTone(z);
    ctx.fillRect(z.from, 52, z.to - z.from, 224);
  }
  ctx.fillStyle = TONE.shadow;
  for (let x = 24; x < 456; x += 36) ctx.fillRect(x, 52, 1, 224);
  shelves(ctx);
  drawMotes(ctx, s, r.zones);
  for (const z of r.zones) {
    if (z.g === 0) continue;
    ctx.fillStyle = z.g >= 200 ? TONE.brass : TONE.brassDark;
    for (let x = z.from + 26; x < z.to - 8; x += 48)
      for (let y = 106; y <= 230; y += 62) {
        const down = s.gravity > 0,
          yy = y + (down ? 0 : 6);
        ctx.fillRect(x, down ? yy : yy + 3, 2, 6);
        ctx.fillRect(x - 3, down ? yy + 5 : yy + 2, 8, 2);
        ctx.fillRect(x - 1, down ? yy + 7 : yy + 1, 4, 1);
        ctx.fillRect(x, down ? yy + 8 : yy, 2, 1);
      }
  }
  for (const z of r.zones.slice(0, -1)) {
    ctx.fillStyle = TONE.paperShade;
    for (let y = 54; y < 276; y += 12) ctx.fillRect(z.to - 1, y, 2, 5);
  }
  drawTubes(ctx, s);
  ctx.fillStyle = TONE.frame;
  ctx.fillRect(16, 44, 448, 8);
  ctx.fillRect(16, 276, 448, 8);
  ctx.fillRect(16, 44, 8, 240);
  ctx.fillRect(456, 44, 8, 240);
  ctx.fillStyle = TONE.brassDark;
  ctx.fillRect(18, 52, 4, 224);
  ctx.fillRect(458, 52, 4, 224);
  ctx.fillStyle = TONE.brass;
  for (let x = 24; x < 456; x += 24) {
    ctx.fillRect(x, 44, 15, 3);
    ctx.fillRect(x + 3, 281, 15, 3);
  }
  for (const w of r.walls) {
    ctx.fillStyle = TONE.cabinet;
    ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.fillStyle = TONE.brass;
    ctx.fillRect(w.x, w.y, 3, w.h);
    ctx.fillRect(w.x + w.w - 3, w.y, 3, w.h);
    for (let y = w.y + 10, n = 0; y + 9 <= w.y + w.h - 8; y += 14, n++) {
      ctx.fillStyle = TONE.shadow;
      ctx.fillRect(w.x + 5, y, w.w - 10, 9);
      if (n % 3 === 1) continue;
      ctx.fillStyle = TONE.paperShade;
      ctx.fillRect(w.x + 7, y + 4, w.w - 14, 5);
      ctx.fillStyle = TONE.wax;
      ctx.fillRect(w.x + w.w / 2 - 1, y + 5, 2, 2);
    }
    ctx.fillStyle = TONE.brassLight;
    ctx.fillRect(w.x, w.y, w.w, 3);
    ctx.fillRect(w.x, w.y + w.h - 3, w.w, 3);
  }
  for (const z of r.zones) {
    const x = (z.from + z.to) / 2;
    ctx.fillStyle = TONE.brassDark;
    ctx.fillRect(x - 21, 46, 42, 6);
    if (r.zones.length > 1) text(ctx, `g${z.g}`, x, 54, TONE.paper, 14, 'center');
  }
}
function forecast(ctx, s, landing) {
  const p = s.player,
    turn = landing.kind === 'turn',
    cracks = sealIntact(s) && landing.grade === 'safe',
    color = turn
      ? TONE.sky
      : landing.grade === 'hard'
        ? TONE.red
        : cracks
          ? TONE.amber
          : landing.grade === 'seal-safe'
            ? TONE.shine
            : TONE.sage;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.setLineDash(landing.grade === 'hard' ? [3, 3] : cracks && !turn ? [7, 3] : []);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  for (const point of landing.path) ctx.lineTo(point.x, point.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  if (turn) {
    ctx.fillRect(landing.x - 3, landing.y - 1, 6, 2);
    ctx.fillRect(landing.x - 1, landing.y - 3, 2, 6);
  } else if (landing.grade === 'seal-safe') {
    ctx.fillRect(landing.x - 5, landing.y - 1, 10, 2);
    waxSeal(ctx, landing.x, landing.y, false);
  } else if (cracks) {
    ctx.fillRect(landing.x - 5, landing.y - 1, 10, 2);
    waxSeal(ctx, landing.x, landing.y, true);
  } else {
    ctx.fillRect(landing.x - 3, landing.y - 1, 6, 2);
    if (landing.grade === 'hard') {
      ctx.fillRect(landing.x - 4, landing.y - 4, 2, 2);
      ctx.fillRect(landing.x + 2, landing.y - 4, 2, 2);
      ctx.fillRect(landing.x - 4, landing.y + 2, 2, 2);
      ctx.fillRect(landing.x + 2, landing.y + 2, 2, 2);
    }
  }
}
export function drawCourier(ctx, s, env, menu = null) {
  if (menu) return drawMenu(ctx, env, menu);
  const r = room(s),
    p = s.player,
    live = s.phase === 'playing',
    shake = live ? shakeOf(s) : { x: 0, y: 0 },
    delivered = s.parcel.status === 'delivered',
    bump = courierBump(s),
    thrust = live ? heldAxis(s) : 0;
  ctx.save();
  background(ctx, TONE.walnut);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  chamber(ctx, s, r);
  pad(ctx, r.source, env.t('SOURCE', '起点'), TONE.amber);
  pad(ctx, r.destination, delivered ? '' : env.t('DELIVER', '终点'), TONE.sage);
  if (delivered) stampMark(ctx, env, r.destination, sealIntact(s));
  if (s.parcel.status === 'stored') crate(ctx, r.source.x, r.source.y, s.parcel, isGlass(s));
  if (carried(s)) forecast(ctx, s, bump.ahead);
  if (thrust) {
    ctx.fillStyle = TONE.amber;
    ctx.fillRect(p.x - thrust * 13 - 2, p.y + 1, 4, 4);
    ctx.fillStyle = TONE.shine;
    ctx.fillRect(p.x - thrust * 16 - 1, p.y + 2, 2, 2);
  }
  pixelSprite(ctx, COURIER_SPRITE, p.x - HW, p.y - HH, 2, COURIER_COLORS);
  if (carried(s)) crate(ctx, p.x, p.y + 1, s.parcel, isGlass(s));
  if (delivered)
    crate(
      ctx,
      r.destination.x + (p.x <= r.destination.x ? 17 : -17),
      r.destination.side > 0 ? 271 : 57,
      s.parcel,
      isGlass(s),
    );
  if (s.mode === 'clear' || s.mode === 'repack') {
    ctx.fillStyle = TONE.brassLight;
    ctx.fillRect(p.x - 13, p.y - 8, 3, 16);
    ctx.fillRect(p.x + 10, p.y - 8, 3, 16);
  }
  if (live && s.flash > 0) {
    ctx.strokeStyle = TONE.red;
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 13, p.y - 15, 26, 30);
  }
  if (live) drawEvents(ctx, s);
  ctx.restore();
  drawHud(ctx, s, env, courierField(s), r, bump);
  ctx.restore();
}
