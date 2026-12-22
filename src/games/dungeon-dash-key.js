import {
  HALF,
  SPIKE_REACH,
  TILE,
  blocked,
  cellAt,
  fieldFrom,
  sight,
} from './dungeon-dash-world.js';
import { ALERT_TIME, wakeAll } from './dungeon-dash-foes.js';

export const SET_KEY_CODE = 'KeyQ';
export const PETRIFY = 0.6;
export const KEY_REACH = 14;
export const KEY_CLEAR = 22;
export const KEG_ROOM = 16;
export const REFUSAL_QUIET = 0.5;
export const TEASE = 60;
export const WARD = 60;
const GATE_ROOM = TILE / 2 + HALF;

export const isStatue = (e) => e.wake === 'key';
export const freezable = (e) => isStatue(e) && !e.wounded && e.state !== 'sleep';
const committed = (e) => e.state === 'windup' || e.state === 'active';
export const stoneCount = (s) => s.enemies.filter((e) => isStatue(e) && e.state === 'sleep').length;
export const lurable = (e) => !isStatue(e) && e.type !== 'archer';
const seesSpot = (s, e, field, spot) => {
  const [cx, cy] = cellAt(e.x, e.y);
  return (field[cy]?.[cx] ?? 1000) < 1000 && sight(s, e.x, e.y, spot.x, spot.y);
};
export const baitCount = (s) =>
  s.enemies.filter((e) => lurable(e) && e.state !== 'sleep' && seesSpot(s, e, s.path, s.player))
    .length;
export const luredCount = (s) => s.enemies.filter((e) => e.lured).length;
export const guardingCount = (s) => s.enemies.filter((e) => e.guarding).length;
const say = (s, en, zh, time = 1.5) => {
  s.toast = { en, zh, time };
};

