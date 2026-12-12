import { parseLevel, reach, adjacent, DIRECTIONS, roomDone } from '../../src/games/crate-keeper-solver.js';
import { LEVELS } from '../../src/games/crate-keeper-levels.js';
for (let i = 20; i < 30; i++) {
  const start = parseLevel(LEVELS[i]);
  let frontier = [start], depth = 0, seen = new Set(), found = null;
  while (frontier.length && found === null && depth < 40) {
    const next = [];
    for (const st of frontier) {
      if (roomDone(st)) { found = depth; break; }
      const paths = reach(st), sig = st.crates.join(',') + '|' + st.pits.join(',') + '|' + Math.min(...paths.keys());
      if (seen.has(sig)) continue; seen.add(sig);
      for (const c of st.crates) for (const [, dx, dy] of DIRECTIONS) {
        const behind = adjacent(st, c, -dx, -dy), to = adjacent(st, c, dx, dy);
        if (to < 0 || !paths.has(behind) || st.walls.includes(to) || st.crates.includes(to)) continue;
        const pit = st.pits.includes(to);
        next.push({ ...st, player: c, crates: pit ? st.crates.filter((x) => x !== c) : st.crates.map((x) => (x === c ? to : x)).sort((a, b) => a - b), pits: pit ? st.pits.filter((p) => p !== to) : st.pits });
      }
    }
    if (found === null) { frontier = next; depth++; }
  }
  console.log(i + 1, found, seen.size);
}
