import { ALGORITHMS, WEIGHT_COST, createGrid } from './algorithms.js?v=17';
import { MAZES } from './mazes.js?v=17';

/* ------------------------------------------------------------------ */
/* State                                                              */
/* ------------------------------------------------------------------ */

const SPEEDS = {
  slow: { visit: 30, path: 14 },
  normal: { visit: 140, path: 40 },
  fast: { visit: 600, path: 120 },
  instant: null,
};

const state = {
  grid: null,
  start: 0,
  end: 0,
  cells: [],
  algo: 'astar',
  tool: 'wall',
  speed: 'normal',
  diagonal: false,
  busy: false, // an animation (search or maze) is playing
  live: false, // a search has finished: edits now re-run it instantly
  anim: null, // { cancelled } token of the running animation
};

const $ = (id) => document.getElementById(id);
const board = $('board');
const boardWrap = $('boardWrap');
const runBtn = $('runBtn');
const algoSelect = $('algoSelect');

/* ------------------------------------------------------------------ */
/* Board setup                                                        */
/* ------------------------------------------------------------------ */

function cellSize() {
  return window.innerWidth < 560 ? 22 : 26;
}

function boardDimensions() {
  const size = cellSize();
  const rect = boardWrap.getBoundingClientRect();
  const odd = (n) => (n % 2 === 0 ? n - 1 : n);
  // Leave room for the paper frame and the blobs peeking out behind it.
  const padX = window.innerWidth < 560 ? 44 : 104;
  const padY = window.innerWidth < 560 ? 44 : 76;
  const cols = Math.max(11, odd(Math.floor((rect.width - 10 - padX) / (size + 1))));
  const rows = Math.max(11, odd(Math.floor((rect.height - 10 - padY) / (size + 1))));
  return { rows, cols, size };
}

function buildBoard(keep = false) {
  const { rows, cols, size } = boardDimensions();
  const old = state.grid;
  if (keep && old && old.rows === rows && old.cols === cols) return;

  const grid = createGrid(rows, cols);
  let start;
  let end;
  if (keep && old) {
    // A maze drawn for another size would be cut off, so start clean but keep
    // the start and goal in the same relative spots.
    const move = (i) => {
      const r = Math.round((((i / old.cols) | 0) / (old.rows - 1)) * (rows - 1)) | 1;
      const c = Math.round(((i % old.cols) / (old.cols - 1)) * (cols - 1)) | 1;
      return Math.min(r, rows - 2) * cols + Math.min(c, cols - 2);
    };
    start = move(state.start);
    end = move(state.end);
    if (end === start) end = start + 1;
  } else {
    const mid = (rows >> 1) | 1;
    start = mid * cols + (Math.floor(cols * 0.2) | 1);
    end = mid * cols + (Math.floor(cols * 0.8) | 1);
  }
  grid.walls[start] = grid.walls[end] = 0;
  grid.weights[start] = grid.weights[end] = 0;

  state.grid = grid;
  state.start = start;
  state.end = end;
  state.live = false;

  document.documentElement.style.setProperty('--cell', `${size}px`);
  board.style.gridTemplateColumns = `repeat(${cols}, var(--cell))`;
  const frag = document.createDocumentFragment();
  state.cells = new Array(rows * cols);
  for (let i = 0; i < rows * cols; i++) {
    const el = document.createElement('div');
    el.dataset.i = i;
    state.cells[i] = el;
    frag.appendChild(el);
  }
  board.replaceChildren(frag);
  renderAll();
  resetStats();
}

function baseClass(i) {
  const { walls, weights } = state.grid;
  let cls = 'cell';
  if (i === state.start) cls += ' start';
  else if (i === state.end) cls += ' end';
  if (walls[i]) cls += ' wall';
  else if (weights[i]) cls += ' weight';
  return cls;
}

function renderCell(i, extra = '') {
  state.cells[i].className = baseClass(i) + extra;
}

function renderAll() {
  for (let i = 0; i < state.cells.length; i++) renderCell(i, ' instant');
}

/* ------------------------------------------------------------------ */
/* Search                                                             */
/* ------------------------------------------------------------------ */

function search() {
  const algo = ALGORITHMS[state.algo];
  const t0 = performance.now();
  const result = algo.run(state.grid, state.start, state.end, { diagonal: state.diagonal });
  result.ms = performance.now() - t0;
  return result;
}

function showStats(result, visitedSoFar = result.visited.length, done = true) {
  $('statVisited').textContent = visitedSoFar.toLocaleString();
  if (!done) return;
  $('statLength').textContent = result.found ? (result.path.length - 1).toLocaleString() : '—';
  $('statCost').textContent = result.found ? formatCost(result.cost) : '—';
  $('statTime').textContent = `${result.ms < 1 ? result.ms.toFixed(2) : result.ms.toFixed(1)} ms`;
}

