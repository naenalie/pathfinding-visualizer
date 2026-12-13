# Pathfinding Visualizer

**[Live demo → naenalie.github.io/pathfinding-visualizer](https://naenalie.github.io/pathfinding-visualizer/)**

An interactive playground for graph search. Draw walls and heavy terrain, drop in a maze, then watch six classic algorithms explore the grid cell by cell and trace the route they found.

![A* finding the cheapest route through a weighted maze](docs/screenshot.png)

Built with plain HTML, CSS and JavaScript (ES modules). No framework, no build step, no dependencies.

## Features

- **Six algorithms**: A\*, Dijkstra, Greedy Best-First, Breadth-First Search, Bidirectional BFS and Depth-First Search.
- **Draw on the grid** with mouse, pen or touch: walls, weighted cells (cost 5) and an eraser. Fast strokes are filled in with Bresenham's line algorithm, so lines have no gaps.
- **Drag the start and goal**. Once a search has finished, every edit re-runs it instantly, so you can watch the path bend around new walls in real time.
- **Maze generators**: recursive division, randomized depth-first backtracker, random walls and random weights, each animated as it is built.
- **Diagonal movement** toggle with corner-cutting prevention. The heuristic switches from Manhattan to octile distance to stay admissible.
- **Live stats**: cells visited, path length, path cost and search time.
- **Compare all**: runs every algorithm on the current board and shows which one explored the fewest cells and which ones found the cheapest path.
- **Explanations** for each algorithm: what it does, its data structure, its time complexity and whether it guarantees the shortest path.
- Four animation speeds, keyboard shortcuts and a responsive layout for phones and tablets.

## The algorithms

| Algorithm | Data structure | Uses weights | Shortest path? | Time |
| --- | --- | --- | --- | --- |
| A\* | Priority queue on f = g + h | Yes | Yes (admissible heuristic) | O(E log V) |
| Dijkstra | Priority queue on distance | Yes | Yes | O(E log V) |
| Greedy Best-First | Priority queue on h | No | No | O(E log V) |
| Breadth-First Search | FIFO queue | No | Fewest moves only | O(V + E) |
| Bidirectional BFS | Two FIFO queues | No | Fewest moves only | O(V + E) |
| Depth-First Search | LIFO stack | No | No | O(V + E) |

A few things worth trying:

- Scatter random weights and compare BFS with Dijkstra. BFS walks straight through the heavy cells because it only counts moves; Dijkstra goes around them.
- Run Dijkstra and then A\* on an open board. Both find a path of the same cost, but A\* explores a narrow cone toward the goal instead of a full circle.
- Put the goal behind a long wall and run Greedy Best-First. It rushes toward the goal, hits the wall and ends up with a much longer route.

## How it works

The grid is stored as flat typed arrays (`walls` and `weights`), with each cell addressed as `row * cols + col`. Every algorithm is a pure function with the same signature:

```js
run(grid, start, end, { diagonal }) // -> { visited, path, found, cost }
```

`visited` is the order in which cells were expanded and `path` is the route from start to goal. The UI never steps through the algorithm itself: it runs the search to completion in a few milliseconds, then replays `visited` and `path` with `requestAnimationFrame` at the chosen speed. This keeps the algorithms simple to read and test, and it is what makes the instant re-run while dragging possible.

Some details:

- **Priority queue**: a small binary heap (`js/pq.js`) with deterministic tie-breaking. A\* breaks ties on the heuristic, which keeps it heading straight for the goal on open ground.
- **Movement cost**: entering a cell costs 1, or 5 for a weighted cell, multiplied by √2 for a diagonal step.
- **Heuristics**: Manhattan distance for 4-way movement and octile distance with diagonals. Both never overestimate, so A\* stays optimal.
- **Bidirectional BFS** expands whichever frontier is smaller, one full layer at a time, which guarantees the fewest moves when the two searches meet.
- **Mazes** use odd grid dimensions so corridors sit on odd coordinates. Both maze generators produce perfect mazes, where every corridor cell is reachable.

## Project structure

```
index.html          markup and layout
css/style.css       styles, cell animations, responsive rules
js/algorithms.js    grid model, the six algorithms and their descriptions
js/pq.js            binary min-heap
js/mazes.js         maze and terrain generators
js/app.js           rendering, drawing input, animation, controls
tests/              unit tests for the algorithms and mazes
```

## Running locally

ES modules need to be served over HTTP, so open the page through any static server:

```bash
git clone https://github.com/naenalie/pathfinding-visualizer.git
cd pathfinding-visualizer
npx serve .          # or: python3 -m http.server
```

Then open the address it prints.

## Tests

The tests use Node's built-in test runner (Node 18 or newer, nothing to install):

```bash
npm test
```

They check on hundreds of random weighted boards, with and without diagonals, that:

- every algorithm returns a valid, connected path or correctly reports that the goal is unreachable;
- A\* always matches Dijkstra's cost while exploring no more cells;
- BFS and Bidirectional BFS find the fewest moves;
- diagonal moves never cut a wall corner;
- both maze generators connect every corridor cell.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `V` | Visualize |
| `C` | Clear path |
| `1` `2` `3` | Wall, weight, erase tool |
| `Esc` | Stop the animation |

## License

[MIT](LICENSE)
