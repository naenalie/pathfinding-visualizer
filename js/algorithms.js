import { MinHeap } from './pq.js';

/**
 * The grid is stored as flat typed arrays. A cell's index is
 * `row * cols + col`.
 *
 *  - walls[i]   = 1 if the cell is blocked
 *  - weights[i] = cost of stepping onto the cell (0 means the default cost 1)
 *
 * Every algorithm has the same signature:
 *   run(grid, start, end, { diagonal }) -> { visited, path, found, cost }
 * where `visited` is the order in which cells were expanded (used for the
 * animation) and `path` runs from start to end inclusive.
 */

export const WEIGHT_COST = 5;
const SQRT2 = Math.SQRT2;
const EPS = 1e-9;

export function createGrid(rows, cols) {
  return {
    rows,
    cols,
    walls: new Uint8Array(rows * cols),
    weights: new Uint8Array(rows * cols),
  };
}

const ORTHOGONAL = [[-1, 0], [0, 1], [1, 0], [0, -1]]; // up, right, down, left
const DIAGONAL = [[-1, 1], [1, 1], [1, -1], [-1, -1]];

/** Walkable neighbours of cell i. Diagonal moves may not cut wall corners. */
export function neighbors(grid, i, diagonal = false) {
  const { rows, cols, walls } = grid;
  const r = (i / cols) | 0;
  const c = i % cols;
  const out = [];
  for (const [dr, dc] of ORTHOGONAL) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
    const n = nr * cols + nc;
    if (!walls[n]) out.push(n);
  }
  if (diagonal) {
    for (const [dr, dc] of DIAGONAL) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const n = nr * cols + nc;
      if (walls[n]) continue;
      if (walls[nr * cols + c] || walls[r * cols + nc]) continue; // no corner cutting
      out.push(n);
    }
  }
  return out;
}

export function cellCost(grid, i) {
  return grid.weights[i] || 1;
}

/** Cost of moving from `from` onto the neighbouring cell `to`. */
export function stepCost(grid, from, to) {
  const { cols } = grid;
  const diagonalMove = from % cols !== to % cols && ((from / cols) | 0) !== ((to / cols) | 0);
  return cellCost(grid, to) * (diagonalMove ? SQRT2 : 1);
}

/** Manhattan distance on 4-way grids, octile distance when diagonals are on. */
export function heuristic(grid, a, b, diagonal = false) {
  const { cols } = grid;
  const dr = Math.abs(((a / cols) | 0) - ((b / cols) | 0));
  const dc = Math.abs((a % cols) - (b % cols));
  if (!diagonal) return dr + dc;
  return dr + dc + (SQRT2 - 2) * Math.min(dr, dc);
}

export function pathCost(grid, path) {
  let cost = 0;
  for (let k = 1; k < path.length; k++) cost += stepCost(grid, path[k - 1], path[k]);
  return cost;
}

function tracePath(prev, end) {
  const path = [];
  for (let n = end; n !== -1; n = prev[n]) path.push(n);
  return path.reverse();
}

function finish(grid, visited, path) {
  const found = path.length > 0;
  return { visited, path, found, cost: found ? pathCost(grid, path) : Infinity };
}

function setup(grid) {
  const n = grid.rows * grid.cols;
  return { prev: new Int32Array(n).fill(-1), seen: new Uint8Array(n) };
}

/* ------------------------------------------------------------------ */

export function bfs(grid, start, end, { diagonal = false } = {}) {
  const { prev, seen } = setup(grid);
  const queue = [start];
  const visited = [];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    visited.push(u);
    if (u === end) return finish(grid, visited, tracePath(prev, end));
    for (const v of neighbors(grid, u, diagonal)) {
      if (seen[v]) continue;
      seen[v] = 1;
      prev[v] = u;
      queue.push(v);
    }
  }
  return finish(grid, visited, []);
}

export function dfs(grid, start, end, { diagonal = false } = {}) {
  const { prev, seen } = setup(grid);
  const stack = [start];
  const visited = [];
  while (stack.length) {
    const u = stack.pop();
    if (seen[u]) continue;
    seen[u] = 1;
    visited.push(u);
    if (u === end) return finish(grid, visited, tracePath(prev, end));
    const ns = neighbors(grid, u, diagonal);
    // Push in reverse so the first direction (up) is explored first.
    for (let k = ns.length - 1; k >= 0; k--) {
      const v = ns[k];
      if (seen[v]) continue;
      prev[v] = u;
      stack.push(v);
    }
  }
  return finish(grid, visited, []);
}

export function dijkstra(grid, start, end, { diagonal = false } = {}) {
  const { prev, seen: closed } = setup(grid);
  const dist = new Float64Array(grid.rows * grid.cols).fill(Infinity);
  const heap = new MinHeap();
  const visited = [];
  dist[start] = 0;
  heap.push(start, 0);
  while (heap.size) {
    const { value: u, primary: d } = heap.pop();
    if (closed[u]) continue;
    closed[u] = 1;
    visited.push(u);
    if (u === end) return finish(grid, visited, tracePath(prev, end));
    for (const v of neighbors(grid, u, diagonal)) {
      if (closed[v]) continue;
      const nd = d + stepCost(grid, u, v);
      if (nd < dist[v] - EPS) {
        dist[v] = nd;
        prev[v] = u;
        heap.push(v, nd);
      }
    }
  }
  return finish(grid, visited, []);
}

