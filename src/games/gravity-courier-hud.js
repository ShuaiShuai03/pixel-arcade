import { background, drawPixelText as text } from '../shared/utils.js';
import { COURIER_ROOMS, LEVEL_COUNT } from './gravity-courier-rooms.js';
import { menuCell } from './gravity-courier-menu.js';
import { lowerHint, prompt, sealNoteShown, sealWarned } from './gravity-courier-text.js';
import { sealIntact } from './gravity-courier-seal.js';
import { TONE, envelope, waxSeal } from './gravity-courier-look.js';

const BAR = { x: 216, y: 31, w: 84, h: 9, top: 300 };
const RISK_TONE = { none: TONE.sage, seal: TONE.amber, pack: TONE.red };
const tick = (speed) => BAR.x + Math.round((BAR.w * speed) / BAR.top);

export function drawHud(ctx, s, env, g, r, bump) {
  const p = s.player,
    intact = sealIntact(s);
  ctx.fillStyle = TONE.night;
  ctx.fillRect(0, 0, 480, 44);
  ctx.fillStyle = TONE.brassDark;
  ctx.fillRect(0, 43, 480, 1);
  text(ctx, `${s.level}/${LEVEL_COUNT} ${env.t(...r.name)}`, 12, 7, TONE.brassLight, 14);
  envelope(ctx, 214, 10);
  text(ctx, `×${s.sealed}`, 230, 7, TONE.paper, 14);
  text(ctx, env.t('PACK', '包装'), 268, 7, TONE.dim, 14);
  const hp = s.parcel.status === 'stored' ? r.integrity : s.parcel.integrity;
  for (let i = 0; i < s.parcel.maxIntegrity; i++) {
    ctx.fillStyle = i < hp ? TONE.kraft : TONE.grain;
    ctx.fillRect(308 + i * 15, 10, 11, 10);
    ctx.fillStyle = i < hp ? TONE.paper : TONE.frame;
    ctx.fillRect(308 + i * 15, 14, 11, 1);
  }
  waxSeal(ctx, 362, 15, !intact, 2);
  text(ctx, env.t(`SPARES ${s.spares}`, `备用 ${s.spares}`), 468, 7, TONE.paperShade, 14, 'right');
  text(ctx, `${env.t('FIELD', '动力场')} ${s.gravity > 0 ? '↓' : '↑'}${g}`, 12, 28, TONE.sage, 14);
  text(ctx, `${env.t('H', '横')} ${Math.round(Math.abs(p.vx))}`, 106, 28, TONE.paperShade, 14);
  text(ctx, `${env.t('V', '纵')} ${Math.round(Math.abs(p.vy))}`, 160, 28, TONE.paperShade, 14);
  ctx.fillStyle = TONE.grain;
  ctx.fillRect(BAR.x, BAR.y, BAR.w, BAR.h);
  ctx.fillStyle = RISK_TONE[bump.risk];
  ctx.fillRect(BAR.x, BAR.y, tick(Math.min(BAR.top, bump.speed)) - BAR.x, BAR.h);
  if (intact) {
    ctx.fillStyle = TONE.waxLight;
    ctx.fillRect(tick(s.parcel.sealSpeed), BAR.y - 2, 2, BAR.h + 4);
  }
  ctx.fillStyle = TONE.paper;
  ctx.fillRect(tick(s.parcel.safeSpeed), BAR.y - 2, 2, BAR.h + 4);
  text(
    ctx,
    intact ? `${env.t('SEAL', '封印')}≤${s.parcel.sealSpeed}` : env.t('NO SEAL', '封印已裂'),
    392,
    28,
    !intact ? TONE.dim : bump.risk === 'none' ? TONE.waxLight : TONE.amber,
    14,
    'right',
  );
  text(
    ctx,
    `${env.t('SAFE', '安全')}≤${s.parcel.safeSpeed}`,
    468,
    28,
    TONE.paperShade,
    14,
    'right',
  );
  ctx.fillStyle = TONE.night;
  ctx.fillRect(0, 285, 480, 35);
  text(ctx, prompt(s, env), 240, 288, TONE.paper, 14, 'center');
  text(
    ctx,
    lowerHint(s, env, bump),
    240,
    305,
    sealNoteShown(s) ? TONE.waxLight : sealWarned(s, bump) ? TONE.amber : TONE.dim,
    14,
    'center',
  );
}

export function drawMenu(ctx, env, menu) {
  const chosen = COURIER_ROOMS[menu.cursor - 1];
  ctx.save();
  background(ctx, TONE.walnut);
  ctx.fillStyle = TONE.frame;
  ctx.fillRect(8, 30, 464, 212);
  ctx.fillStyle = TONE.shadow;
  ctx.fillRect(10, 32, 460, 208);
  text(ctx, env.t('CHOOSE A CHAMBER', '选择舱室'), 240, 12, TONE.brassLight, 16, 'center');
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const c = menuCell(n),
      open = n <= menu.unlocked;
    ctx.fillStyle = open ? TONE.cabinet : TONE.panel;
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = open ? TONE.grain : TONE.shadow;
    ctx.fillRect(c.x, c.y, c.w, 3);
    ctx.strokeStyle = n === menu.cursor ? TONE.shine : TONE.brassDark;
    ctx.lineWidth = n === menu.cursor ? 3 : 1;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    if (n < menu.unlocked) waxSeal(ctx, c.x + c.w - 8, c.y + 9, false);
    text(ctx, String(n), c.x + c.w / 2, c.y + 2, open ? TONE.paper : TONE.kraftDark, 16, 'center');
    text(
      ctx,
      open ? 'OK' : env.t('LOCK', '锁定'),
      c.x + c.w / 2,
      c.y + 19,
      open ? TONE.sage : TONE.kraftDark,
      14,
      'center',
    );
  }
  text(
    ctx,
    `${menu.cursor}/${LEVEL_COUNT} ${env.t(...chosen.name)}`,
    240,
    258,
    TONE.brassLight,
    14,
    'center',
  );
  text(ctx, env.t(...chosen.tip), 240, 276, TONE.dim, 14, 'center');
  text(
    ctx,
    env.t('ARROWS + SPACE, OR TAP A CHAMBER', '方向键 + 空格，或点按舱室'),
    240,
    298,
    TONE.sage,
    14,
    'center',
  );
  ctx.restore();
}
