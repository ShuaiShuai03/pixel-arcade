// Pixel Parkour browser check: desktop keyboard (en, zh) and Pixel 7 touch (portrait zh, landscape en).
// Usage: npm run dev, then node docs/quality/expansion/parkour-check.mjs <output folder>.
// Playwright taps scroll a control into view first, so scrollY shows whether play needed scrolling.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('/opt/node22/lib/node_modules/playwright');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const base = 'http://127.0.0.1:4173/public/parkour/index.html';
const sessions = [
  { name: 'desktop-en', lang: 'en', ctx: { viewport: { width: 1280, height: 800 } }, touch: false },
  { name: 'desktop-zh', lang: 'zh', ctx: { viewport: { width: 1280, height: 800 } }, touch: false },
  { name: 'phone-portrait-zh', lang: 'zh', ctx: { ...devices['Pixel 7'] }, touch: true },
  {
    name: 'phone-landscape-en',
    lang: 'en',
    ctx: { ...devices['Pixel 7 landscape'] },
    touch: true,
  },
];
const report = [];
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
for (const s of sessions) {
  const ctx = await browser.newContext(s.ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}?lang=${s.lang}`);
  await page.waitForTimeout(2500);
  const shots = [];
  const shot = async (tag) => {
    const f = `${s.name}-${tag}.png`;
    await page.screenshot({ path: `${out}/${f}` });
    shots.push(f);
  };
  await shot('title');
  // Begin through the cover button if it is there, then start a run.
  const cover = page.locator('.cover button, .cover a').first();
  if (await cover.isVisible().catch(() => false)) await cover.click();
  await page.waitForTimeout(800);
  const tap = async (action) => {
    const b = page.locator(`[data-action="${action}"]`).first();
    if (s.touch) await b.tap();
    else await b.click();
  };
  const key = async (k) => page.keyboard.press(k);
  const start = async () => (s.touch ? tap(16) : key('Enter'));
  await start();
  await page.waitForTimeout(600);
  await start();
  await page.waitForTimeout(500);
  // Play: jump often, stay mostly central, change lane now and then.
  let t0 = Date.now();
  let n = 0;
  while (Date.now() - t0 < 40000) {
    n++;
    const r = n % 11;
    if (s.touch) await tap(r === 3 ? 1 : r === 7 ? 2 : r === 9 ? 8 : 4);
    else
      await key(r === 3 ? 'ArrowLeft' : r === 7 ? 'ArrowRight' : r === 9 ? 'ArrowDown' : 'ArrowUp');
    await page.waitForTimeout(350);
    if (n % 25 === 0) await shot(`play${n}`);
    if (n % 40 === 0) {
      await start();
      await page.waitForTimeout(400);
      await start();
    }
  }
  await shot('end');
  const metrics = await page.evaluate(() => {
    const se = document.scrollingElement;
    const buttons = [...document.querySelectorAll('[data-action]')]
      .filter((b) => b.offsetParent)
      .map((b) => {
        const r = b.getBoundingClientRect();
        return Math.round(Math.min(r.width, r.height));
      });
    return {
      scrollY: window.scrollY,
      overflowX: se.scrollWidth > se.clientWidth + 1,
      minButton: buttons.length ? Math.min(...buttons) : null,
      buttons: buttons.length,
      zoom: window.visualViewport ? window.visualViewport.scale : 1,
      save: localStorage.getItem('pixel-parkour.save.v1'),
    };
  });
  report.push({ session: s.name, errors, metrics, shots });
  console.log(s.name, JSON.stringify({ errors: errors.length, ...metrics, save: undefined }));
  console.log('  save:', JSON.stringify(metrics.save));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/parkour-report.json`, JSON.stringify(report, null, 2));
