import { drawPixelText as text } from '../shared/utils.js';
import { COMPOUNDS, idealTyre, drawGlyph } from './pixel-rally-tyres.js';

export const LIVERY = Object.freeze({
  plate: '#1d1512',
  red: '#e23a2e',
  yellow: '#f4c430',
  cream: '#fff3d6',
  white: '#f6f1e4',
  ink: '#0d0b0a',
});
const SHIRTS = ['#e23a2e', '#f4c430', '#3fa7c4', '#f6f1e4', '#b565d8', '#5fcf6a'];
const PENNANTS = ['#e23a2e', '#f4c430', '#f6f1e4', '#3fa7c4'];

function person(ctx, x, y, shirt, up) {
  ctx.fillStyle = '#2a2230';
  ctx.fillRect(x - 2, y + 6, 4, 4);
  ctx.fillStyle = shirt;
  ctx.fillRect(x - 2, y, 4, 6);
  ctx.fillRect(x - 4, y + (up ? -3 : 1), 2, 4);
  ctx.fillRect(x + 2, y + (up ? -3 : 1), 2, 4);
  ctx.fillStyle = '#f0c9a0';
  ctx.fillRect(x - 2, y - 4, 4, 4);
}
function crowd(ctx, x, y, n, beat, side) {
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(x - 14, y + 8, 28, 2);
  ctx.fillStyle = '#e23a2e';
  for (let post = 0; post < 3; post++) ctx.fillRect(x - 14 + post * 13, y + 6, 2, 6);
  for (let k = 0; k < 3; k++)
    person(
      ctx,
      x - 9 + k * 9 + side,
      y - 4 + (k % 2) * 2,
      SHIRTS[Math.abs(n + k * 2) % 6],
      (beat + n + k) % 3 === 0,
    );
}
function pennant(ctx, x, y, color, wave) {
  ctx.fillStyle = '#e9e6d6';
  ctx.fillRect(x, y - 22, 2, 28);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y - 22 + wave, 10, 2);
  ctx.fillRect(x + 2, y - 20 + wave, 7, 2);
  ctx.fillRect(x + 2, y - 18 + wave, 4, 2);
}
function orchardTree(ctx, x, y) {
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(x - 2, y + 1, 4, 12);
  ctx.fillStyle = '#2f7a2c';
  ctx.fillRect(x - 10, y - 8, 20, 13);
  ctx.fillRect(x - 7, y - 14, 14, 8);
  ctx.fillStyle = '#58b043';
  ctx.fillRect(x - 6, y - 12, 6, 5);
  ctx.fillStyle = '#e23a2e';
  ctx.fillRect(x - 7, y - 3, 3, 3);
  ctx.fillRect(x + 3, y - 9, 3, 3);
  ctx.fillRect(x + 5, y, 3, 3);
}
function boulder(ctx, x, y) {
  ctx.fillStyle = '#7a4a1c';
  ctx.fillRect(x - 8, y - 3, 17, 11);
  ctx.fillStyle = '#f0c27a';
  ctx.fillRect(x - 5, y - 7, 11, 7);
  ctx.fillStyle = '#fbe3ad';
  ctx.fillRect(x - 3, y - 6, 4, 2);
}
function cone(ctx, x, y) {
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(x - 4, y + 4, 8, 3);
  ctx.fillRect(x - 2, y - 2, 4, 6);
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(x - 2, y + 1, 4, 2);
}
function cedar(ctx, x, y) {
  ctx.fillStyle = '#4a2c16';
  ctx.fillRect(x - 1, y + 4, 3, 10);
  ctx.fillStyle = '#0f4a2c';
  ctx.fillRect(x - 10, y, 20, 6);
  ctx.fillRect(x - 7, y - 6, 14, 6);
  ctx.fillRect(x - 4, y - 12, 8, 6);
  ctx.fillRect(x - 1, y - 17, 3, 5);
  ctx.fillStyle = '#2f8f55';
  ctx.fillRect(x - 8, y + 1, 5, 2);
  ctx.fillRect(x - 5, y - 5, 4, 2);
}
function umbrella(ctx, x, y, color) {
  person(ctx, x, y, '#2a2230', false);
  ctx.fillStyle = color;
  ctx.fillRect(x - 8, y - 9, 16, 3);
  ctx.fillRect(x - 5, y - 12, 10, 3);
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(x - 1, y - 12, 2, 3);
}
function seaRock(ctx, x, y) {
  ctx.fillStyle = '#2b3f5c';
  ctx.fillRect(x - 8, y - 2, 16, 9);
  ctx.fillStyle = '#7f9dc0';
  ctx.fillRect(x - 5, y - 5, 9, 5);
  ctx.fillStyle = '#e8f4ff';
  ctx.fillRect(x - 10, y + 6, 20, 1);
}
function lamp(ctx, x, y, lit) {
  ctx.fillStyle = '#8a8fb5';
  ctx.fillRect(x, y - 22, 2, 30);
  ctx.fillStyle = lit ? '#fff3b0' : '#f4c430';
  ctx.fillRect(x - 4, y - 24, 10, 4);
  ctx.fillStyle = '#fff3b026';
  ctx.fillRect(x - 9, y - 20, 20, 14);
}
function nightTree(ctx, x, y) {
  ctx.fillStyle = '#0b0e24';
  ctx.fillRect(x - 2, y + 1, 4, 13);
  ctx.fillStyle = '#27306a';
  ctx.fillRect(x - 10, y - 7, 20, 13);
  ctx.fillRect(x - 7, y - 14, 14, 8);
  ctx.fillStyle = '#4250a0';
  ctx.fillRect(x - 5, y - 10, 4, 5);
}
function boat(ctx, x, y, n) {
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(x - 8, y + 2, 16, 4);
  ctx.fillStyle = PENNANTS[Math.abs(n) % 4];
  ctx.fillRect(x - 1, y - 10, 2, 12);
  ctx.fillRect(x + 1, y - 10, 6, 3);
  ctx.fillRect(x + 1, y - 7, 4, 3);
}