function resetStats() {
  $('statVisited').textContent = '0';
  $('statLength').textContent = '0';
  $('statCost').textContent = '0';
  $('statTime').textContent = '0 ms';
}

function formatCost(cost) {
  return Number.isInteger(cost) ? cost.toLocaleString() : cost.toFixed(1);
}

/** Paint a finished search with no animation (used while editing a solved board). */
function paintInstant(result) {
  const visited = new Uint8Array(state.cells.length);
  const path = new Uint8Array(state.cells.length);
  for (const i of result.visited) visited[i] = 1;
  for (const i of result.path) path[i] = 1;
  for (let i = 0; i < state.cells.length; i++) {
    let extra = ' instant';
    if (visited[i]) extra += ' visited';
    if (path[i]) extra += ' path';
    renderCell(i, extra);
  }
  showStats(result);
}

function rerunLive() {
  if (!state.live) return;
  const result = search();
  paintInstant(result);
}

/**
 * Reveal `list` a few cells per frame at `rate` cells per second.
 * Resolves true when finished, false when cancelled.
 */
function playList(list, rate, onCell, token) {
  return new Promise((resolve) => {
    let k = 0;
    let budget = 0;
    let last = performance.now();
    const frame = (now) => {
      if (token.cancelled) return resolve(false);
      budget += ((now - last) / 1000) * rate;
      last = now;
      let n = Math.floor(budget);
      budget -= n;
      if (k === 0 && n === 0) n = 1;
      while (n-- > 0 && k < list.length) onCell(list[k++], k);
      if (k < list.length) requestAnimationFrame(frame);
      else resolve(true);
    };
    requestAnimationFrame(frame);
  });
}

async function visualize() {
  if (state.busy) return stop();
  const result = search();
  const speed = SPEEDS[state.speed];
  if (!speed) {
    state.live = true;
    paintInstant(result);
    if (!result.found) toast('Tidak ada jalur ke tujuan');
    return;
  }

  clearPath();
  const token = beginBusy(true);
  resetStats();
  const visited = await playList(
    result.visited,
    speed.visit,
    (i, count) => {
      state.cells[i].classList.add('visited');
      if (count % 4 === 0 || count === result.visited.length) $('statVisited').textContent = count.toLocaleString();
    },
    token,
  );
  if (visited && result.found) {
    await playList(result.path, speed.path, (i) => state.cells[i].classList.add('path'), token);
  }
  if (!token.cancelled) {
    showStats(result);
    state.live = true;
    if (!result.found) toast('Tidak ada jalur ke tujuan');
  }
  endBusy();
}

function stop() {
  if (state.anim) state.anim.cancelled = true;
  endBusy();
  clearPath();
}

function beginBusy(stoppable) {
  state.busy = true;
  state.live = false;
  state.anim = { cancelled: false };
  document.body.classList.add('busy');
  runBtn.classList.toggle('stop', stoppable);
  runBtn.disabled = !stoppable;
  runBtn.querySelector('span').textContent = stoppable ? 'Berhenti' : 'Jalankan';
  for (const id of ['mazeBtn', 'clearWallsBtn', 'resetBtn', 'compareBtn', 'mazeSelect', 'diagonalToggle']) $(id).disabled = true;
  return state.anim;
}

function endBusy() {
  state.busy = false;
  state.anim = null;
  document.body.classList.remove('busy');
  runBtn.classList.remove('stop');
  runBtn.disabled = false;
  runBtn.querySelector('span').textContent = 'Jalankan';
  for (const id of ['mazeBtn', 'clearWallsBtn', 'resetBtn', 'compareBtn', 'mazeSelect', 'diagonalToggle']) $(id).disabled = false;
}

function clearPath() {
  state.live = false;
  renderAll();
  resetStats();
}

/* ------------------------------------------------------------------ */
/* Mazes                                                              */
/* ------------------------------------------------------------------ */

function snapOdd(i) {
  const { rows, cols } = state.grid;
  let r = (i / cols) | 0;
  let c = i % cols;
  if (r % 2 === 0) r = r + 1 < rows - 1 ? r + 1 : r - 1;
  if (c % 2 === 0) c = c + 1 < cols - 1 ? c + 1 : c - 1;
  return r * cols + c;
}

