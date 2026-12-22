import { clamp } from '../shared/utils.js';

export const MAX_RETURN_CHARGE = 2;
export const RETURN_SHARDS = Object.freeze([0, 2, 5]);
export const RETURN_RECOIL = 0.25;
export const SCOPE_FLASH = 0.3;
export const PLATE_NOTE = 0.9;
const SHARD_SPEED = 340,
  SHARD_FAN = 45,
  SHARD_GAP = 9,
  SHARD_LIFE = 1;

export const newPlateLog = () => ({
  raises: 0,
  catches: 0,
  launches: 0,
  breaks: 0,
  lapses: 0,
  refusals: 0,
});
export const returnShards = (charge) =>
  RETURN_SHARDS[clamp(Math.floor(Number(charge)) || 0, 0, MAX_RETURN_CHARGE)];

export function raisePlate(s) {
  s.barrier = 0.9;
  s.barrierCooldown = 5;
  s.barrierHp = 3;
  s.barrierCharge = 0;
  s.plateNote = 0;
  s.plateLog.raises++;
}
export function refusePlate(s, kind) {
  s.plateNote = PLATE_NOTE;
  s.plateNoteKind = kind;
  s.plateLog.refusals++;
}
export function launchPlate(s) {
  const count = returnShards(s.barrierCharge);
  if (!count) {
    refusePlate(s, 'empty');
    return;
  }
  const centre = clamp(s.ship.x, 32, 448),
    half = (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    const k = i - half;
    s.volley.push({
      id: s.nextId++,
      x: centre + k * SHARD_GAP,
      y: 264 + Math.abs(k) * 2,
      vx: k * SHARD_FAN,
      vy: -SHARD_SPEED,
      w: 6,
      h: 6,
      damage: 1,
      hp: 1,
      owner: 0,
      life: SHARD_LIFE,
      shard: true,
    });
  }
  s.barrier = 0;
  s.barrierWidth = 0;
  s.barrierHp = 0;
  s.barrierCharge = 0;
  s.plateNote = 0;
  s.fireCooldown = Math.max(s.fireCooldown, RETURN_RECOIL);
  s.lastVolley = count;
  s.scopeFlash = SCOPE_FLASH;
  s.flashX = centre;
  s.plateLog.launches++;
}
export function lapsePlate(s) {
  if (s.barrier > 0 || s.barrierCharge <= 0) return;
  s.barrierCharge = 0;
  s.plateLog.lapses++;
}
export function strikePlate(s, damage, caught) {
  if (damage <= 0) return;
  if (s.barrierHp <= 0) {
    s.barrierCharge = 0;
    s.plateLog.breaks++;
  } else if (caught > 0 && s.barrier > 0) {
    s.barrierCharge = Math.min(MAX_RETURN_CHARGE, s.barrierCharge + caught);
    s.plateLog.catches++;
  }
}
