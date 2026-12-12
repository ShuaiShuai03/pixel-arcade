import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const b = await chromium.launch(); const errs=[];
for (const lang of ['en','zh']) {
 const c = await b.newContext({ viewport: { width: 960, height: 720 } });
 await c.addInitScript((v)=>{ if(!sessionStorage.getItem('s')){localStorage.setItem('pixel-arcade-v1', JSON.stringify(v)); sessionStorage.setItem('s','1');} }, { lang, levels: {} });
 const p = await c.newPage();
 p.on('pageerror', e=>errs.push(String(e))); p.on('console', m=>{ if (m.type()==='error') errs.push(m.text()); });
 await p.goto('http://localhost:4173/#play/lantern-climber');
 await p.waitForSelector('#start-button'); await p.click('#start-button'); await p.waitForTimeout(300);
 await p.locator('#game-canvas').focus();
 await p.keyboard.down('ArrowRight'); await p.waitForTimeout(380); await p.keyboard.press('Space'); await p.waitForTimeout(900); await p.keyboard.up('ArrowRight');
 await p.waitForTimeout(300);
 await p.locator('#game-canvas').screenshot({ path: `tests/.scratch/lc-${lang}.png` });
 await c.close();
}
console.log(errs); await b.close();