export function astar(grid, start, end, { diagonal = false } = {}) {
  const { prev, seen: closed } = setup(grid);
  const g = new Float64Array(grid.rows * grid.cols).fill(Infinity);
  const heap = new MinHeap();
  const visited = [];
  g[start] = 0;
  const h0 = heuristic(grid, start, end, diagonal);
  heap.push(start, h0, h0);
  while (heap.size) {
    const { value: u } = heap.pop();
    if (closed[u]) continue;
    closed[u] = 1;
    visited.push(u);
    if (u === end) return finish(grid, visited, tracePath(prev, end));
    for (const v of neighbors(grid, u, diagonal)) {
      if (closed[v]) continue;
      const ng = g[u] + stepCost(grid, u, v);
      if (ng < g[v] - EPS) {
        g[v] = ng;
        prev[v] = u;
        const h = heuristic(grid, v, end, diagonal);
        heap.push(v, ng + h, h); // ties broken toward the goal
      }
    }
  }
  return finish(grid, visited, []);
}

export function greedy(grid, start, end, { diagonal = false } = {}) {
  const { prev, seen } = setup(grid);
  const closed = new Uint8Array(grid.rows * grid.cols);
  const heap = new MinHeap();
  const visited = [];
  seen[start] = 1;
  heap.push(start, heuristic(grid, start, end, diagonal));
  while (heap.size) {
    const { value: u } = heap.pop();
    if (closed[u]) continue;
    closed[u] = 1;
    visited.push(u);
    if (u === end) return finish(grid, visited, tracePath(prev, end));
    for (const v of neighbors(grid, u, diagonal)) {
      if (seen[v]) continue;
      seen[v] = 1;
      prev[v] = u;
      heap.push(v, heuristic(grid, v, end, diagonal));
    }
  }
  return finish(grid, visited, []);
}

/**
 * Two breadth-first searches, one from each end. The side with the smaller
 * frontier expands one whole layer at a time; the first layer in which the
 * two searches touch gives a path with the fewest moves.
 */
export function bidirectional(grid, start, end, { diagonal = false } = {}) {
  if (start === end) return finish(grid, [start], [start]);
  const n = grid.rows * grid.cols;
  const prevA = new Int32Array(n).fill(-1);
  const prevB = new Int32Array(n).fill(-1);
  const distA = new Int32Array(n).fill(-1);
  const distB = new Int32Array(n).fill(-1);
  distA[start] = 0;
  distB[end] = 0;
  let frontA = [start];
  let frontB = [end];
  const visited = [];
  let meet = -1;
  let best = Infinity;

  while (frontA.length && frontB.length && meet === -1) {
    const fromStart = frontA.length <= frontB.length;
    const front = fromStart ? frontA : frontB;
    const dist = fromStart ? distA : distB;
    const other = fromStart ? distB : distA;
    const prev = fromStart ? prevA : prevB;
    const next = [];
    for (const u of front) {
      visited.push(u);
      for (const v of neighbors(grid, u, diagonal)) {
        if (dist[v] !== -1) continue;
        dist[v] = dist[u] + 1;
        prev[v] = u;
        next.push(v);
        if (other[v] !== -1 && dist[v] + other[v] < best) {
          best = dist[v] + other[v];
          meet = v;
        }
      }
    }
    if (fromStart) frontA = next;
    else frontB = next;
  }

  if (meet === -1) return finish(grid, visited, []);
  const path = tracePath(prevA, meet);
  for (let v = prevB[meet]; v !== -1; v = prevB[v]) path.push(v);
  return finish(grid, visited, path);
}

/* ------------------------------------------------------------------ */

export const ALGORITHMS = {
  astar: {
    name: 'A* Search',
    run: astar,
    weighted: true,
    shortest: 'Always',
    heuristic: true,
    complexity: 'O(E log V)',
    structure: 'Priority queue on f = g + h',
    description:
      'Scores every cell with f = g + h: the cost paid so far (g) plus a heuristic guess of the distance left (h). It always expands the lowest score, so it heads for the goal while still guaranteeing the cheapest path when the heuristic never overestimates.',
  },
  dijkstra: {
    name: "Dijkstra's Algorithm",
    run: dijkstra,
    weighted: true,
    shortest: 'Always',
    heuristic: false,
    complexity: 'O(E log V)',
    structure: 'Priority queue on distance',
    description:
      'Expands cells in order of their distance from the start, like a ripple that slows down over heavy cells. It guarantees the cheapest path but explores in every direction because it knows nothing about where the goal is.',
  },
  greedy: {
    name: 'Greedy Best-First',
    run: greedy,
    weighted: false,
    shortest: 'No',
    heuristic: true,
    complexity: 'O(E log V)',
    structure: 'Priority queue on h',
    description:
      'Always expands the cell that looks closest to the goal by heuristic alone and ignores the cost already paid. Often very fast, but it walks into dead ends and through heavy cells, so the path can be far from the best one.',
  },
  bfs: {
    name: 'Breadth-First Search',
    run: bfs,
    weighted: false,
    shortest: 'Fewest moves',
    heuristic: false,
    complexity: 'O(V + E)',
    structure: 'FIFO queue',
    description:
      'Explores the grid layer by layer with a queue. It finds the path with the fewest moves, but treats heavy cells like any other cell.',
  },
  bidirectional: {
    name: 'Bidirectional BFS',
    run: bidirectional,
    weighted: false,
    shortest: 'Fewest moves',
    heuristic: false,
    complexity: 'O(V + E)',
    structure: 'Two FIFO queues',
    description:
      'Runs two breadth-first searches at once, one from the start and one from the goal, and stops where they meet. Two small circles cover far less ground than one big one.',
  },
  dfs: {
    name: 'Depth-First Search',
    run: dfs,
    weighted: false,
    shortest: 'No',
    heuristic: false,
    complexity: 'O(V + E)',
    structure: 'LIFO stack',
    description:
      'Dives as deep as it can along one direction before backtracking. It will find the goal if a path exists, but the path is usually long and winding. Shown here to compare against the others.',
  },
};
