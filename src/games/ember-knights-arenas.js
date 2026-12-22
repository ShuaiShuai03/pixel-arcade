import { background } from '../shared/utils.js';
import { FLOOR } from './ember-knights-physics.js';

const SOOT = '#120d0b';
const MOTE_COLORS = ['#ffd27a', '#ffb45a', '#ff8a3a', '#e0672f', '#a8402a'];

function drawWalls(ctx, wall) {
  ctx.fillStyle = wall;
  ctx.fillRect(0, 70, 480, 157);
  ctx.fillStyle = '#150e0bb4';
  ctx.fillRect(0, 70, 480, 157);
  for (let y = 76; y < 223; y += 20) {
    ctx.fillStyle = '#07040366';
    ctx.fillRect(0, y, 480, 1);
    for (let x = (Math.floor(y / 20) % 2) * 25; x < 480; x += 50) ctx.fillRect(x, y, 1, 20);
  }
  for (let n = 0; n < 6; n++) {
    ctx.fillStyle = `#ff7a2e${['24', '1c', '15', '0f', '0a', '06'][n]}`;
    ctx.fillRect(0, 213 - n * 14, 480, 14);
  }
}
function drawTorches(ctx, time) {
  for (const x of [17, 441]) {
    const flicker = Math.floor(Math.sin(time * 9 + x) * 2),
      cx = x + 11;
    for (let n = 0; n < 4; n++) {
      ctx.fillStyle = `#ff8a3a${['0c', '12', '1a', '26'][n]}`;
      const r = 46 - n * 10 + flicker;
      ctx.fillRect(cx - r, 132 - r, r * 2, r * 2);
    }
    ctx.fillStyle = '#2b211d';
    ctx.fillRect(x, 90, 22, 169);
    ctx.fillRect(x - 3, 88, 28, 8);
    ctx.fillStyle = '#3d2f28';
    ctx.fillRect(x + 2, 96, 3, 163);
    ctx.fillStyle = '#6e4a30';
    ctx.fillRect(x + 4, 141, 14, 6);
    ctx.fillStyle = '#e0672f';
    ctx.fillRect(x + 5, 124 + flicker, 11, 18 - flicker);
    ctx.fillStyle = '#ffb45a';
    ctx.fillRect(x + 7, 126 + flicker, 7, 16 - flicker);
    ctx.fillStyle = '#fff1c7';
    ctx.fillRect(x + 9, 132, 3, 9);
  }
}
function drawFloor(ctx, time) {
  ctx.fillStyle = '#6b4a36';
  ctx.fillRect(0, FLOOR, 480, 2);
  ctx.fillStyle = '#3d2c24';
  ctx.fillRect(0, FLOOR + 2, 480, 5);
  ctx.fillStyle = '#1c1411';
  ctx.fillRect(0, FLOOR + 7, 480, 53);
  for (let y = 271; y < 320; y += 15)
    for (let x = (y % 2) * 22; x < 480; x += 44) {
      ctx.strokeStyle = '#33251e';
      ctx.strokeRect(x, y, 43, 14);
    }
  for (let n = 0; n < 9; n++) {
    const glow = 0.5 + 0.5 * Math.sin(time * 1.7 + n * 2.1);
    ctx.fillStyle = glow > 0.6 ? '#e0672f' : glow > 0.25 ? '#a8402a' : '#5c2418';
    ctx.fillRect((n * 113 + 37) % 452, 270 + ((n * 15) % 45), 14 + ((n * 7) % 12), 1);
    ctx.fillRect(((n * 113 + 37) % 452) + 6, 271 + ((n * 15) % 45), 2, 3);
  }
}
function drawMotes(ctx, time) {
  for (let n = 0; n < 30; n++) {
    if (Math.floor(time * 5 + n * 1.7) % 6 === 0) continue;
    const speed = 13 + ((n * 7) % 19),
      rise = (time * speed + n * 41) % 188,
      x = ((n * 73 + 29) % 472) + Math.sin(time * 0.9 + n) * 7 + 4;
    ctx.fillStyle = MOTE_COLORS[Math.min(4, Math.floor(rise / 40))];
    const size = rise < 70 && n % 3 === 0 ? 2 : 1;
    ctx.fillRect(Math.round(x), Math.round(FLOOR - 2 - rise), size, size);
  }
  for (let n = 0; n < 10; n++) {
    const rise = (time * (20 + ((n * 5) % 11)) + n * 17) % 52,
      x = (n % 2 ? 452 : 28) + Math.sin(time * 2.3 + n * 1.3) * (4 + rise / 6);
    ctx.fillStyle = MOTE_COLORS[Math.min(4, Math.floor(rise / 11))];
    ctx.fillRect(Math.round(x), Math.round(124 - rise), 1, 1);
  }
}

