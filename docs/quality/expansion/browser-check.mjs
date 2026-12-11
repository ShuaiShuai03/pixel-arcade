// Browser acceptance driver for the expansion pass. Serves nothing itself: run `npm run dev`
// first (default http://localhost:4173), then:
//   node docs/quality/expansion/browser-check.mjs <batch-dir> <game-id> [<game-id> ...]
// For every game it plays four sessions in the real page through real input only:
//   desktop 1280x800 with the keyboard, in English and in Chinese, and
//   a phone in portrait (Chinese) and landscape (English) with touch emulation, tapping and
//   holding the on-screen buttons.
// Each session plays until the host shows a win or loss overlay (or a time limit), then records
// the overlay text, console errors, page errors, page scroll/zoom movement, horizontal overflow,
// the smallest touch button and a screenshot. A level-based game also opens its level select
// from saved progress (the same localStorage record the host writes) and starts its last level.
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { POLICIES } from './browser-policies.mjs';

// Playwright is a tool of the test machine, not a project dependency: resolve it from
// PLAYWRIGHT_MODULE, the global modules, or the project.
const require = createRequire(import.meta.url);
const { chromium, devices } = require(
  process.env.PLAYWRIGHT_MODULE ||
    ['/opt/node22/lib/node_modules/playwright', 'playwright'].find((p) => {
      try {
        require.resolve(p);
        return true;
      } catch {
        return false;
      }
    }),
);

const BASE = process.env.ARCADE_URL || 'http://localhost:4173/';
const [batchDir, ...ids] = process.argv.slice(2);
if (!batchDir || !ids.length) throw Error('usage: browser-check.mjs <batch-dir> <game-id>...');
const out = resolve(batchDir);
await mkdir(resolve(out, 'screenshots'), { recursive: true });

const SESSIONS = [
  { name: 'desktop-en', lang: 'en', touch: false, viewport: { width: 1280, height: 800 } },
  { name: 'desktop-zh', lang: 'zh', touch: false, viewport: { width: 1280, height: 800 } },
  { name: 'phone-portrait-zh', lang: 'zh', touch: true, device: 'Pixel 7' },
  {
    name: 'phone-landscape-en',
    lang: 'en',
    touch: true,
    landscape: true,
    device: 'Pixel 7 landscape',
  },
];

const browser = await chromium.launch();
const report = [];
for (const id of ids) {
  const policy = POLICIES[id];
  if (!policy) throw Error(`no browser policy for ${id}`);
  for (const session of SESSIONS) report.push(await play(id, policy, { ...session }));
  if (policy.lastLevel) report.push(await levelSelect(id, policy));
}
await browser.close();
// Re-running some games replaces only their entries in the batch report.
let previous = [];
try {
  previous = JSON.parse(await readFile(resolve(out, 'browser-report.json'), 'utf8'));
} catch {
  previous = [];
}
const merged = [...previous.filter((r) => !ids.includes(r.game)), ...report];
await writeFile(resolve(out, 'browser-report.json'), JSON.stringify(merged, null, 2) + '\n');
const failed = report.filter((r) => !r.ok);
console.log(
  report
    .map((r) => `${r.ok ? 'ok ' : 'BAD'} ${r.game} ${r.session}: ${r.outcome} ${r.note ?? ''}`)
    .join('\n'),
);
if (failed.length) process.exitCode = 1;

async function open(session, preferences) {
  const options = session.device
    ? { ...devices[session.device] }
    : { viewport: session.viewport, deviceScaleFactor: 1 };
  const context = await browser.newContext(options);
  await context.addInitScript((value) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('pixel-arcade-v1', JSON.stringify(value));
      sessionStorage.setItem('seeded', '1');
    }
  }, preferences);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return { context, page, errors };
}

async function pageMetrics(page) {
  return page.evaluate(() => ({
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    scale: window.visualViewport?.scale ?? 1,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    buttons: [...document.querySelectorAll('#touch-controls button')]
      .filter((b) => b.offsetParent)
      .map((b) => {
        const r = b.getBoundingClientRect();
        return { code: b.dataset.code, w: Math.round(r.width), h: Math.round(r.height) };
      }),
  }));
}

async function overlay(page) {
  return page.evaluate(() => ({
    hidden: document.getElementById('game-overlay').hidden,
    title: document.getElementById('overlay-title').textContent,
    message: document.getElementById('overlay-message').textContent,
    eyebrow: document.getElementById('overlay-eyebrow').textContent,
    status: document.getElementById('game-status').textContent,
    score: document.getElementById('score-value').textContent,
  }));
}

