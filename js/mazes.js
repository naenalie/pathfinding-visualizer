/**
 * Maze and terrain generators. Each one returns a plan the UI animates:
 *   { mode: 'add',   cells }  -> start from an empty board and add walls in order
 *   { mode: 'carve', cells }  -> start from a solid board and remove walls in order
 *   { mode: 'weights', cells } -> add heavy cells in order
 *
 * Grid-aligned mazes expect odd row and column counts, with corridors on odd
 * coordinates.
 */

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export function recursiveDivision(rows, cols, rng = Math.random) {
  const cells = [];
  const at = (r, c) => r * cols + c;
  for (let c = 0; c < cols; c++) cells.push(at(0, c));
  for (let r = 1; r < rows; r++) cells.push(at(r, cols - 1));
  for (let c = cols - 2; c >= 0; c--) cells.push(at(rows - 1, c));
  for (let r = rows - 2; r > 0; r--) cells.push(at(r, 0));

  // Iterative to stay clear of call-stack limits on large boards.
  const stack = [[1, 1, rows - 2, cols - 2]];
  while (stack.length) {
    const [r0, c0, r1, c1] = stack.pop();
    if (r1 - r0 < 2 || c1 - c0 < 2) continue;
    const tall = r1 - r0;
    const wide = c1 - c0;
    const horizontal = tall > wide ? true : tall < wide ? false : rng() < 0.5;
    if (horizontal) {
      const rowsToSplit = [];
      for (let r = r0 + 1; r < r1; r++) if (r % 2 === 0) rowsToSplit.push(r);
      if (!rowsToSplit.length) continue;
      const wr = pick(rowsToSplit, rng);
      const gaps = [];
      for (let c = c0; c <= c1; c++) if (c % 2 === 1) gaps.push(c);
      const gap = pick(gaps, rng);
      for (let c = c0; c <= c1; c++) if (c !== gap) cells.push(at(wr, c));
      stack.push([wr + 1, c0, r1, c1], [r0, c0, wr - 1, c1]);
    } else {
      const colsToSplit = [];
      for (let c = c0 + 1; c < c1; c++) if (c % 2 === 0) colsToSplit.push(c);
      if (!colsToSplit.length) continue;
      const wc = pick(colsToSplit, rng);
      const gaps = [];
      for (let r = r0; r <= r1; r++) if (r % 2 === 1) gaps.push(r);
      const gap = pick(gaps, rng);
      for (let r = r0; r <= r1; r++) if (r !== gap) cells.push(at(r, wc));
      stack.push([r0, wc + 1, r1, c1], [r0, c0, r1, wc - 1]);
    }
  }
  return { mode: 'add', cells };
}

/** Randomised depth-first "recursive backtracker": long, twisty corridors. */
export function backtracker(rows, cols, rng = Math.random) {
  const cells = [];
  const at = (r, c) => r * cols + c;
  const seen = new Uint8Array(rows * cols);
  const stack = [[1, 1]];
  seen[at(1, 1)] = 1;
  cells.push(at(1, 1));
  const steps = [[-2, 0], [0, 2], [2, 0], [0, -2]];
  while (stack.length) {
    const [r, c] = stack[stack.length - 1];
    const options = [];
    for (const [dr, dc] of steps) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr > 0 && nr < rows - 1 && nc > 0 && nc < cols - 1 && !seen[at(nr, nc)]) options.push([nr, nc]);
    }
    if (!options.length) {
      stack.pop();
      continue;
    }
    const [nr, nc] = pick(options, rng);
    seen[at(nr, nc)] = 1;
    cells.push(at((r + nr) / 2, (c + nc) / 2), at(nr, nc));
    stack.push([nr, nc]);
  }
  return { mode: 'carve', cells };
}

export function scatterWalls(rows, cols, rng = Math.random, density = 0.28) {
  const cells = [];
  for (let i = 0; i < rows * cols; i++) if (rng() < density) cells.push(i);
  return { mode: 'add', cells: shuffle(cells, rng) };
}

export function scatterWeights(rows, cols, rng = Math.random, density = 0.3) {
  const cells = [];
  for (let i = 0; i < rows * cols; i++) if (rng() < density) cells.push(i);
  return { mode: 'weights', cells: shuffle(cells, rng) };
}

export const MAZES = {
  division: { name: 'Recursive division', make: recursiveDivision, aligned: true },
  backtracker: { name: 'Backtracker maze', make: backtracker, aligned: true },
  scatter: { name: 'Random walls', make: scatterWalls, aligned: false },
  weights: { name: 'Random weights', make: scatterWeights, aligned: false },
};
