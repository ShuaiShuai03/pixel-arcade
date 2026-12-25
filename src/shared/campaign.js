import { clamp } from './utils.js';
import { ease, label, rgba, roundRect, wrapLines } from './smooth.js';

const COLUMNS = 5,
  CELL = { x: 64, y: 104, dx: 74, dy: 46, w: 64, h: 36 };
const DISMISS = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'Enter',
  'KeyQ',
  'KeyE',
];
const cellRect = (index) => ({
  x: CELL.x + (index % COLUMNS) * CELL.dx - 4,
  y: CELL.y + Math.floor(index / COLUMNS) * CELL.dy - 18,
  w: CELL.w,
  h: CELL.h,
});

export function createCampaign(options) {
  const { env, count, start, names, hints = {}, theme, backdrop, meta, winText } = options;
  const unlocked = () => clamp(env.progress?.unlocked() ?? 1, 1, count);
  let mode = unlocked() > 1 ? 'select' : 'play',
    cursor = unlocked() - 1,
    level = 0,
    banked = 0,
    phase = 'playing',
    clock = 0,
    introAge = 0,
    stage = null,
    finalScore = 0;
  const begin = (index) => {
    level = index;
    stage = start(index);
    mode = 'play';
    clock = 0;
    introAge = 0;
  };
  if (mode === 'play') begin(0);
  const total = () =>
    phase === 'playing'
      ? banked + (mode === 'play' && stage ? Math.max(0, Math.floor(stage.score)) : 0)
      : finalScore;
  const finish = (won, message) => {
    finalScore = total();
    phase = won ? 'won' : 'lost';
    env.end({ won, score: finalScore, message });
  };
  const moveCursor = (input) => {
    const before = cursor;
    if (input.pressed('ArrowLeft', 'KeyA')) cursor--;
    if (input.pressed('ArrowRight', 'KeyD')) cursor++;
    if (input.pressed('ArrowUp', 'KeyW')) cursor -= COLUMNS;
    if (input.pressed('ArrowDown', 'KeyS')) cursor += COLUMNS;
    cursor = clamp(cursor, 0, unlocked() - 1);
    if (cursor !== before) env.sound('move');
    let chosen = input.pressed('Enter', 'Space') ? cursor : -1;
    if (input.pointer.clicked)
      for (let i = 0; i < unlocked(); i++) {
        const r = cellRect(i),
          p = input.pointer;
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) chosen = i;
      }
    if (chosen >= 0) {
      env.sound('coin');
      begin(chosen);
    }
  };
  return {
    update(dt, input) {
      if (phase !== 'playing') return;
      clock += dt;
      introAge += dt;
      if (mode === 'select') return moveCursor(input);
      if (mode === 'clear') {
        const skip = clock > 0.5 && (input.pressed('Enter', 'Space') || input.pointer.clicked);
        if (clock > 2.4 || skip) begin(level + 1);
        return;
      }
      if (
        options.dismissIntro &&
        introAge > 2.5 &&
        (input.pointer.clicked || input.pressed(...DISMISS))
      )
        introAge = Math.max(introAge, 8.7);
      stage.update(dt, input);
      if (stage.outcome === 'clear') {
        banked += Math.max(0, Math.floor(stage.score));
        if (level + 1 < count) {
          env.progress?.unlock(level + 2);
          env.sound('win');
          mode = 'clear';
          clock = 0;
        } else {
          mode = 'done';
          const text = stage.winText ?? winText;
          finish(true, env.t(text.en, text.zh));
        }
      } else if (stage.outcome === 'fail')
        finish(false, env.t(stage.failText.en, stage.failText.zh));
    },
    draw(ctx) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (mode === 'select') return drawSelect(ctx);
      ctx.save();
      stage.draw(ctx);
      ctx.restore();
      const name = names[level],
        hint = hints[level],
        fade = clamp(Math.min(introAge * 3, (hint ? 9 : 3) - introAge), 0, 1);
      if (mode === 'play' && fade > 0) {
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.font = `600 12px ${theme.font}`;
        const title = `${level + 1} · ${env.t(name.en, name.zh)}`,
          lines = hint ? wrapLines(ctx, env.t(hint.en, hint.zh), 340) : [],
          width = Math.max(
            ctx.measureText(title).width * 1.25,
            ...lines.map((l) => ctx.measureText(l).width),
          ),
          height = 26 + lines.length * 16,
          bottom = options.introBottom ?? 308;
        ctx.fillStyle = rgba(theme.panel, 0.86);
        roundRect(ctx, 240 - width / 2 - 14, bottom - height, width + 28, height, 12);
        ctx.fill();
        label(ctx, title, 240, bottom - height + 14, {
          size: 14,
          align: 'center',
          color: theme.accent,
          font: theme.font,
          weight: 700,
        });
        lines.forEach((line, i) =>
          label(ctx, line, 240, bottom - height + 31 + i * 16, {
            size: 12,
            align: 'center',
            color: theme.ink,
            font: theme.font,
          }),
        );
        ctx.restore();
      }
      if (mode === 'clear') {
        const k = ease(clamp(clock * 3, 0, 1));
        ctx.save();
        ctx.globalAlpha = k;
        ctx.fillStyle = rgba(theme.panel, 0.9);
        roundRect(ctx, 110, 112 + (1 - k) * 14, 260, 92, 18);
        ctx.fill();
        label(ctx, env.t(options.clearText.en, options.clearText.zh), 240, 144, {
          size: 22,
          align: 'center',
          color: theme.accent,
          font: theme.font,
          weight: 700,
        });
        const next = names[level + 1];
        label(ctx, `${env.t('Next', '下一关')} · ${env.t(next.en, next.zh)}`, 240, 177, {
          size: 13,
          align: 'center',
          color: theme.ink,
          font: theme.font,
        });
        ctx.restore();
      }
    },
    getState() {
      const name = names[mode === 'select' ? cursor : level];
      return {
        phase,
        score: total(),
        mode,
        level: level + 1,
        levels: count,
        cursor: cursor + 1,
        unlocked: unlocked(),
        status:
          mode === 'play' && stage.status
            ? stage.status
            : {
                en: `${(mode === 'select' ? cursor : level) + 1}/${count} · ${name.en}`,
                zh: `${(mode === 'select' ? cursor : level) + 1}/${count} · ${name.zh}`,
              },
        stage: stage?.snapshot() ?? null,
      };
    },
  };
  function drawSelect(ctx) {
    backdrop(ctx);
    ctx.fillStyle = rgba(theme.panel, 0.78);
    roundRect(ctx, 44, 14, 392, 292, 20);
    ctx.fill();
    label(ctx, env.t(meta.name.en, meta.name.zh), 240, 38, {
      size: 21,
      align: 'center',
      color: theme.accent,
      font: theme.font,
      weight: 700,
    });
    const chosen = names[cursor];
    label(ctx, `${cursor + 1} · ${env.t(chosen.en, chosen.zh)}`, 240, 63, {
      size: 13,
      align: 'center',
      color: theme.ink,
      font: theme.font,
    });
    const open = unlocked();
    for (let i = 0; i < count; i++) {
      const r = cellRect(i),
        active = i === cursor;
      ctx.fillStyle = active ? theme.accent : rgba(theme.ink, i < open ? 0.16 : 0.05);
      roundRect(ctx, r.x, r.y, r.w, r.h, 18);
      ctx.fill();
      label(ctx, String(i + 1), r.x + r.w / 2, r.y + r.h / 2 + 1, {
        size: 15,
        align: 'center',
        color: active ? theme.panel : rgba(theme.ink, i < open ? 1 : 0.3),
        font: theme.font,
      });
    }
    label(ctx, env.t('Arrows + Enter, or tap a number', '方向键加回车，或点按数字'), 240, 290, {
      size: 12,
      align: 'center',
      color: rgba(theme.ink, 0.75),
      font: theme.font,
    });
  }
}