export function freshKeyState() {
  return { keyDown: false, keyArmed: true, petrify: 0, keySets: 0, keyNag: 0, keyPath: [] };
}
export function keySpot(s) {
  if (!s.hasKey) return s.keyDown ? 'resting' : 'none';
  const { x, y } = s.player,
    [cx, cy] = cellAt(x, y);
  if (s.tiles[cy]?.[cx] !== 0 || blocked(s, x, y)) return 'wall';
  if (
    s.hazards.some(
      (h) => !h.disabled && Math.abs(x - h.x) < SPIKE_REACH && Math.abs(y - h.y) < SPIKE_REACH,
    )
  )
    return 'spikes';
  if (
    s.gates.some(
      (g) =>
        Math.abs(x - (30 + g.cx * TILE)) < GATE_ROOM &&
        Math.abs(y - (40 + g.cy * TILE)) < GATE_ROOM,
    )
  )
    return 'gate';
  if (s.kegs.some((k) => Math.hypot(k.x - x, k.y - y) < KEG_ROOM)) return 'keg';
  return 'ok';
}
const REFUSAL = {
  none: ['No key in hand to set down', '手里没有钥匙可放'],
  resting: ['The key is on the floor: walk onto it to lift it', '钥匙在地上，走上去即可拿起'],
  wall: ['No open floor here for the key', '这里没有空地放钥匙'],
  spikes: ['Not on the spikes: step off the plate first', '不能放在尖刺上，先离开尖刺板'],
  gate: ['Not in a gateway: step clear of the gate', '不能放在闸门口，先走开一步'],
  keg: ['Not beside a powder keg: step away first', '不能放在火药桶旁，先走开一步'],
};
function glint(s, x, y, kind) {
  s.particles.push({ x, y, life: 0.4, kind });
}
function scanLure(s) {
  s.keyPath = fieldFrom(s, s.key.x, s.key.y);
  let taken = 0;
  for (const e of s.enemies) {
    if (e.lured || !lurable(e) || e.state === 'sleep' || !seesSpot(s, e, s.keyPath, s.key))
      continue;
    e.lured = true;
    e.alert = 0;
    taken++;
  }
  return taken;
}
function endLure(s) {
  s.keyPath = [];
  for (const e of s.enemies) {
    e.lured = false;
    e.guarding = false;
    e.alert = 0;
  }
}
function stepLure(s, h, rerouted) {
  if (rerouted) scanLure(s);
  const { player, key } = s,
    heroAtKey =
      Math.hypot(key.x - player.x, key.y - player.y) < WARD &&
      sight(s, key.x, key.y, player.x, player.y);
  for (const e of s.enemies) {
    if (!e.lured) continue;
    if (
      heroAtKey ||
      (Math.hypot(e.x - player.x, e.y - player.y) < TEASE && sight(s, e.x, e.y, player.x, player.y))
    )
      e.alert = ALERT_TIME;
    else e.alert = Math.max(0, (e.alert || 0) - h);
    e.guarding = e.alert === 0;
  }
}
export function setKeyDown(s, env) {
  const spot = keySpot(s);
  if (spot !== 'ok') {
    say(s, ...REFUSAL[spot]);
    if (s.keyNag === 0) {
      s.keyNag = REFUSAL_QUIET;
      env.sound('keyRefuse');
    }
    return false;
  }
  s.hasKey = false;
  s.keyDown = true;
  s.keyArmed = false;
  s.keySets++;
  s.key = { x: s.player.x, y: s.player.y };
  const statues = s.enemies.filter(isStatue),
    turning = statues.some(freezable);
  s.petrify = turning ? PETRIFY : 0;
  const baited = scanLure(s);
  if (turning && baited)
    say(
      s,
      `Key set down: unhurt statues turn to stone, ${baited} ${baited === 1 ? 'guard comes' : 'guards come'} to it`,
      `钥匙已放下，未受伤的雕像变回石头，${baited}名守卫转去看守`,
      2.5,
    );
  else if (turning)
    say(s, 'Key set down: unhurt statues turn to stone', '钥匙已放下，未受伤的雕像变回石头');
  else if (baited)
    say(
      s,
      `Key set down as bait: ${baited} ${baited === 1 ? 'guard breaks' : 'guards break'} off to guard it`,
      `钥匙已放下当诱饵：${baited}名守卫转去看守它`,
      2.5,
    );
  else if (statues.some((e) => e.state !== 'sleep'))
    say(s, 'Key set down: wounded statues stay awake', '钥匙已放下，受伤的雕像不会石化');
  else say(s, 'Key set down: walk onto it to lift it again', '钥匙已放下，走上去即可重新拿起');
  glint(s, s.key.x, s.key.y, 'glint');
  env.sound('keyDown');
  return true;
}
export function liftKey(s, env) {
  const first = !s.keyDown,
    statues = s.enemies.filter(isStatue),
    woken = statues.filter((e) => e.state === 'sleep');
  s.hasKey = true;
  s.keyDown = false;
  s.keyArmed = true;
  s.petrify = 0;
  if (first) s.score += 100;
  const released = luredCount(s);
  endLure(s);
  wakeAll(s, 'key');
  for (const e of woken) glint(s, e.x, e.y, 'dust');
  if (first && statues.length)
    say(
      s,
      'Statues wake! Q sets the key down: unhurt ones turn to stone',
      '雕像苏醒！按Q放下钥匙，未受伤的雕像会变回石头',
      4,
    );
  else if (first && s.enemies.some(lurable))
    say(
      s,
      'Key found. Q sets it down as bait: guards break off to guard it',
      '找到钥匙。按Q放下当诱饵：守卫会转去看守它',
      4,
    );
  else if (first)
    say(s, 'Key found: head for the exit (Q sets it down)', '找到钥匙，前往出口（按Q可放下）', 2.5);
  else if (woken.length) say(s, 'Key lifted: the statues wake', '拿起钥匙，雕像再次苏醒');
  else if (released)
    say(s, 'Key lifted: the guards are after you again', '拿起钥匙，守卫又冲你来了');
  else say(s, 'Key back in hand', '钥匙回到手中');
  env.sound(woken.length ? 'stoneWake' : 'keyUp');
}
export function keyInReach(s) {
  return (
    !s.hasKey &&
    (!s.keyDown || s.keyArmed) &&
    Math.hypot(s.key.x - s.player.x, s.key.y - s.player.y) <= KEY_REACH &&
    sight(s, s.key.x, s.key.y, s.player.x, s.player.y)
  );
}
function harden(s, env) {
  let turned = 0;
  for (const e of s.enemies) {
    if (!freezable(e) || committed(e)) continue;
    e.state = 'sleep';
    e.timer = 0;
    e.struck = false;
    turned++;
    glint(s, e.x, e.y, 'dust');
  }
  if (!turned) return;
  const stone = stoneCount(s);
  say(
    s,
    `${stone} ${stone === 1 ? 'statue stands' : 'statues stand'} as stone until the key is lifted`,
    `${stone}座雕像已石化，拿起钥匙才会再醒`,
  );
  env.sound('stoneSet');
}
export function stepKey(s, h, env, rerouted) {
  s.keyNag = Math.max(0, s.keyNag - h);
  if (!s.keyDown) return;
  if (!s.keyArmed && Math.hypot(s.key.x - s.player.x, s.key.y - s.player.y) > KEY_CLEAR)
    s.keyArmed = true;
  if (s.petrify > 0) s.petrify = Math.max(0, s.petrify - h);
  if (s.petrify === 0) harden(s, env);
  stepLure(s, h, rerouted);
}
const guardWord = (n) => (n === 1 ? 'guard' : 'guards');
export function keyNote(s) {
  if (s.hasKey) {
    if (keySpot(s) !== 'ok')
      return { en: 'Key: in hand, no room here', zh: '钥匙：在手，此处不能放' };
    if (s.enemies.some(freezable))
      return { en: 'Key: in hand, Q stills the statues', zh: '钥匙：在手，按Q让雕像石化' };
    const bait = baitCount(s);
    return bait
      ? {
          en: `Key: in hand, Q baits ${bait} ${guardWord(bait)}`,
          zh: `钥匙：在手，按Q可引开${bait}名守卫`,
        }
      : { en: 'Key: in hand, Q sets it down', zh: '钥匙：在手，按Q可放下' };
  }
  if (!s.keyDown) return { en: 'Key: not found', zh: '钥匙：尚未找到' };
  const stone = stoneCount(s),
    lured = luredCount(s),
    guarding = guardingCount(s),
    en = ['Key: set down'],
    zh = ['钥匙：已放下'];
  if (s.enemies.some(freezable)) {
    en.push('statues hardening');
    zh.push('雕像正在石化');
  } else if (stone) {
    en.push(`${stone} ${stone === 1 ? 'statue' : 'statues'} stone`);
    zh.push(`${stone}座雕像石化`);
  }
  if (lured) {
    en.push(`${guarding} of ${lured} ${guardWord(lured)} guarding it`);
    zh.push(`${lured}名守卫中${guarding}名在看守`);
  }
  return { en: en.join(', '), zh: zh.join('，') };
}
export function keyHint(s) {
  if (s.hasKey) {
    if (keySpot(s) !== 'ok') return null;
    if (s.enemies.some(freezable))
      return {
        en: 'Q: set the key down, unhurt statues turn back to stone',
        zh: 'Q放下钥匙，未受伤的雕像变回石头',
      };
    return baitCount(s)
      ? {
          en: 'Q: set the key down as bait, guards leave you to guard it',
          zh: 'Q放下钥匙当诱饵，守卫会放开你去看守它',
        }
      : {
          en: 'Space: sword · K: dodge · E: use · H: heal · Q: key',
          zh: '空格挥剑 · K闪避 · E使用 · H喝药 · Q放钥匙',
        };
  }
  if (!s.keyDown) return null;
  if (stoneCount(s) || s.enemies.some(freezable))
    return {
      en: 'Walk onto the key to lift it: the statues will wake',
      zh: '走到钥匙上即可拿起，雕像会随之苏醒',
    };
  return luredCount(s)
    ? {
        en: 'Guards hold the key: come near it or them and they turn on you',
        zh: '守卫看守着钥匙：靠近钥匙或守卫，他们就会转而攻击你',
      }
    : { en: 'Walk onto the key to lift it again', zh: '走到钥匙上即可重新拿起' };
}
