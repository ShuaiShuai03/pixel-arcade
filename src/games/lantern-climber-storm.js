export const STORM = {
  period: 7,
  cloud: ['#121a28', '#172132'],
  cloudLit: ['#33415c', '#42526f'],
  spire: '#0f1724',
  spireLit: '#3b4a66',
  gloom: '#03060b',
  bolt: '#eef4ff',
  rain: '#9fb6d0',
  sleet: '#dfe8f2',
  streaks: [36, 48, 60],
};
const FLASH = [
  [0.06, 0.6],
  [0.12, 1],
  [0.2, 0.3],
  [0.26, 0],
  [0.32, 0.7],
];
export const noise = (n) => {
  const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};
export function stormAt(time, playing = true) {
  const cycle = Math.floor(time / STORM.period),
    start = cycle === 0 ? 0 : cycle * STORM.period + noise(cycle) * 3.5,
    age = time - start,
    step = playing && age >= 0 ? FLASH.find(([until]) => age < until) : null;
  return {
    cycle,
    power: step ? step[1] : 0,
    wind: -0.34 + 0.16 * Math.sin(time * 0.6) + 0.06 * Math.sin(time * 1.9),
  };
}
export function steppedPath(ctx, cx, cy, r) {
  const a = Math.round(r * 0.45),
    b = Math.round(r * 0.75);
  ctx.moveTo(cx - a, cy - r);
  ctx.lineTo(cx + a, cy - r);
  ctx.lineTo(cx + a, cy - b);
  ctx.lineTo(cx + b, cy - b);
  ctx.lineTo(cx + b, cy - a);
  ctx.lineTo(cx + r, cy - a);
  ctx.lineTo(cx + r, cy + a);
  ctx.lineTo(cx + b, cy + a);
  ctx.lineTo(cx + b, cy + b);
  ctx.lineTo(cx + a, cy + b);
  ctx.lineTo(cx + a, cy + r);
  ctx.lineTo(cx - a, cy + r);
  ctx.lineTo(cx - a, cy + b);
  ctx.lineTo(cx - b, cy + b);
  ctx.lineTo(cx - b, cy + a);
  ctx.lineTo(cx - r, cy + a);
  ctx.lineTo(cx - r, cy - a);
  ctx.lineTo(cx - b, cy - a);
  ctx.lineTo(cx - b, cy - b);
  ctx.lineTo(cx - a, cy - b);
  ctx.closePath();
}
export function warmPool(ctx, cx, cy, radius, layers) {
  for (const [scale, color] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    steppedPath(ctx, Math.round(cx), Math.round(cy), Math.round(radius * scale));
    ctx.fill();
  }
}
function drawBolt(ctx, storm) {
  let x = 70 + Math.round(noise(storm.cycle + 0.5) * 340),
    y = 59;
  ctx.fillStyle = STORM.bolt;
  for (let n = 0; n < 7; n++) {
    const jog = Math.round((noise(storm.cycle * 7 + n) - 0.5) * 30),
      drop = 14 + Math.round(noise(storm.cycle * 3 + n) * 10);
    ctx.fillRect(Math.min(x, x + jog), y, Math.abs(jog) + 3, 3);
    x += jog;
    ctx.fillRect(x, y, 3, drop);
    if (n === 3) {
      ctx.fillRect(x + 3, y + 6, 14, 2);
      ctx.fillRect(x + 15, y + 6, 2, 16);
    }
    y += drop;
  }
}
export function drawSky(ctx, s, storm, sky) {
  const lit = storm.power > 0.5;
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 480, 320);
  for (let n = 0; n < 7; n++) {
    const w = 96 + ((n * 37) % 70),
      x = ((n * 131 + s.time * (5 + n * 1.7) + 400) % 680) - 150,
      y = 62 + n * 31 - Math.round((s.camera * 0.08) % 31);
    ctx.fillStyle = (lit ? STORM.cloudLit : STORM.cloud)[n % 2];
    ctx.fillRect(Math.round(x), y, w, 9);
    ctx.fillRect(Math.round(x) + 14, y - 5, w - 40, 5);
    ctx.fillRect(Math.round(x) + 30, y + 9, w - 52, 4);
  }
  if (storm.power > 0) drawBolt(ctx, storm);
  for (let n = 0; n < 8; n++) {
    const x = 48 + n * 55,
      y = ((n * 137 - s.camera * 0.3) % 390) - 50;
    ctx.fillStyle = lit ? STORM.spireLit : STORM.spire;
    ctx.fillRect(x, y, 25, 67);
    ctx.fillRect(x + 3, y - 3, 19, 3);
    ctx.fillRect(x + 7, y - 9, 11, 6);
    ctx.fillRect(x + 11, y - 16, 3, 7);
    ctx.fillStyle = lit ? '#56688a' : '#172132';
    ctx.fillRect(x, y + 3, 2, 60);
    ctx.fillStyle = '#080c14';
    ctx.fillRect(x + 8, y + 12, 9, 22);
    ctx.fillStyle = Math.floor(s.time * 3 + n * 1.7) % 5 ? '#8a5f26' : '#5e4320';
    ctx.fillRect(x + 11, y + 20, 3, 5);
  }
  for (let y = -40; y < 350; y += 28) {
    const py = y - (s.camera % 28);
    for (const px of [16, 448]) {
      ctx.fillStyle = lit ? '#4a5a78' : '#1a2434';
      ctx.fillRect(px, py, 16, 28);
      ctx.fillStyle = lit ? '#8fa2c2' : '#34445a';
      ctx.fillRect(px + 2, py + 1, 13, 2);
      ctx.fillStyle = '#0c121c';
      ctx.fillRect(px, py + 25, 16, 3);
      ctx.fillRect(px + (((y + 40) / 28) % 2 ? 5 : 10), py + 3, 1, 22);
    }
  }
  for (let n = 0; n < 5; n++) {
    const bx = n % 2 ? 407 : 55,
      by = ((n * 173 - s.camera * 0.6) % 520) - 90,
      flutter = Math.round(Math.sin(s.time * 5 + n * 2) * 2 + storm.wind * 8);
    ctx.fillStyle = '#2c3646';
    ctx.fillRect(bx - 2, by - 3, 16, 3);
    ctx.fillStyle = '#4a1f2a';
    ctx.fillRect(bx, by, 12, 14);
    ctx.fillRect(bx + Math.round(flutter / 2), by + 14, 12, 12);
    ctx.fillStyle = '#6b2c36';
    ctx.fillRect(bx + 2, by + 2, 2, 10);
    ctx.fillStyle = '#4a1f2a';
    ctx.fillRect(bx + flutter, by + 26, 5, 9);
    ctx.fillRect(bx + flutter + 8, by + 26, 4, 6);
  }
}
export function drawGloom(ctx, storm, lamp) {
  const strength = 1 - storm.power;
  if (strength <= 0) return;
  const alpha = Math.round(strength * 0x4c)
    .toString(16)
    .padStart(2, '0');
  ctx.fillStyle = `${STORM.gloom}${alpha}`;
  for (const reach of [1, 1.35, 1.8]) {
    ctx.beginPath();
    ctx.rect(0, 0, 480, 320);
    if (lamp) steppedPath(ctx, Math.round(lamp.x), Math.round(lamp.y), Math.round(lamp.r * reach));
    ctx.fill('evenodd');
  }
}
export function drawFlash(ctx, storm) {
  if (storm.power <= 0) return;
  const alpha = Math.round(storm.power * 0x26)
    .toString(16)
    .padStart(2, '0');
  ctx.fillStyle = `#b8c8e8${alpha}`;
  ctx.fillRect(0, 59, 480, 241);
}
export function drawRain(ctx, s, storm) {
  const count = STORM.streaks[s.level - 1],
    lean = Math.round(storm.wind * 12);
  for (let n = 0; n < count; n++) {
    const speed = 360 + noise(n + 50) * 180,
      fall = noise(n + 9) * 260 + s.time * speed,
      drop = fall % 250,
      y = 56 + drop,
      x = (noise(n + Math.floor(fall / 250) * 0.37) * 560 + drop * storm.wind + 560) % 560;
    if (n % 6 === 0) {
      ctx.fillStyle = `${STORM.sleet}b0`;
      ctx.fillRect(Math.round(x) - 40, Math.round(y), 2, 2);
    } else {
      ctx.fillStyle = `${STORM.rain}66`;
      ctx.fillRect(Math.round(x) - 40, Math.round(y), 1, 5);
      ctx.fillRect(Math.round(x) - 40 + Math.sign(lean), Math.round(y) + 5, 1, 4);
    }
  }
}
export function drawSparks(ctx, time, x, y, count, wind) {
  for (let n = 0; n < count; n++) {
    const rise = (time * (22 + n * 7) + n * 13) % 34,
      sway = Math.round(Math.sin(time * 3 + n * 2.1) * 3 + wind * rise * 0.5);
    ctx.fillStyle = rise < 12 ? '#ffd98a' : rise < 24 ? '#e8873a' : '#8a4a26';
    ctx.fillRect(
      Math.round(x) + sway + (n % 2 ? 3 : -3),
      Math.round(y - rise),
      1,
      rise < 12 ? 2 : 1,
    );
  }
}
