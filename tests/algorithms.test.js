import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALGORITHMS, createGrid, neighbors, pathCost, WEIGHT_COST } from '../js/algorithms.js';
import { MAZES } from '../js/mazes.js';

// Small deterministic random generator so failures are reproducible.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBoard(rng, { weights = false } = {}) {
  const rows = 5 + Math.floor(rng() * 16);
  const cols = 5 + Math.floor(rng() * 16);
  const grid = createGrid(rows, cols);
  for (let i = 0; i < rows * cols; i++) {
    if (rng() < 0.3) grid.walls[i] = 1;
    else if (weights && rng() < 0.3) grid.weights[i] = WEIGHT_COST;
  }
  const start = Math.floor(rng() * rows * cols);
  let end = Math.floor(rng() * rows * cols);
  if (end === start) end = (end + 1) % (rows * cols);
  grid.walls[start] = grid.walls[end] = 0;
  return { grid, start, end };
}

function assertValidPath(grid, start, end, path, diagonal) {
  assert.equal(path[0], start);
  assert.equal(path[path.length - 1], end);
  for (let k = 1; k < path.length; k++) {
    assert.ok(neighbors(grid, path[k - 1], diagonal).includes(path[k]), 'consecutive cells must be neighbours');
  }
  assert.equal(new Set(path).size, path.length, 'path must not repeat cells');
}

const close = (a, b) => Math.abs(a - b) < 1e-6;

for (const diagonal of [false, true]) {
  test(`every algorithm agrees on reachability and returns valid paths (diagonal=${diagonal})`, () => {
    const rng = mulberry32(diagonal ? 7 : 3);
    for (let n = 0; n < 400; n++) {
      const { grid, start, end } = randomBoard(rng, { weights: true });
      const reference = ALGORITHMS.dijkstra.run(grid, start, end, { diagonal });
      for (const [key, algo] of Object.entries(ALGORITHMS)) {
        const res = algo.run(grid, start, end, { diagonal });
        assert.equal(res.found, reference.found, `${key} reachability`);
        if (res.found) {
          assertValidPath(grid, start, end, res.path, diagonal);
          assert.ok(close(res.cost, pathCost(grid, res.path)));
          assert.ok(res.cost >= reference.cost - 1e-6, `${key} cannot beat Dijkstra`);
        }
      }
    }
  });

  test(`A* matches Dijkstra's cost on weighted boards (diagonal=${diagonal})`, () => {
    const rng = mulberry32(diagonal ? 11 : 13);
    for (let n = 0; n < 400; n++) {
      const { grid, start, end } = randomBoard(rng, { weights: true });
      const d = ALGORITHMS.dijkstra.run(grid, start, end, { diagonal });
      const a = ALGORITHMS.astar.run(grid, start, end, { diagonal });
      if (d.found) assert.ok(close(a.cost, d.cost), `A* ${a.cost} vs Dijkstra ${d.cost}`);
      assert.ok(a.visited.length <= d.visited.length + 1, 'A* should not explore more than Dijkstra');
    }
  });

  test(`BFS and bidirectional BFS find the fewest moves (diagonal=${diagonal})`, () => {
    const rng = mulberry32(diagonal ? 17 : 19);
    for (let n = 0; n < 400; n++) {
      const { grid, start, end } = randomBoard(rng);
      const b = ALGORITHMS.bfs.run(grid, start, end, { diagonal });
      const bi = ALGORITHMS.bidirectional.run(grid, start, end, { diagonal });
      assert.equal(bi.found, b.found);
      if (b.found) assert.equal(bi.path.length, b.path.length);
      if (!diagonal) {
        const d = ALGORITHMS.dijkstra.run(grid, start, end);
        if (d.found) assert.equal(b.path.length - 1, d.cost);
      }
    }
  });
}

test('diagonal moves never cut a wall corner', () => {
  const grid = createGrid(3, 3);
  grid.walls[1] = 1; // above the centre
  assert.ok(!neighbors(grid, 4, true).includes(0));
  assert.ok(!neighbors(grid, 4, true).includes(2));
  assert.ok(neighbors(grid, 4, true).includes(6));
});

test('an unreachable goal is reported as not found', () => {
  const grid = createGrid(5, 5);
  for (let c = 0; c < 5; c++) grid.walls[2 * 5 + c] = 1;
  for (const algo of Object.values(ALGORITHMS)) {
    const res = algo.run(grid, 0, 24);
    assert.equal(res.found, false);
    assert.equal(res.path.length, 0);
  }
});

for (const key of ['division', 'backtracker']) {
  test(`${MAZES[key].name} connects every corridor cell`, () => {
    const rng = mulberry32(5);
    for (const [rows, cols] of [[21, 41], [15, 15], [11, 31], [25, 9]]) {
      const plan = MAZES[key].make(rows, cols, rng);
      const grid = createGrid(rows, cols);
      if (plan.mode === 'carve') {
        grid.walls.fill(1);
        for (const i of plan.cells) grid.walls[i] = 0;
      } else {
        for (const i of plan.cells) grid.walls[i] = 1;
      }
      const from = 1 * cols + 1;
      for (let r = 1; r < rows; r += 2) {
        for (let c = 1; c < cols; c += 2) {
          assert.equal(grid.walls[r * cols + c], 0);
          assert.ok(ALGORITHMS.bfs.run(grid, from, r * cols + c).found, `(${r},${c}) reachable`);
        }
      }
    }
  });
}
