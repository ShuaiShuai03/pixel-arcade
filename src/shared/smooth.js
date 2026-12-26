export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const rgba = (hex, alpha) => `rgba(${channels(hex).join(',')},${alpha})`;
export function mix(a, b, t) {
  const p = channels(a),
    q = channels(b);
  return `#${p
    .map((v, i) =>
      Math.round(lerp(v, q[i], Math.max(0, Math.min(1, t))))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
export const SANS = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
export const SERIF = 'Georgia, "Songti SC", "SimSun", serif';
export function label(ctx, text, x, y, options = {}) {
  const { size = 13, color = '#ffffff', align = 'left', weight = 600, font = SANS } = options;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
export function wrapLines(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.match(
    /[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+\s*|\s+/g,
  ) ?? []) {
    if (
      line &&
      ctx.measureText(line + word.trimEnd()).width > width &&
      !/^[，。！？、；：]$/.test(word)
    ) {
      lines.push(line.trimEnd());
      line = word;
    } else line += word;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}
export function roundRect(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function disc(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.fill();
}
export function glow(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.4, rgba(color, alpha * 0.35));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
export function vertical(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}
export function curve(ctx, points, closed = false) {
  const n = points.length;
  ctx.beginPath();
  if (closed) {
    const last = points[n - 1],
      first = points[0];
    ctx.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
    for (let i = 0; i < n; i++) {
      const p = points[i],
        q = points[(i + 1) % n];
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    ctx.closePath();
    return;
  }
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < n - 1; i++) {
    const p = points[i],
      q = points[i + 1];
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.lineTo(points[n - 1][0], points[n - 1][1]);
}
export class Sparks {
  constructor(limit = 120) {
    this.limit = limit;
    this.items = [];
  }
  burst(random, x, y, color, count = 10, speed = 60, life = 0.7) {
    for (let i = 0; i < count && this.items.length < this.limit; i++) {
      const a = random() * TAU,
        v = speed * (0.3 + random() * 0.7);
      this.items.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        size: 1 + random() * 2,
        color,
        life,
        age: 0,
      });
    }
  }
  update(dt, gravity = 0) {
    for (const p of this.items) {
      p.age += dt;
      p.vy += gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.items = this.items.filter((p) => p.age < p.life);
  }
  draw(ctx) {
    for (const p of this.items) {
      const k = 1 - p.age / p.life;
      disc(ctx, p.x, p.y, p.size * k + 0.3, rgba(p.color, k));
    }
  }
}