/** Real input: keyboard on desktop, pointer taps and holds on the touch buttons on a phone. */
function controller(page, session) {
  const held = new Map();
  const button = (code) => page.locator(`#touch-controls button[data-code="${code}"]`);
  // Once the game has ended, input stops: a Space or tap on the end overlay would start a new
  // game and hide the result the run is checking for.
  const ended = async () => !(await overlay(page)).hidden;
  return {
    async press(code) {
      if (await ended()) return;
      if (!session.touch) return page.keyboard.press(code);
      const target = button(code);
      if (await target.count()) return target.first().tap();
      return page.keyboard.press(code);
    },
    async hold(code, ms) {
      if (await ended()) return;
      if (!session.touch) {
        await page.keyboard.down(code);
        await page.waitForTimeout(ms);
        return page.keyboard.up(code);
      }
      const target = button(code).first();
      if (!(await target.count())) return;
      const box = await target.boundingBox();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      held.set(code, true);
      await page.waitForTimeout(ms);
      await page.mouse.up();
      held.delete(code);
    },
    async tapCanvas(x, y) {
      if (await ended()) return;
      const box = await page.locator('#game-canvas').boundingBox();
      const px = box.x + (x / 480) * box.width,
        py = box.y + (y / 320) * box.height;
      if (session.touch) await page.touchscreen.tap(px, py);
      else await page.mouse.click(px, py);
    },
    wait: (ms) => page.waitForTimeout(ms),
    status: async () => (await overlay(page)).status,
  };
}

async function play(id, policy, session) {
  const { context, page, errors } = await open(session, {
    lang: session.lang,
    levels: policy.progress ? { [id]: policy.progress } : {},
  });
  const result = { game: id, session: session.name, lang: session.lang, touch: session.touch };
  try {
    await page.goto(`${BASE}#play/${id}`);
    await page.waitForSelector('#start-button');
    if (session.touch) await page.locator('#start-button').tap();
    else await page.locator('#start-button').click();
    // A landscape phone plays in the host's full-window layout, controls beside the canvas.
    if (session.landscape) await page.locator('#fullscreen-button').tap();
    await page.waitForTimeout(400);
    await page.locator('#game-canvas').focus();
    const before = await pageMetrics(page);
    const io = controller(page, session);
    const started = Date.now();
    let state = await overlay(page);
    while (state.hidden && Date.now() - started < policy.seconds * 1000) {
      await policy.step(io, session);
      state = await overlay(page);
    }
    const after = await pageMetrics(page);
    await page.screenshot({ path: resolve(out, 'screenshots', `${id}-${session.name}.png`) });
    const smallest = after.buttons.reduce((m, b) => Math.min(m, b.w, b.h), Infinity);
    Object.assign(result, {
      outcome: state.hidden ? 'still playing at time limit' : state.title,
      message: state.message,
      score: state.score,
      status: state.status,
      seconds: Math.round((Date.now() - started) / 1000),
      consoleErrors: errors,
      scrolled: after.scrollX !== before.scrollX || after.scrollY !== before.scrollY,
      zoomed: after.scale !== 1,
      overflowPx: after.overflow,
      smallestTouchButtonPx: Number.isFinite(smallest) ? smallest : null,
      screenshot: `screenshots/${id}-${session.name}.png`,
    });
    // An `endless` game has no blind loss path: running to the time limit is its pass.
    result.ok =
      (!state.hidden || policy.endless === true) &&
      !errors.length &&
      !result.zoomed &&
      result.overflowPx <= 0 &&
      (!session.touch || (result.smallestTouchButtonPx ?? 44) >= 44) &&
      !result.scrolled;
    if (result.scrolled) result.note = 'page scrolled during play';
  } catch (error) {
    Object.assign(result, { ok: false, outcome: 'driver error', note: String(error) });
  }
  await context.close();
  return result;
}

/** Saved progress opens the level select; the last level starts and renders. */
async function levelSelect(id, policy) {
  const session = SESSIONS[0];
  const { context, page, errors } = await open(session, {
    lang: 'en',
    levels: { [id]: policy.lastLevel },
  });
  const result = { game: id, session: 'level-select-en', lang: 'en', touch: false };
  try {
    await page.goto(`${BASE}#play/${id}`);
    await page.locator('#start-button').click();
    await page.locator('#game-canvas').focus();
    await page.waitForTimeout(400);
    const menu = (await overlay(page)).status;
    await page.screenshot({ path: resolve(out, 'screenshots', `${id}-select.png`) });
    await page.keyboard.press(policy.selectKey ?? 'Space');
    await page.waitForTimeout(1200);
    const playing = (await overlay(page)).status;
    await page.screenshot({ path: resolve(out, 'screenshots', `${id}-last-level.png`) });
    Object.assign(result, {
      outcome: 'opened last level',
      menuStatus: menu,
      playingStatus: playing,
      consoleErrors: errors,
      screenshot: `screenshots/${id}-last-level.png`,
    });
    result.ok = !errors.length && policy.lastLevelPattern.test(playing);
  } catch (error) {
    Object.assign(result, { ok: false, outcome: 'driver error', note: String(error) });
  }
  await context.close();
  return result;
}
