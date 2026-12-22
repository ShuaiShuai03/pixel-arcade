import { drawPixelText as text } from '../shared/utils.js';

export const SWAP_KEY = 'Space';
export const SETTLE = Object.freeze({ time: 0.9, drive: 0.65, grip: 0.5, slack: 1e-9 });
export const LOOKAHEAD = 140;
export const WRONG_PROMPT = 150;
export const MAX_SKIDS = 30;

export const GROUNDS = Object.freeze({
  tarmac: Object.freeze({ en: 'TARMAC', zh: '柏油' }),
  gravel: Object.freeze({ en: 'GRAVEL', zh: '碎石' }),
  bridge: Object.freeze({ en: 'NARROW BRIDGE', zh: '窄桥' }),
  wet: Object.freeze({ en: 'WET ROAD', zh: '湿滑路面' }),
  puddle: Object.freeze({ en: 'PUDDLE', zh: '积水' }),
  grass: Object.freeze({ en: 'GRASS', zh: '草地' }),
});
const effect = (grip, rolling, drive = 1) => Object.freeze({ grip, rolling, drive });
export const COMPOUNDS = Object.freeze({
  tarmac: Object.freeze({
    id: 'tarmac',
    letter: 'T',
    name: Object.freeze({ en: 'TARMAC TYRES', zh: '柏油胎' }),
    color: '#7fd8ff',
    shade: '#1d5f80',
    dust: '#efe4c8b0',
    spray: '#d4eeffb8',
    skid: '#13151bb8',
    suits: Object.freeze(['tarmac', 'bridge']),
    effect: null,
  }),
  gravel: Object.freeze({
    id: 'gravel',
    letter: 'G',
    name: Object.freeze({ en: 'GRAVEL TYRES', zh: '碎石胎' }),
    color: '#ff9d3c',
    shade: '#8f4a10',
    dust: '#f2a04cc8',
    spray: '#ffd7a2b8',
    skid: '#6e3d14b8',
    suits: Object.freeze(['gravel', 'wet', 'puddle', 'grass']),
    effect: Object.freeze({
      tarmac: effect(0.72, 0.7),
      bridge: effect(0.72, 0.7),
      gravel: effect(1.5, -0.55, 1.15),
      wet: effect(1.6, -0.22, 1.15),
      puddle: effect(1.8, -0.22, 1.15),
      grass: effect(1.3, -0.3),
    }),
  }),
});
export const otherTyre = (id) => (id === 'tarmac' ? 'gravel' : 'tarmac');
export const tyreSuits = (id, ground) => COMPOUNDS[id].suits.includes(ground);
export const idealTyre = (ground) => (tyreSuits('tarmac', ground) ? 'tarmac' : 'gravel');
export const tyreEffect = (id, ground) => COMPOUNDS[id].effect?.[ground] ?? effect(1, 0);

export function tyreState() {
  return {
    tyre: 'tarmac',
    tyreSettle: 0,
    tyreSwaps: 0,
    tyreRefused: false,
    tyreFit: true,
    tyreHint: 'start',
    tyreTarget: 'tarmac',
    ground: 'tarmac',
    gear: 0,
    gearClock: 0,
    towing: false,
    towClock: 0,
    crunchClock: 0,
    inPuddle: false,
    skids: [],
    skidClock: 0,
  };
}

export function requestSwap(s, env) {
  if (s.tyreSettle > 0) {
    if (!s.tyreRefused) env.sound('refuse');
    s.tyreRefused = true;
    return false;
  }
  s.tyre = otherTyre(s.tyre);
  s.tyreSettle = SETTLE.time;
  s.tyreSwaps++;
  s.tyreHint = 'settling';
  env.sound('pitGun');
  return true;
}

export function stepTyreClocks(s, h) {
  s.tyreSettle = s.tyreSettle - h > SETTLE.slack ? s.tyreSettle - h : 0;
  if (s.tyreSettle === 0) s.tyreRefused = false;
  s.gearClock = Math.max(0, s.gearClock - h);
  s.towClock = Math.max(0, s.towClock - h);
  s.crunchClock = Math.max(0, s.crunchClock - h);
}

function hintFor(s, route) {
  if (s.tyreSettle > 0) return 'settling';
  if (!tyreSuits(s.tyre, s.tyreTarget)) {
    if (route.aheadIndex !== route.index) return 'ahead';
    if (s.distance - route.start < WRONG_PROMPT) return 'wrong';
  }
  return s.tyreSwaps === 0 && s.distance < 20 ? 'start' : '';
}