export function drawRoadside(ctx, s, view) {
  const beat = Math.floor(s.elapsed * 4),
    first = Math.floor((view.z - 8) / 9),
    last = Math.ceil((view.z + 36) / 9);
  for (let n = first; n <= last; n++)
    for (const side of [-1, 1]) {
      const z = n * 9,
        i = view.sectionIndex(z),
        at = view.place(z, side, 3.4 + (Math.abs(n) % 3) * 0.3),
        x = Math.round(at.x),
        y = Math.round(at.y),
        pick = Math.abs(n * 3 + (side > 0 ? 1 : 0)) % 6,
        wave = (beat + n) % 2;
      if (i === 0) {
        if (pick === 0) crowd(ctx, x + side * 8, y, n, beat, side);
        else if (pick === 3) pennant(ctx, x, y, PENNANTS[Math.abs(n) % 4], wave);
        else orchardTree(ctx, x + side * 6, y);
      } else if (i === 1) {
        if (pick === 1) crowd(ctx, x + side * 10, y, n, beat, side);
        else if (pick === 4) cone(ctx, x - side * 8, y);
        else boulder(ctx, x + side * 4, y);
        if (pick === 2) pennant(ctx, x - side * 10, y, PENNANTS[Math.abs(n) % 4], wave);
      } else if (i === 2) {
        const rail = view.place(z, side, 2.2);
        ctx.fillStyle = '#f6f1e4';
        ctx.fillRect(Math.round(rail.x) - 1, y - 6, 3, 8);
        ctx.fillStyle = '#e23a2e';
        ctx.fillRect(Math.round(rail.x) - 1, y - 6, 3, 2);
        if (pick === 0) boat(ctx, x + side * 30, y, n);
      } else if (i === 3) {
        if (pick === 2) crowd(ctx, x + side * 8, y, n, beat, side);
        else if (pick === 5) pennant(ctx, x, y, PENNANTS[Math.abs(n) % 4], wave);
        else cedar(ctx, x + side * 6, y);
      } else if (i === 4) {
        if (pick % 2 === 0) umbrella(ctx, x + side * 4, y, SHIRTS[Math.abs(n) % 6]);
        else seaRock(ctx, x + side * 8, y);
      } else {
        if (pick % 3 === 0) lamp(ctx, x, y, wave === 0);
        else if (pick === 1) {
          crowd(ctx, x + side * 8, y, n, beat, side);
          if ((beat + n) % 5 === 0) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x + side * 8 - 2, y - 10, 4, 4);
          }
        } else nightTree(ctx, x + side * 6, y);
      }
    }
}