export const nameList = (text) =>
  text.split(';').map((pair) => {
    const [en, zh] = pair.split('|');
    return { en: en.trim(), zh: zh.trim() };
  });
export function direction(input) {
  const x = (input.held('ArrowRight', 'KeyD') ? 1 : 0) - (input.held('ArrowLeft', 'KeyA') ? 1 : 0),
    y = (input.held('ArrowDown', 'KeyS') ? 1 : 0) - (input.held('ArrowUp', 'KeyW') ? 1 : 0),
    length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length, any: x !== 0 || y !== 0 };
}
export function createPointerFocus() {
  let x = -1,
    y = -1,
    active = false;
  return (pointer, keysHeld) => {
    if (pointer.down || pointer.x !== x || pointer.y !== y) active = true;
    ({ x, y } = pointer);
    if (keysHeld) active = false;
    return active && pointer.x >= 0;
  };
}
export const PAD = [
  { code: 'ArrowLeft', label: { en: '←', zh: '←' }, side: 'left' },
  { code: 'ArrowUp', label: { en: '↑', zh: '↑' }, side: 'left' },
  { code: 'ArrowDown', label: { en: '↓', zh: '↓' }, side: 'left' },
  { code: 'ArrowRight', label: { en: '→', zh: '→' }, side: 'left' },
];