function gearSounds(s, env) {
  let cue = '';
  if (s.gear < 5 && s.speed >= (s.gear + 1) * 8 + 0.5) {
    s.gear++;
    cue = 'gearUp';
  } else if (s.gear > 0 && s.speed < s.gear * 8 - 1.5) {
    s.gear--;
    cue = 'gearDown';
  }
  if (cue && s.gearClock <= 0) {
    s.gearClock = 0.4;
    env.sound(cue);
  }
}

function laySkids(s, h) {
  const p = s.player;
  s.skids = s.skids.filter((mark) => mark.z > p.z - 10);
  s.skidClock = Math.max(0, s.skidClock - h);
  const scrubbing = s.sliding || s.braking || s.tyreSettle > 0;
  if (s.skidClock > 0 || !scrubbing || s.speed < 10 || s.offroad > 0.5) return;
  s.skidClock = 0.05;
  s.skids.push({ x: p.x, z: p.z - p.length * 0.3, tyre: s.tyre });
  if (s.skids.length > MAX_SKIDS) s.skids.shift();
}

export function tyreFeedback(s, h, env, surface, route) {
  const ground = surface.offroad > 0.5 ? 'grass' : surface.puddle ? 'puddle' : route.ground,
    changed = ground !== s.ground;
  s.ground = ground;
  s.tyreFit = tyreSuits(s.tyre, ground);
  s.tyreTarget = route.aheadGround;
  s.tyreHint = hintFor(s, route);
  gearSounds(s, env);
  if (surface.puddle && !s.inPuddle && s.speed > 5) env.sound('splash');
  s.inPuddle = surface.puddle;
  const loose = ground === 'gravel' || ground === 'grass',
    hard = ground === 'tarmac' || ground === 'bridge';
  if (changed && !s.tyreFit && (loose || hard) && s.speed > 8 && s.crunchClock <= 0) {
    s.crunchClock = 1.5;
    env.sound('crunch');
  }
  if (s.draft > 0.2 && !s.towing) {
    s.towing = true;
    if (s.towClock <= 0) {
      s.towClock = 2;
      env.sound('tow');
    }
  } else if (s.draft < 0.1) s.towing = false;
  laySkids(s, h);
}

export function tyreStatus(s) {
  const tyre = COMPOUNDS[s.tyre],
    ground = GROUNDS[s.ground];
  if (s.tyreSettle > 0)
    return { en: `${tyre.name.en.toLowerCase()} settling`, zh: `${tyre.name.zh}磨合中` };
  return s.tyreFit
    ? {
        en: `${tyre.name.en.toLowerCase()} suit ${ground.en.toLowerCase()}`,
        zh: `${tyre.name.zh}适合${ground.zh}`,
      }
    : {
        en: `${tyre.name.en.toLowerCase()} slip on ${ground.en.toLowerCase()}`,
        zh: `${tyre.name.zh}在${ground.zh}上打滑`,
      };
}

const GLYPHS = {
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  G: ['###', '#..', '#.#', '#.#', '###'],
};
export function drawGlyph(ctx, letter, x, y, w, h, color) {
  ctx.fillStyle = color;
  GLYPHS[letter].forEach((row, r) => {
    for (let c = 0; c < 3; c++) if (row[c] === '#') ctx.fillRect(x + c * w, y + r * h, w, h);
  });
}

function drawTread(ctx, tyre, x, y) {
  ctx.fillStyle = '#0d0b0a';
  ctx.fillRect(x, y, 12, 12);
  ctx.fillStyle = tyre.color;
  if (tyre.id === 'tarmac') {
    ctx.fillRect(x + 2, y + 1, 3, 10);
    ctx.fillRect(x + 7, y + 1, 3, 10);
  } else
    for (let row = 0; row < 3; row++) {
      ctx.fillRect(x + 1 + (row % 2) * 2, y + 1 + row * 4, 3, 2);
      ctx.fillRect(x + 6 + (row % 2) * 2, y + 1 + row * 4, 3, 2);
    }
}

export function drawTyreBadge(ctx, s, x, y) {
  const tyre = COMPOUNDS[s.tyre],
    live = s.phase === 'playing',
    settling = live && s.tyreSettle > 0;
  ctx.fillStyle = tyre.shade;
  ctx.fillRect(x, y, 34, 16);
  ctx.fillStyle = tyre.color;
  ctx.fillRect(x, y, 34, 2);
  drawTread(ctx, tyre, x + 2, y + 3);
  drawGlyph(ctx, tyre.letter, x + 19, y + 4, 3, 2, '#fff7e2');
  if (settling) {
    ctx.fillStyle = Math.floor(s.elapsed * 16) % 2 ? '#fff7e2' : tyre.color;
    ctx.fillRect(x, y + 14, Math.round(34 * (1 - s.tyreSettle / SETTLE.time)), 2);
    if (s.tyreRefused) {
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(x - 2, y - 2, 38, 2);
      ctx.fillRect(x - 2, y + 16, 38, 2);
      ctx.fillRect(x - 2, y, 2, 16);
      ctx.fillRect(x + 34, y, 2, 16);
    }
    return;
  }
  if (s.offroad > 0.1) return;
  const mark = x + 38;
  if (s.tyreFit) {
    ctx.fillStyle = '#8be07c';
    ctx.fillRect(mark, y + 8, 2, 4);
    ctx.fillRect(mark + 2, y + 10, 2, 4);
    ctx.fillRect(mark + 4, y + 6, 2, 6);
    ctx.fillRect(mark + 6, y + 2, 2, 6);
  } else {
    ctx.fillStyle = '#ff7a52';
    for (let n = 0; n < 4; n++) {
      ctx.fillRect(mark + n * 2, y + 3 + n * 3, 2, 3);
      ctx.fillRect(mark + 6 - n * 2, y + 3 + n * 3, 2, 3);
    }
  }
}