export function drawMarshalBoards(ctx, s, view) {
  const beat = Math.floor(s.elapsed * 4);
  view.sections.forEach((section, i) => {
    if (i === 0) return;
    const z = section.start - 60,
      tyre = COMPOUNDS[idealTyre(section.ground)];
    for (const side of [-1, 1]) {
      const at = view.place(z, side, 2.9),
        x = Math.round(at.x),
        y = Math.round(at.y);
      if (y < 10 || y > 320) continue;
      ctx.fillStyle = '#e9e6d6';
      ctx.fillRect(x - 1, y - 8, 2, 16);
      ctx.fillStyle = LIVERY.ink;
      ctx.fillRect(x - 9, y - 26, 18, 18);
      ctx.fillStyle = tyre.color;
      ctx.fillRect(x - 8, y - 25, 16, 16);
      drawGlyph(ctx, tyre.letter, x - 4, y - 22, 3, 2, LIVERY.ink);
      person(ctx, x + side * 12, y - 2, '#ff7a1a', (beat + i) % 2 === 0);
    }
  });
}

export function drawGantry(ctx, view, z, label) {
  const left = view.place(z, -1, 2.2),
    right = view.place(z, 1, 2.2),
    y = Math.round(left.y),
    x0 = Math.round(left.x),
    x1 = Math.round(right.x);
  if (y < 24 || y > 340) return;
  ctx.fillStyle = LIVERY.ink;
  ctx.fillRect(x0 - 4, y - 30, 5, 34);
  ctx.fillRect(x1 - 1, y - 30, 5, 34);
  ctx.fillStyle = LIVERY.red;
  ctx.fillRect(x0 - 4, y - 34, x1 - x0 + 8, 13);
  for (let n = 0; n < Math.ceil((x1 - x0 + 8) / 6); n++) {
    ctx.fillStyle = n % 2 ? LIVERY.ink : LIVERY.white;
    ctx.fillRect(x0 - 4 + n * 6, y - 21, 6, 3);
  }
  ctx.fillStyle = LIVERY.yellow;
  ctx.fillRect(x0 - 4, y - 36, x1 - x0 + 8, 2);
  text(ctx, label, Math.round((x0 + x1) / 2), y - 33, LIVERY.cream, 10, 'center');
}

export function drawCheckpointFlags(ctx, s, view, z) {
  const wave = Math.floor(s.elapsed * 6) % 2;
  for (const side of [-1, 1]) {
    const at = view.place(z, side, 2.2),
      x = Math.round(at.x),
      y = Math.round(at.y);
    ctx.fillStyle = '#e9e6d6';
    ctx.fillRect(x, y - 24, 2, 30);
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = (row + col) % 2 ? LIVERY.ink : LIVERY.white;
        ctx.fillRect(x + 2 + col * 3, y - 24 + row * 3 + (col > 1 ? wave : 0), 3, 3);
      }
  }
}

export function drawRain(ctx, s) {
  ctx.fillStyle = '#d8ecff4d';
  const drift = Math.floor(s.elapsed * 60);
  for (let n = 0; n < 26; n++)
    ctx.fillRect((n * 47 + drift * 3) % 480, 32 + ((n * 61 + drift * 11) % 252), 1, 6);
}

export function drawHudBars(ctx) {
  ctx.fillStyle = LIVERY.plate;
  ctx.fillRect(0, 0, 480, 30);
  ctx.fillStyle = `${LIVERY.plate}f2`;
  ctx.fillRect(0, 290, 480, 30);
  for (const y of [28, 289]) {
    ctx.fillStyle = LIVERY.red;
    ctx.fillRect(0, y, 480, 2);
    ctx.fillStyle = LIVERY.yellow;
    for (let x = 0; x < 480; x += 24) ctx.fillRect(x, y, 8, 2);
  }
}
