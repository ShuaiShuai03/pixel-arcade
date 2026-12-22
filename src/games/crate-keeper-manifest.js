import { PAR_PUSHES } from './crate-keeper-levels.js';
import { deadSquares } from './crate-keeper-solver.js';

export const STAMPS = Object.freeze(['ring', 'peak', 'bars']);
export const BLANK = 'blank';
export const SEAL_BASE = 100;
export const SEAL_PER_PUSH = 80;
const CODES = { r: 'ring', t: 'peak', b: 'bars', '-': BLANK };
const room = ([crates, docks, pushes, choice]) =>
  Object.freeze({
    crates: Object.freeze([...crates].map((c) => CODES[c])),
    docks: Object.freeze([...docks].map((c) => CODES[c])),
    pushes,
    choice,
  });

export const MANIFESTS = Object.freeze(
  [
    ['t', 't', 1, false],
    ['b', 'b', 4, false],
    ['r', 'r', 6, false],
    ['bt', 'tb', 9, false],
    ['br', 'br', 13, true],
    ['rt', 'rt', 10, false],
    ['btr', 'tbr', 17, true],
    ['rbt', 'brt', 17, true],
    ['rtb', 'rtb', 23, true],
    ['btr', 'tbr', 16, false],
    ['bbtr', 'bbrt', 17, false],
    ['rrtb', 'rrtb', 19, false],
    ['brtt', 'ttbr', 20, false],
    ['bbrt', 'bbrt', 22, true],
    ['trbrt', 'rtrtb', 24, true],
    ['ttbrb', 'ttbrb', 28, true],
    ['rbtbr', 'brbrt', 36, true],
    ['rtrbt', 'rrttb', 32, true],
    ['bttbr', 'tbtbr', 35, true],
    ['rtbbr', 'bbrtr', 39, true],
    ['-r', 'r', 8, true],
    ['-bt', 'tb', 12, false],
    ['r-b', 'br', 12, true],
    ['tr-', 'rt', 16, true],
    ['-b-t', 'tb', 16, true],
    ['b-r-', 'br', 18, true],
    ['tb-r', 'rtb', 15, true],
    ['-rtb', 'tbr', 20, true],
    ['br-t-', 'brt', 20, true],
    ['-rbt-', 'rtb', 21, true],
  ].map(room),
);

export const manifestOf = (level) => MANIFESTS[level - 1];

export function sealBonus(level) {
  const { pushes, choice } = manifestOf(level);
  return choice ? SEAL_BASE + SEAL_PER_PUSH * (pushes - PAR_PUSHES[level - 1]) : 0;
}

export function dockStamps(state, level) {
  const { docks } = manifestOf(level);
  return Object.fromEntries(state.goals.map((g, i) => [g, docks[i]]));
}

export function startCargo(state, level) {
  const { crates } = manifestOf(level);
  return { on: Object.fromEntries(state.crates.map((c, i) => [c, crates[i]])), sunk: {} };
}

export function shiftCargo(cargo, from, to, intoPit) {
  const { [from]: stamp, ...rest } = cargo.on;
  return intoPit
    ? { on: rest, sunk: { ...cargo.sunk, [to]: stamp } }
    : { on: { ...rest, [to]: stamp }, sunk: cargo.sunk };
}

export function strandedSquares(state, level) {
  const { docks } = manifestOf(level),
    pits = [...(state.pits ?? []), ...(state.filled ?? [])],
    squares = { [BLANK]: pits.length ? deadSquares({ ...state, goals: [], pits }) : [] };
  for (const stamp of STAMPS) {
    const goals = state.goals.filter((_, i) => docks[i] === stamp);
    squares[stamp] = goals.length ? deadSquares({ ...state, goals, pits: [] }) : [];
  }
  return squares;
}

export function tallyManifest(state, cargo, docks, offRoute) {
  const sortedDocks = [],
    missorted = [];
  for (const g of state.goals) {
    if (!state.crates.includes(g)) continue;
    (cargo.on[g] === docks[g] ? sortedDocks : missorted).push(g);
  }
  const stranded = state.crates.filter((c) => offRoute[cargo.on[c]]?.includes(c)),
    spoiled = Object.values(cargo.sunk).some((stamp) => stamp !== BLANK),
    total = state.goals.length;
  return {
    sorted: sortedDocks.length,
    total,
    sortedDocks,
    missorted,
    stranded,
    spoiled,
    open: !spoiled && !stranded.length,
    complete: sortedDocks.length === total,
  };
}
