import { rectsOverlap } from '../shared/utils.js';
import {
  BASE,
  BUILD_ROWS,
  COLS,
  GRID_X,
  GRID_Y,
  MAX_SALVAGE,
  PITCH,
  R,
  SHELL_R,
  TILE,
} from './iron-bastion-data.js';
import { dustBurst, markRaised, markRefusal } from './iron-bastion-fx.js';
import { circleHitsRect } from './iron-bastion-physics.js';
import { toast } from './iron-bastion-rules.js';

export const SALVAGE_REACH = 22;
const RUBBLE_CENTRE = TILE / 2;
const HULL_GAP = 1;
const TANK_GAP = 2;
const SHELL_GAP = 2;
const KIT_HALF = 9;
const SITE_NEAR = R + 2;
const SITE_FAR = R + 40;
const SITE_STEP = 2;

export function buildSite(s) {
  const p = s.player,
    dx = Math.cos(p.angle),
    dy = Math.sin(p.angle);
  let site = null;
  for (let d = SITE_NEAR; d <= SITE_FAR; d += SITE_STEP) {
    const col = Math.floor((p.x + dx * d - GRID_X) / PITCH),
      row = Math.floor((p.y + dy * d - GRID_Y) / PITCH);
    site = { col, row, x: GRID_X + col * PITCH, y: GRID_Y + row * PITCH, w: TILE, h: TILE };
    if (!circleHitsRect(p.x, p.y, R + HULL_GAP, site)) break;
  }
  return site;
}

export function siteProblem(s, site) {
  if (site.col < 0 || site.col >= COLS || site.row < 0 || site.row >= BUILD_ROWS) return 'bounds';
  if (rectsOverlap(site, BASE)) return 'beacon';
  if (s.tiles.some((t) => rectsOverlap(site, t))) return 'cover';
  if (s.constructionSkipped.some((t) => rectsOverlap(site, t))) return 'cover';
  if (s.enemies.some((e) => circleHitsRect(e.x, e.y, R + TANK_GAP, site))) return 'tank';
  if (s.pendingSpawn && circleHitsRect(s.pendingSpawn.x, s.pendingSpawn.y, R + TANK_GAP, site))
    return 'tank';
  if (s.bullets.some((b) => circleHitsRect(b.x, b.y, SHELL_R + SHELL_GAP, site))) return 'shell';
  if (s.pickups.some((k) => circleHitsRect(k.x, k.y, KIT_HALF, site))) return 'kit';
  return null;
}

const REFUSALS = {
  ceasefire: ['Cease fire: the engineers hold their bricks', '停火整备中，暂不砌砖'],
  empty: ['No bricks: drive over glinting rubble to salvage one', '没有砖块：驶过闪光的瓦砾回收'],
  bounds: [
    'Cannot build there: the arrival road and walls stay clear',
    '此处不能砌砖：来袭道路和围墙要留空',
  ],
  beacon: ['Blocked: the beacon stands on that tile', '被挡住：前方是信标'],
  cover: ['Blocked: cover already stands on the tile ahead', '被挡住：前方已有掩体'],
  tank: ['Blocked: a tank is on the tile ahead', '被挡住：前方有坦克'],
  shell: ['Blocked: a live shell is crossing the tile ahead', '被挡住：前方有炮弹飞过'],
  kit: ['Blocked: a repair kit lies on the tile ahead', '被挡住：前方有维修包'],
};

export function layBrick(s, env) {
  const site = buildSite(s),
    problem = s.transition > 0 ? 'ceasefire' : s.salvage <= 0 ? 'empty' : siteProblem(s, site);
  if (problem) {
    toast(s, ...REFUSALS[problem]);
    markRefusal(s, site);
    env.sound('refuse');
    return false;
  }
  const tile = {
    id: `${s.field}:built:${s.bricksLaid}`,
    x: site.x,
    y: site.y,
    w: site.w,
    h: site.h,
    hp: 2,
    steel: false,
    built: true,
  };
  s.tiles.push(tile);
  s.salvage--;
  s.bricksLaid++;
  markRaised(s, tile);
  dustBurst(s, tile.x + tile.w / 2, tile.y + tile.h, 6, 30);
  toast(
    s,
    s.salvage > 0
      ? `Brick laid: ${s.salvage} left. It takes two hits like any brick`
      : 'Brick laid: none left. Salvage glinting rubble for more',
    s.salvage > 0
      ? `砖墙砌好，还剩${s.salvage}块。和普通砖墙一样能挡两发`
      : '砖墙砌好，砖已用完。驶过闪光的瓦砾可回收',
  );
  env.sound('build');
  return true;
}

export function salvageRubble(s, env) {
  if (s.salvage >= MAX_SALVAGE || s.rubble.length === 0) return;
  const p = s.player,
    found = s.rubble.findIndex(
      (r) => Math.hypot(r.x + RUBBLE_CENTRE - p.x, r.y + RUBBLE_CENTRE - p.y) <= SALVAGE_REACH,
    );
  if (found < 0) return;
  s.rubble.splice(found, 1);
  s.salvage++;
  toast(
    s,
    `Brick salvaged: ${s.salvage}/${MAX_SALVAGE}. B lays it on the tile ahead`,
    `回收砖块：${s.salvage}/${MAX_SALVAGE}。按B在车头前方砌砖`,
  );
  env.sound('salvage');
}

export function noteRubble(s) {
  if (s.rubbleSeen || s.salvage >= MAX_SALVAGE) return;
  s.rubbleSeen = true;
  toast(s, 'Rubble glints: drive over it to salvage a brick', '瓦砾在闪光：驶过它即可回收一块砖');
}