const SCENES = {
  courtyard(ctx, time) {
    ctx.fillStyle = '#ff9d4a77';
    ctx.fillRect(317, 90, 34, 29);
    ctx.fillRect(321, 86, 26, 37);
    ctx.fillStyle = '#ffd08a88';
    ctx.fillRect(325, 94, 18, 21);
    ctx.fillStyle = '#150e0b';
    ctx.fillRect(333, 86, 2, 37);
    ctx.fillRect(317, 104, 34, 2);
    battlements(ctx, '#1b1310');
    for (const x of [230]) {
      ctx.fillStyle = '#2b211d';
      ctx.fillRect(x, 218, 20, 6);
      ctx.fillRect(x + 8, 224, 4, 14);
      ctx.fillStyle = '#ff8a3a';
      ctx.fillRect(x + 3, 213 + Math.floor(Math.sin(time * 7 + x) * 2), 14, 5);
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(x + 7, 214, 6, 3);
    }
  },
  rampart(ctx, time) {
    ctx.fillStyle = '#9fb8c866';
    ctx.fillRect(317, 90, 34, 29);
    ctx.fillRect(321, 86, 26, 37);
    ctx.fillStyle = '#dfe8ea55';
    ctx.fillRect(327, 95, 12, 12);
    battlements(ctx, '#17161b');
    ctx.fillStyle = '#8f878088';
    for (let n = 0; n < 18; n++)
      ctx.fillRect(
        (n * 59 + Math.floor(time * 9)) % 480,
        74 + ((time * (16 + (n % 5) * 4) + n * 29) % 150),
        1,
        1,
      );
  },
  forge(ctx, time) {
    ctx.fillStyle = '#ff7a2e1c';
    ctx.fillRect(140, 110, 200, 140);
    ctx.fillStyle = '#1a1210';
    ctx.fillRect(167, 132, 147, 112);
    ctx.fillStyle = '#8a2f16';
    ctx.fillRect(185, 158, 110, 76);
    for (let n = 0; n < 7; n++) {
      const lift = Math.sin(time * 5 + n) * 6;
      ctx.fillStyle = '#b8431d';
      ctx.fillRect(191 + n * 14, 181 + lift, 9, 52);
      ctx.fillStyle = '#e0672f';
      ctx.fillRect(193 + n * 14, 197 + lift, 5, 36);
    }
    ctx.fillStyle = '#231915';
    ctx.fillRect(177, 203, 125, 7);
    ctx.fillRect(237, 151, 7, 85);
    ctx.fillStyle = '#3d2f28';
    ctx.fillRect(167, 128, 147, 5);
  },
  garden(ctx, time) {
    ctx.fillStyle = '#7a2f3a55';
    ctx.fillRect(176, 107, 123, 87);
    ctx.fillStyle = '#2a161a88';
    ctx.fillRect(184, 114, 107, 80);
    ctx.fillStyle = '#150e0b';
    for (let x = 196; x < 290; x += 22) ctx.fillRect(x, 107, 3, 87);
    ctx.fillRect(176, 148, 123, 3);
    for (const x of [72, 391]) {
      ctx.fillStyle = '#1d1612';
      ctx.fillRect(x, 119, 7, 120);
      for (let n = 0; n < 5; n++) ctx.fillRect(x - 18 + (n % 2) * 6, 137 + n * 17, 40, 5);
      for (let n = 0; n < 9; n++) {
        ctx.fillStyle = Math.floor(time * 3 + n + x) % 4 ? '#e0672f' : '#ffb45a';
        ctx.fillRect(x - 16 + ((n * 13) % 36), 131 + ((n * 23) % 80), 3, 3);
      }
    }
  },
  hall(ctx, time) {
    pillars(ctx);
    for (const x of [143, 296]) {
      ctx.fillStyle = '#6e1f1a';
      ctx.fillRect(x, 84, 40, 72);
      ctx.fillRect(x, 156, 14, 9);
      ctx.fillRect(x + 26, 156, 14, 9);
      ctx.fillStyle = '#c7953e';
      ctx.fillRect(x, 84, 40, 3);
      const sway = Math.floor(Math.sin(time * 2 + x));
      ctx.fillRect(x + 17, 100 + sway, 6, 22);
      ctx.fillRect(x + 14, 106 + sway, 12, 13);
      ctx.fillRect(x + 11, 111 + sway, 18, 6);
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(x + 17, 110 + sway, 6, 7);
    }
  },
  throne(ctx, time) {
    pillars(ctx);
    ctx.fillStyle = `#ffb45a${Math.sin(time * 3) > 0 ? '1f' : '18'}`;
    ctx.fillRect(176, 132, 128, 110);
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(193, 174, 95, 65);
    ctx.fillRect(211, 153, 59, 90);
    ctx.fillStyle = '#c7953e';
    ctx.fillRect(236, 160, 8, 60);
    ctx.fillRect(230, 176, 20, 20);
    ctx.fillRect(211, 149, 59, 4);
    ctx.fillStyle = '#ff8a3a';
    ctx.fillRect(235, 181, 10, 10);
    ctx.fillStyle = '#ffd27a';
    for (let n = 0; n < 3; n++) ctx.fillRect(217 + n * 20, 141, 6, 8);
  },
  cellar(ctx, time) {
    ctx.fillStyle = '#0a0706aa';
    for (const x of [60, 150, 330, 410]) ctx.fillRect(x, 70, 22, 157);
    for (const x of [100, 366]) {
      ctx.fillStyle = '#3d2a1c';
      ctx.fillRect(x, 190, 34, 46);
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(x, 202, 34, 4);
      ctx.fillRect(x, 222, 34, 4);
    }
    ctx.fillStyle = '#6c655f';
    for (const x of [214, 262])
      for (let y = 74; y < 128; y += 8) ctx.fillRect(x + (y % 16 ? 2 : 0), y, 3, 5);
    ctx.fillStyle = '#ff7a2e22';
    ctx.fillRect(206, 196, 68, 44);
    ctx.fillStyle = '#231915';
    ctx.fillRect(222, 224, 36, 14);
    ctx.fillStyle = '#e0672f';
    ctx.fillRect(226, 220 + Math.sin(time * 6), 28, 5);
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(232 + Math.floor(Math.sin(time * 4) * 3), 221, 9, 2);
  },
  bridge(ctx, time) {
    ctx.fillStyle = '#0d0912';
    ctx.fillRect(0, 70, 480, 157);
    ctx.fillStyle = '#ff7a2e14';
    ctx.fillRect(0, 150, 480, 77);
    ctx.fillStyle = '#ff8f4a';
    ctx.fillRect(372, 88, 26, 26);
    ctx.fillStyle = '#ffc98a';
    ctx.fillRect(376, 92, 10, 10);
    ctx.fillStyle = '#0d0912';
    ctx.fillRect(384, 84, 22, 22);
    for (let n = 0; n < 16; n++) {
      ctx.fillStyle = n % 3 ? '#ffb45a' : '#e0672f';
      ctx.fillRect((n * 97) % 470, 78 + ((n * 41) % 70), 1 + (Math.floor(time * 2 + n) % 2), 1);
    }
    ctx.fillStyle = '#17121a';
    for (const x of [30, 150, 290]) {
      ctx.fillRect(x, 150, 46, 77);
      ctx.fillRect(x + 6, 136, 8, 14);
      ctx.fillRect(x + 30, 136, 8, 14);
    }
    ctx.fillStyle = '#ffb45a';
    for (const x of [50, 170, 310]) ctx.fillRect(x, 168, 5, 8);
    ctx.fillStyle = '#2a2026';
    ctx.fillRect(0, 214, 480, 13);
    for (let x = 0; x < 480; x += 30) ctx.fillRect(x, 200, 18, 14);
    ctx.fillStyle = '#e0672f';
    ctx.fillRect(0, 226, 480, 1);
  },
};
function battlements(ctx, color) {
  ctx.fillStyle = color;
  for (let x = 0; x < 480; x += 48) {
    ctx.fillRect(x, 180 - (x % 31), 35, 58 + (x % 31));
    ctx.fillRect(x + 2, 170 - (x % 31), 8, 13);
    ctx.fillRect(x + 25, 170 - (x % 31), 8, 13);
  }
  ctx.fillStyle = '#ff8a3a2a';
  for (let x = 0; x < 480; x += 48) ctx.fillRect(x, 180 - (x % 31), 35, 2);
}
function pillars(ctx) {
  for (const x of [67, 220, 373]) {
    ctx.fillStyle = '#0f0b09aa';
    ctx.fillRect(x, 94, 40, 111);
    ctx.fillRect(x + 7, 85, 26, 124);
    ctx.fillStyle = '#c7953e55';
    ctx.fillRect(x + 18, 100, 4, 99);
    ctx.fillRect(x + 5, 135, 30, 4);
  }
}

export const ARENAS = Object.keys(SCENES);

export function drawMenuEmbers(ctx, time) {
  for (let n = 0; n < 22; n++) {
    const rise = (time * (10 + ((n * 7) % 13)) + n * 53) % 320,
      x = ((n * 67 + 11) % 476) + Math.sin(time * 0.8 + n) * 5 + 2;
    ctx.fillStyle = MOTE_COLORS[Math.min(4, Math.floor(rise / 66))];
    const size = n % 4 ? 1 : 2;
    ctx.fillRect(Math.round(x), Math.round(319 - rise), size, size);
  }
}

export function drawArena(ctx, champion, time) {
  background(ctx, SOOT);
  drawWalls(ctx, champion.color);
  SCENES[champion.arena](ctx, time);
  drawTorches(ctx, time);
  drawFloor(ctx, time);
  drawMotes(ctx, time);
}