async function generateMaze() {
  if (state.busy) return;
  const key = $('mazeSelect').value;
  const maze = MAZES[key];
  const { grid } = state;
  const { rows, cols } = grid;

  if (maze.aligned) {
    state.start = snapOdd(state.start);
    state.end = snapOdd(state.end);
    if (state.end === state.start) state.end = snapOdd(state.start + 2);
  }
  const plan = maze.make(rows, cols);
  const keepClear = (i) => i !== state.start && i !== state.end;

  if (plan.mode !== 'weights') grid.walls.fill(0);
  grid.weights.fill(0);
  if (plan.mode === 'carve') grid.walls.fill(1);
  grid.walls[state.start] = grid.walls[state.end] = 0;
  clearPath();

  const cells = plan.cells.filter(keepClear);
  const token = beginBusy(false);
  const rate = Math.max(120, cells.length / 1.6); // about 1.6 seconds whatever the size

  if (plan.mode === 'add') {
    for (const i of cells) grid.walls[i] = 1;
    await playList(cells, rate, (i) => renderCell(i), token);
  } else if (plan.mode === 'carve') {
    for (const i of cells) grid.walls[i] = 0;
    for (let i = 0; i < state.cells.length; i++) if (keepClear(i)) state.cells[i].className = 'cell wall instant';
    await playList(cells, rate, (i) => renderCell(i, ' instant'), token);
  } else {
    const heavy = cells.filter((i) => !grid.walls[i]);
    for (const i of heavy) grid.weights[i] = WEIGHT_COST;
    await playList(heavy, rate, (i) => renderCell(i), token);
  }
  endBusy();
  renderAll();
}

/* ------------------------------------------------------------------ */
/* Drawing with mouse, pen and touch                                  */
/* ------------------------------------------------------------------ */

let drag = null; // { kind: 'start' | 'end' | 'paint', value, last }

function cellAt(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el || el.parentElement !== board) return -1;
  return Number(el.dataset.i);
}

function lineBetween(a, b) {
  const { cols } = state.grid;
  let r0 = (a / cols) | 0;
  let c0 = a % cols;
  const r1 = (b / cols) | 0;
  const c1 = b % cols;
  const dr = Math.abs(r1 - r0);
  const dc = Math.abs(c1 - c0);
  const sr = r0 < r1 ? 1 : -1;
  const sc = c0 < c1 ? 1 : -1;
  let err = dc - dr;
  const out = [];
  for (;;) {
    out.push(r0 * cols + c0);
    if (r0 === r1 && c0 === c1) break;
    const e2 = 2 * err;
    if (e2 > -dr) { err -= dr; c0 += sc; }
    if (e2 < dc) { err += dc; r0 += sr; }
  }
  return out;
}

function paint(i, value) {
  if (i === state.start || i === state.end) return;
  const { walls, weights } = state.grid;
  if (state.tool === 'wall') {
    walls[i] = value ? 1 : 0;
    if (value) weights[i] = 0;
  } else if (state.tool === 'weight') {
    weights[i] = value ? WEIGHT_COST : 0;
    if (value) walls[i] = 0;
  } else {
    walls[i] = 0;
    weights[i] = 0;
  }
  if (!state.live) renderCell(i);
}

function moveMarker(kind, i) {
  const other = kind === 'start' ? state.end : state.start;
  if (i === other || state.grid.walls[i]) return;
  const prev = state[kind];
  state[kind] = i;
  state.grid.weights[i] = 0;
  if (!state.live) {
    renderCell(prev);
    renderCell(i);
  }
}

board.addEventListener('pointerdown', (e) => {
  if (state.busy || e.button > 0) return;
  const i = cellAt(e.clientX, e.clientY);
  if (i < 0) return;
  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  if (!state.live && board.querySelector('.visited')) clearPath();

  if (i === state.start || i === state.end) {
    drag = { kind: i === state.start ? 'start' : 'end', last: i };
    board.classList.add('dragging');
    return;
  }
  const { walls, weights } = state.grid;
  const value = state.tool === 'wall' ? !walls[i] : state.tool === 'weight' ? !weights[i] : false;
  drag = { kind: 'paint', value, last: i };
  paint(i, value);
  rerunLive();
});

board.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const i = cellAt(e.clientX, e.clientY);
  if (i < 0 || i === drag.last) return;
  if (drag.kind === 'paint') {
    for (const j of lineBetween(drag.last, i)) paint(j, drag.value);
  } else {
    moveMarker(drag.kind, i);
  }
  drag.last = i;
  rerunLive();
});

const endDrag = () => {
  drag = null;
  board.classList.remove('dragging');
};
board.addEventListener('pointerup', endDrag);
board.addEventListener('pointercancel', endDrag);
board.addEventListener('contextmenu', (e) => e.preventDefault());

/* ------------------------------------------------------------------ */
/* Controls                                                           */
/* ------------------------------------------------------------------ */

function renderAlgoInfo() {
  const a = ALGORITHMS[state.algo];
  const badges = [
    a.weighted ? ['good', 'Pakai beban'] : ['warn', 'Abaikan beban'],
    a.shortest === 'Always'
      ? ['good', 'Pasti jalur terpendek']
      : a.shortest === 'No'
        ? ['bad', 'Tidak pasti terpendek']
        : ['warn', 'Langkah paling sedikit'],
  ];
  if (a.heuristic) badges.push(['', 'Heuristik']);
  $('algoBadges').replaceChildren(
    ...badges.map(([tone, text]) => {
      const b = document.createElement('span');
      b.className = `badge ${tone}`;
      b.textContent = text;
      return b;
    }),
  );
  $('algoDesc').textContent = a.description;
  $('algoStructure').textContent = a.structure;
  $('algoComplexity').textContent = a.complexity;
}

