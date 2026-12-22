import { CELL, OX, OY } from './bomb-garden-rules.js';

export const MAX_MOTES = 160,
  MAX_RINGS = 12;
export const PETALS = Object.freeze([
  '#ff7fb0',
  '#ffd84a',
  '#fff7e6',
  '#b48cff',
  '#ff6b5e',
  '#ff9d3c',
]);
const LEAVES = ['#62c94f', '#8fe06a', '#e0ad66', '#3f9a46'],
  DROPS = ['#4fb3dc', '#c9f1ff', '#2f9fd8'],
  KIND = {
    petal: { gravity: 60, drag: 2.2, sway: 26 },
    leaf: { gravity: 150, drag: 1.2, sway: 12 },
    drop: { gravity: 320, drag: 0.4, sway: 0 },
    steam: { gravity: -38, drag: 1.6, sway: 8 },
    dust: { gravity: -10, drag: 3, sway: 0 },
  };

export function createFx() {
  let seed = 0x2f6e2b1,
    motes = [],
    rings = [],
    shake = 0,
    clock = 0;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const centre = (x, y) => [OX + x * CELL + 15, OY + y * CELL + 15];
  const burst = (x, y, count, kind, colors, speed, life, lift = 0) => {
    const [cx, cy] = centre(x, y);
    for (let n = 0; n < count; n++) {
      const angle = random() * Math.PI * 2,
        pace = speed * (0.35 + random() * 0.65);
      motes.push({
        kind,
        color: colors[Math.floor(random() * colors.length)],
        x: cx + Math.cos(angle) * 4,
        y: cy + Math.sin(angle) * 4,
        vx: Math.cos(angle) * pace,
        vy: Math.sin(angle) * pace - lift,
        life: life * (0.6 + random() * 0.4),
        span: life,
        phase: random() * 6.28,
        size: kind === 'drop' || kind === 'dust' ? 2 : 3,
      });
    }
    if (motes.length > MAX_MOTES) motes.splice(0, motes.length - MAX_MOTES);
  };
  const ring = (x, y, color, span) => {
    rings.push({ x, y, color, life: span, span });
    if (rings.length > MAX_RINGS) rings.splice(0, rings.length - MAX_RINGS);
  };
  return {
    petals: (x, y) => burst(x, y, 3, 'petal', PETALS, 95, 0.85, 30),
    leaves: (x, y) => burst(x, y, 7, 'leaf', LEAVES, 110, 0.7, 60),
    splash(x, y) {
      burst(x, y, 10, 'drop', DROPS, 90, 0.55, 80);
      ring(x, y, '#c9f1ff', 0.7);
    },
    steam: (x, y) => burst(x, y, 6, 'steam', ['#eefaff', '#c9f1ff'], 30, 0.8, 10),
    tap: (x, y) => burst(x, y, 4, 'dust', ['#e7c79a', '#c79763'], 45, 0.35, 0),
    blast(strength) {
      shake = Math.max(shake, strength);
    },
    clear() {
      motes = [];
      rings = [];
      shake = 0;
    },
    step(dt) {
      clock += dt;
      shake = Math.max(0, shake - dt);
      for (const m of motes) {
        const rule = KIND[m.kind];
        m.life -= dt;
        m.vx -= m.vx * rule.drag * dt;
        m.vy += (rule.gravity - m.vy * rule.drag) * dt;
        m.x += (m.vx + Math.sin(clock * 7 + m.phase) * rule.sway) * dt;
        m.y += m.vy * dt;
      }
      motes = motes.filter((m) => m.life > 0);
      for (const r of rings) r.life -= dt;
      rings = rings.filter((r) => r.life > 0);
    },
    view: () => ({ motes, rings, shake, clock }),
  };
}
