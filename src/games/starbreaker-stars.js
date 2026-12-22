export const CHART_BONUS = 500;
export const STAR_SHOT_BRICKS = 4;
export const CHART_GLOW = 1.2;

const chart = (cells) =>
  Object.freeze(cells.split(' ').map(([row, col]) => Object.freeze({ row: +row, col: +col })));

export const CHARTS = Object.freeze(
  [
    '25 23 15 27',
    '22 17 02 26',
    '22 26 12 02',
    '37 27 17 33',
    '32 37 22 35',
    '22 26 12 16',
    '21 34 32 26',
    '23 27 13 25',
    '37 32 27 31',
    '32 36 22 34',
    '36 32 16 33',
    '42 32 46 36',
    '33 23 37 27',
    '36 31 16 33',
    '32 26 21 35',
    '44 45 05 41',
    '32 37 22 34',
    '44 41 34 47',
    '32 46 23 47',
    '47 41 37 46',
    '13 17 03 14',
    '23 25 03 27',
    '33 23 13 36',
    '13 15 03 17',
    '23 13 26 27',
    '33 25 22 34',
    '13 16 06 03',
    '32 37 12 36',
    '42 22 46 45',
    '47 41 27 46',
  ].map(chart),
);

export const starOrder = (fieldIndex, row, col) =>
  (CHARTS[fieldIndex] ?? []).findIndex((cell) => cell.row === row && cell.col === col) + 1;

export const createChart = (bricks) => ({
  total: bricks.filter((brick) => brick.star > 0).length,
  lit: 0,
  state: 'open',
  points: [],
  glow: 0,
});

export const dueStar = (s) =>
  s.chart.state === 'open' ? s.bricks.find((brick) => brick.star === s.chart.lit + 1) : undefined;
