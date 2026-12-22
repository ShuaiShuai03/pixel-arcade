import { clamp } from '../shared/utils.js';
import { hullRects } from './sky-raiders-sprites.js';
import { hitEnemy } from './sky-raiders-step.js';
import { MINE } from './sky-raiders-mines.js';

export const VENT = {
  heat: 80,
  rearm: 60,
  recovery: 0.9,
  stall: 3,
  reach: 100,
  mouth: 8,
  flare: 0.5,
  spread: 0.12,
  life: 0.3,
  damage: 4,
  kick: 70,
  refuse: 0.5,
  shake: 0.25,
  embers: 14,
};
export const VENT_KEYS = ['KeyV', 'KeyL'];
export const MUZZLE_OFFSET = 19;
const PARTICLE_CAP = 160;
const EMBER_COLORS = ['#fff1b8', '#ffb347', '#ff7a3c'];

export const createVent = () => ({
  ready: false,
  aimed: false,
  chirped: false,
  recover: 0,
  rest: 0,
  stalled: false,
  refuse: 0,
  denied: '',
  wasDown: false,
  used: 0,
  burns: 0,
});

export const flameReach = (flame) =>
  VENT.reach * Math.min(1, (flame.max - flame.life) / VENT.spread);
export const flameHalfWidth = (distance) => VENT.mouth + VENT.flare * distance;

export function flameTouches(flame, rect) {
  const top = Math.max(rect.y, flame.y - flameReach(flame)),
    bottom = Math.min(rect.y + rect.h, flame.y);
  if (top > bottom) return false;
  const aside = Math.abs(flame.x - clamp(flame.x, rect.x, rect.x + rect.w));
  return aside <= flameHalfWidth(flame.y - top);
}
const mineBox = (mine) => ({
  x: mine.x - mine.r,
  y: mine.y - mine.r,
  w: 2 * mine.r,
  h: 2 * mine.r,
});
function burnParts(enemy, flame) {
  const touched = hullRects(enemy).filter((rect) => flameTouches(flame, rect));
  if (!touched.length) return null;
  const mounts = ['l', 'r'].filter(
    (part) => enemy.parts?.[part] > 0 && touched.some((rect) => rect.part === part),
  );
  if (mounts.length) return mounts;
  return enemy.boss ? [] : ['h'];
}
export const fuelInSight = (s) =>
  s.enemies.some((e) => !e.dead && (!e.boss || e.parts?.l > 0 || e.parts?.r > 0)) ||
  s.mines.some((mine) => mine.fuse < 0);
function flameFindsFuel(s) {
  const probe = { x: s.player.x, y: s.player.y - MUZZLE_OFFSET, max: VENT.life, life: 0 };
  return (
    s.enemies.some((enemy) => !enemy.dead && burnParts(enemy, probe)?.length > 0) ||
    s.mines.some((mine) => mine.fuse < 0 && flameTouches(probe, mineBox(mine)))
  );
}

export function shotCue(s) {
  if (s.player.overheated) return 'overheat';
  if (s.player.heat < VENT.heat) return 'shoot';
  if (s.vent.chirped) return 'shootHot';
  s.vent.chirped = true;
  return 'ventReady';
}

function openVent(s, env) {
  const p = s.player,
    v = s.vent;
  s.flames.push({
    id: s.nextId++,
    x: p.x,
    y: p.y - MUZZLE_OFFSET,
    life: VENT.life,
    max: VENT.life,
    bit: false,
    hit: [],
  });
  p.heat = 0;
  p.vy += VENT.kick;
  v.recover = VENT.stall;
  v.rest = VENT.stall;
  v.stalled = false;
  v.ready = false;
  v.aimed = false;
  v.chirped = false;
  v.refuse = 0;
  v.denied = '';
  v.used++;
  s.shake = VENT.shake;
  for (let n = 0; n < VENT.embers; n++)
    s.particles.push({
      x: p.x + (env.random() - 0.5) * 2 * VENT.mouth,
      y: p.y - MUZZLE_OFFSET,
      vx: (env.random() - 0.5) * 150,
      vy: -(140 + env.random() * 200),
      life: 0.4,
      color: EMBER_COLORS[n % EMBER_COLORS.length],
    });
  if (s.particles.length > PARTICLE_CAP) s.particles.splice(0, s.particles.length - PARTICLE_CAP);
  env.sound('vent');
}

function refuse(s, env) {
  const v = s.vent;
  if (v.refuse > 0) return;
  v.refuse = VENT.refuse;
  v.denied = s.player.overheated ? 'overheated' : v.recover > 0 ? 'recovering' : 'cold';
  env.sound('ventDeny');
}

export function ventTick(s, h, input, env) {
  const v = s.vent,
    p = s.player,
    down = input.held(...VENT_KEYS),
    press = input.pressed(...VENT_KEYS) || (down && !v.wasDown);
  v.wasDown = down;
  if (v.recover > 0) {
    v.recover = Math.max(0, v.recover - h);
    if (v.recover === 0) {
      v.stalled = false;
      env.sound('ventCool');
    }
  }
  v.refuse = Math.max(0, v.refuse - h);
  if (v.refuse === 0) v.denied = '';
  if (p.heat < VENT.rearm) v.chirped = false;
  v.ready = p.heat >= VENT.heat && !p.overheated && v.recover === 0;
  v.aimed = v.ready && flameFindsFuel(s);
  if (!press) return;
  if (v.ready) openVent(s, env);
  else refuse(s, env);
}

function bite(s, flame) {
  if (flame.bit) return;
  flame.bit = true;
  s.vent.burns++;
  s.vent.recover = Math.min(s.vent.recover, VENT.recovery);
  s.vent.rest = VENT.recovery;
}
function scorch(s, env, enemy, flame) {
  const parts = burnParts(enemy, flame);
  if (!parts) return;
  flame.hit.push(enemy.id);
  if (!parts.length) {
    hitEnemy(s, env, enemy, 0, 'h', false, false);
    return;
  }
  for (const part of parts) hitEnemy(s, env, enemy, VENT.damage, part, true);
  bite(s, flame);
}

export function stepFlames(s, env, h) {
  s.shake = Math.max(0, s.shake - h);
  if (!s.flames.length) return;
  for (const flame of s.flames) {
    flame.life -= h;
    flame.x = s.player.x;
    flame.y = s.player.y - MUZZLE_OFFSET;
    for (const enemy of s.enemies)
      if (!enemy.dead && !flame.hit.includes(enemy.id)) scorch(s, env, enemy, flame);
    for (const mine of s.mines)
      if (mine.fuse < 0 && flameTouches(flame, mineBox(mine))) {
        mine.fuse = MINE.chain;
        bite(s, flame);
      }
    if (flame.life <= 0 && !flame.bit) {
      s.vent.stalled = true;
      env.sound('ventStall');
    }
  }
  s.flames = s.flames.filter((flame) => flame.life > 0);
}
