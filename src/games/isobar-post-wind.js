export const REACH = 62,
  STRENGTH = 54,
  MAP_BOTTOM = 276,
  FLIGHT_LIMIT = 24,
  STEP = 1 / 60;
export function windAt(level, systems, x, y) {
  let u = level.wind[0],
    v = level.wind[1];
  for (const s of systems) {
    if (s.y > MAP_BOTTOM) continue;
    const dx = x - s.x,
      dy = y - s.y,
      d = Math.hypot(dx, dy) || 1e-6,
      q = d / REACH,
      push = STRENGTH * q * Math.exp(0.5 - (q * q) / 2),
      spin = s.kind === 'H' ? 1 : -1;
    u += ((-dy * spin + dx * spin * 0.22) / d) * push;
    v += ((dx * spin + dy * spin * 0.22) / d) * push;
  }
  return [u, v];
}
export function launch(level) {
  return { x: level.start[0], y: level.start[1], time: 0, visited: 0, result: null };
}
export function advance(level, systems, balloon, dt = STEP) {
  const [u, v] = windAt(level, systems, balloon.x, balloon.y),
    [mu, mv] = windAt(level, systems, balloon.x + (u * dt) / 2, balloon.y + (v * dt) / 2);
  balloon.x += mu * dt;
  balloon.y += mv * dt;
  balloon.time += dt;
  level.posts.forEach(([x, y], i) => {
    if (Math.hypot(balloon.x - x, balloon.y - y) < 17) balloon.visited |= 1 << i;
  });
  if (level.peaks.some(([x, y, r]) => Math.hypot(balloon.x - x, balloon.y - y) < r + 4))
    balloon.result = 'peak';
  else if (balloon.x < 4 || balloon.x > 476 || balloon.y < 4 || balloon.y > MAP_BOTTOM)
    balloon.result = 'lost';
  else if (
    Math.hypot(balloon.x - level.goal[0], balloon.y - level.goal[1]) < 17 &&
    balloon.visited === (1 << level.posts.length) - 1
  )
    balloon.result = 'home';
  else if (balloon.time > FLIGHT_LIMIT) balloon.result = 'calm';
  return balloon.result;
}
export function fly(level, systems, limit = FLIGHT_LIMIT + 1) {
  const balloon = launch(level),
    path = [[balloon.x, balloon.y]];
  while (!balloon.result && balloon.time < limit) {
    advance(level, systems, balloon);
    path.push([balloon.x, balloon.y]);
  }
  return { result: balloon.result, path, time: balloon.time, visited: balloon.visited };
}