function setupSegmented(groupId, attr, onPick) {
  const group = $(groupId);
  const buttons = [...group.querySelectorAll('button')];
  const pick = (btn) => {
    for (const b of buttons) b.setAttribute('aria-checked', String(b === btn));
    onPick(btn.dataset[attr]);
  };
  for (const b of buttons) b.addEventListener('click', () => pick(b));
  return (value) => pick(buttons.find((b) => b.dataset[attr] === value));
}

for (const [key, a] of Object.entries(ALGORITHMS)) algoSelect.add(new Option(a.name, key));
algoSelect.value = state.algo;
algoSelect.addEventListener('change', () => {
  state.algo = algoSelect.value;
  renderAlgoInfo();
  if (state.busy) stop();
  rerunLive();
});

const pickTool = setupSegmented('toolGroup', 'tool', (t) => (state.tool = t));
setupSegmented('speedGroup', 'speed', (s) => (state.speed = s));

$('diagonalToggle').addEventListener('change', (e) => {
  state.diagonal = e.target.checked;
  $('heuristicNote').textContent = state.diagonal ? 'Heuristik oktil' : 'Heuristik Manhattan';
  rerunLive();
});

runBtn.addEventListener('click', visualize);
$('mazeBtn').addEventListener('click', generateMaze);
$('clearPathBtn').addEventListener('click', () => (state.busy ? stop() : clearPath()));
$('clearWallsBtn').addEventListener('click', () => {
  state.grid.walls.fill(0);
  state.grid.weights.fill(0);
  if (state.live) rerunLive();
  else clearPath();
});
$('resetBtn').addEventListener('click', () => buildBoard(false));
$('compareBtn').addEventListener('click', compareAll);

document.addEventListener('keydown', (e) => {
  if (e.target.closest('select, input, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'v') visualize();
  else if (k === 'c') state.busy ? stop() : clearPath();
  else if (k === 'escape' && state.busy) stop();
  else if (k === '1') pickTool('wall');
  else if (k === '2') pickTool('weight');
  else if (k === '3') pickTool('erase');
});

/* ------------------------------------------------------------------ */
/* Compare every algorithm on the current board                       */
/* ------------------------------------------------------------------ */

function compareAll() {
  if (state.busy) return;
  const rows = Object.entries(ALGORITHMS).map(([key, a]) => {
    const t0 = performance.now();
    const r = a.run(state.grid, state.start, state.end, { diagonal: state.diagonal });
    return { key, name: a.name, ...r, ms: performance.now() - t0 };
  });
  const found = rows.filter((r) => r.found);
  const bestCost = Math.min(...found.map((r) => r.cost));
  const fewestVisited = Math.min(...found.map((r) => r.visited.length));
  const body = $('compareBody');
  body.replaceChildren(
    ...rows.map((r) => {
      const tr = document.createElement('tr');
      if (r.key === state.algo) tr.className = 'current';
      const cheapest = r.found && Math.abs(r.cost - bestCost) < 1e-6;
      const cells = [
        r.name,
        r.visited.length.toLocaleString(),
        r.found ? (r.path.length - 1).toLocaleString() : 'tidak ada jalur',
        r.found ? formatCost(r.cost) : '—',
        `${r.ms.toFixed(2)} ms`,
      ];
      cells.forEach((text, col) => {
        const td = document.createElement('td');
        td.textContent = text;
        if (!r.found && col > 1) td.className = 'none';
        if (col === 1 && r.found && r.visited.length === fewestVisited) td.innerHTML = `<span class="best">${text}</span>`;
        if (col === 3 && cheapest) {
          const tag = document.createElement('span');
          tag.className = 'tag';
          tag.textContent = 'termurah';
          td.append(tag);
        }
        tr.append(td);
      });
      return tr;
    }),
  );
  $('compareNote').textContent = found.length
    ? 'Papan, titik awal dan tujuannya sama. Angka oranye menandai sel yang paling sedikit dijelajahi, label hitam menandai jalur termurah.'
    : 'Tujuan tidak bisa dicapai di papan ini.';
  $('compareDialog').showModal();
}

/* ------------------------------------------------------------------ */
/* Misc                                                               */
/* ------------------------------------------------------------------ */

let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.busy) return;
    const wasLive = state.live;
    buildBoard(true);
    if (wasLive) {
      state.live = true;
      rerunLive();
    }
  }, 200);
});

renderAlgoInfo();
buildBoard(false);