export function fitLabel(s, env) {
  const ground = GROUNDS[s.ground],
    name = env.t(ground.en, ground.zh);
  if (s.offroad > 0.1) return { text: env.t('GRASS · DRAG', '草地 · 阻力'), ok: false };
  if (s.phase === 'playing' && s.tyreSettle > 0)
    return {
      text: s.tyreRefused
        ? env.t('WAIT · TYRES SETTLING', '稍等 · 新胎磨合')
        : `${name} · ${env.t('TYRES SETTLING', '新胎磨合')}`,
      ok: false,
    };
  if (!s.tyreFit) return { text: `${name} · ${env.t('WRONG TYRES', '轮胎不合')}`, ok: false };
  if (s.sliding) return { text: `${name} · ${env.t('LOW GRIP', '抓地力低')}`, ok: false };
  return { text: `${name} · ${env.t('TYRES OK', '轮胎合适')}`, ok: true };
}

export function hintText(s, env) {
  if (s.phase !== 'playing') return '';
  const want = COMPOUNDS[otherTyre(s.tyre)],
    ground = GROUNDS[s.tyreTarget];
  if (s.tyreHint === 'start')
    return env.t(
      'SPACE OR TYRES BUTTON: SWAP T / G TYRES',
      '空格或「换胎」键：切换柏油胎 / 碎石胎',
    );
  if (s.tyreHint === 'ahead')
    return env.t(
      `${ground.en} AHEAD · SPACE: ${want.letter} TYRES`,
      `前方${ground.zh} · 空格换${want.name.zh}`,
    );
  if (s.tyreHint === 'wrong')
    return env.t(
      `${ground.en} · SPACE: ${want.letter} TYRES`,
      `${ground.zh} · 空格换${want.name.zh}`,
    );
  return '';
}

export function drawTyreHint(ctx, s, env) {
  const line = hintText(s, env);
  if (!line) return;
  const width = Math.max(120, ctx.measureText(line).width + 16),
    tyre = COMPOUNDS[s.tyreHint === 'start' ? s.tyre : otherTyre(s.tyre)];
  ctx.fillStyle = '#1d1512d8';
  ctx.fillRect(Math.round(240 - width / 2), 34, Math.round(width), 13);
  ctx.fillStyle = tyre.color;
  ctx.fillRect(Math.round(240 - width / 2), 34, 3, 13);
  ctx.fillRect(Math.round(240 + width / 2) - 3, 34, 3, 13);
  text(ctx, line, 240, 36, '#fff3d6', 9, 'center');
}

export function drawSkids(ctx, s, project) {
  for (const mark of s.skids) {
    const at = project(mark.z, mark.x);
    ctx.fillStyle = COMPOUNDS[mark.tyre].skid;
    ctx.fillRect(Math.round(at.x) - 13, Math.round(at.y), 3, 3);
    ctx.fillRect(Math.round(at.x) + 10, Math.round(at.y), 3, 3);
  }
}

export function drawDust(ctx, s, project) {
  for (const puff of s.dust) {
    const at = project(puff.z, puff.x),
      tyre = COMPOUNDS[puff.tyre] ?? COMPOUNDS.tarmac,
      grown = Math.round((0.6 - puff.life) * 10),
      x = Math.round(at.x),
      y = Math.round(at.y);
    ctx.fillStyle = puff.wet ? tyre.spray : tyre.dust;
    if (puff.wet) {
      ctx.fillRect(x - 1, y - grown, 2, 4 + grown);
      ctx.fillRect(x - 5 - grown, y + 2, 3, 2);
      ctx.fillRect(x + 3 + grown, y + 2, 3, 2);
    } else {
      ctx.fillRect(x - 3 - (grown >> 1), y, 6 + grown, 4 + (grown >> 1));
      ctx.fillRect(x - 1, y - 2 - (grown >> 1), 4, 3);
    }
  }
}
