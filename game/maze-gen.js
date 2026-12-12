"use strict";
/* The Tidechart — seeded maze generation, feature placement and A* routing.
   A depth is a tile grid: 1 = wall, 0 = corridor, 2 = locked brass gate. */

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const DEPTHS = [
  { name: "Depth I — The Reading Room", cols: 27, rows: 19, tideSeconds: 150, gates: 1, sentries: 1, braid: 0.10 },
  { name: "Depth II — The Sunken Stacks", cols: 37, rows: 25, tideSeconds: 210, gates: 2, sentries: 2, braid: 0.08 },
  { name: "Depth III — The Drowned Vault", cols: 47, rows: 31, tideSeconds: 280, gates: 2, sentries: 3, braid: 0.06 }
];

function carveMaze(cols, rows, rng, braid) {
  const grid = [];
  for (let y = 0; y < rows; y++) grid.push(new Array(cols).fill(1));
  const stack = [[1, 1]];
  grid[1][1] = 0;
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = dirs.filter(([dx, dy]) => {
      const nx = cx + dx, ny = cy + dy;
      return nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === 1;
    });
    if (!options.length) { stack.pop(); continue; }
    const [dx, dy] = options[Math.floor(rng() * options.length)];
    grid[cy + dy / 2][cx + dx / 2] = 0;
    grid[cy + dy][cx + dx] = 0;
    stack.push([cx + dx, cy + dy]);
  }
  // Braid: knock through a few walls so wrong turns loop instead of dead-ending.
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== 1 || rng() > braid) continue;
      const horiz = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
      const vert = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
      if (horiz !== vert) grid[y][x] = 0;
    }
  }
  return grid;
}

function bfsField(grid, sx, sy, passGate) {
  const rows = grid.length, cols = grid[0].length;
  const dist = grid.map((row) => row.map(() => -1));
  const prev = grid.map((row) => row.map(() => null));
  const queue = [[sx, sy]];
  dist[sy][sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || dist[ny][nx] !== -1) continue;
      const tile = grid[ny][nx];
      if (tile === 1 || (tile === 2 && !passGate(nx, ny))) continue;
      dist[ny][nx] = dist[y][x] + 1;
      prev[ny][nx] = [x, y];
      queue.push([nx, ny]);
    }
  }
  return { dist, prev };
}

function pathFromPrev(prev, tx, ty) {
  const path = [];
  let cur = [tx, ty];
  while (cur) { path.push(cur); cur = prev[cur[1]][cur[0]]; }
  return path.reverse();
}

function floorNeighbours(grid, x, y) {
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (grid[y + dy] && grid[y + dy][x + dx] !== 1) n++;
  }
  return n;
}

function placeFeatures(grid, cfg, rng) {
  const start = { x: 1, y: 1 };
  const open = bfsField(grid, start.x, start.y, () => true);
  let exit = { x: 1, y: 1 }, best = -1;
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (open.dist[y][x] > best) { best = open.dist[y][x]; exit = { x, y }; }
    }
  }
  const solution = pathFromPrev(open.prev, exit.x, exit.y);
  const onSolution = new Set(solution.map(([x, y]) => x + "," + y));

  // Gates sit on the solution route; each key hides in a branch reachable
  // before its gate, so the run always forces a detour off the true route.
  const gates = [], keys = [];
  for (let g = 0; g < cfg.gates; g++) {
    const at = Math.floor(solution.length * (g + 1) / (cfg.gates + 1));
    let placed = null;
    for (let probe = at; probe < solution.length - 2 && !placed; probe++) {
      const [gx, gy] = solution[probe];
      if (floorNeighbours(grid, gx, gy) === 2) placed = { x: gx, y: gy };
    }
    if (!placed) continue;
    grid[placed.y][placed.x] = 2;
    gates.push({ x: placed.x, y: placed.y, open: false });

    const earlier = gates.slice(0, -1);
    const reach = bfsField(grid, start.x, start.y,
      (x, y) => earlier.some((e) => e.x === x && e.y === y));
    let keySpot = null, keyScore = -1;
    for (let y = 1; y < grid.length - 1; y++) {
      for (let x = 1; x < grid[0].length - 1; x++) {
        if (grid[y][x] !== 0 || reach.dist[y][x] < 6) continue;
        if (onSolution.has(x + "," + y)) continue;
        if (keys.some((k) => k.x === x && k.y === y)) continue;
        const deadEnd = floorNeighbours(grid, x, y) === 1 ? 40 : 0;
        const score = reach.dist[y][x] + deadEnd + rng() * 12;
        if (score > keyScore) { keyScore = score; keySpot = { x, y }; }
      }
    }
    if (keySpot) keys.push({ x: keySpot.x, y: keySpot.y, taken: false });
    else { grid[placed.y][placed.x] = 0; gates.pop(); }
  }

  // Chart-table checkpoints along the route: sentries send you back here.
  const checkpoints = [{ x: start.x, y: start.y }];
  for (const frac of [0.3, 0.62]) {
    const centre = Math.floor(solution.length * frac);
    for (let probe = 0; probe < solution.length; probe++) {
      const idx = centre + (probe % 2 ? -Math.ceil(probe / 2) : probe / 2);
      if (idx < 2 || idx >= solution.length - 1) continue;
      const [cx, cy] = solution[idx];
      if (grid[cy][cx] !== 0) continue;
      if (checkpoints.some((c) => Math.abs(c.x - cx) + Math.abs(c.y - cy) < 6)) break;
      checkpoints.push({ x: cx, y: cy });
      break;
    }
  }

  // Sentry lanterns patrol a corridor route between two far-apart cells.
  const sentries = [];
  for (let i = 0; i < cfg.sentries; i++) {
    // Spread the patrols along the route: first sentry mid-maze, later
    // ones deeper, so every stretch of the run has a lantern to dodge.
    const targetDist = solution.length * (0.38 + i * 0.24);
    let anchor = null, anchorGap = Infinity;
    for (let tries = 0; tries < 140; tries++) {
      const x = 1 + Math.floor(rng() * (grid[0].length - 2));
      const y = 1 + Math.floor(rng() * (grid.length - 2));
      if (grid[y][x] !== 0 || open.dist[y][x] < 10) continue;
      if (sentries.some((s) => Math.abs(s.x - x) + Math.abs(s.y - y) < 8)) continue;
      const gap = Math.abs(open.dist[y][x] - targetDist);
      if (gap < anchorGap) { anchorGap = gap; anchor = { x, y }; }
    }
    if (!anchor) continue;
    const field = bfsField(grid, anchor.x, anchor.y, () => true);
    let far = anchor, farDist = -1;
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[0].length; x++) {
        const d = field.dist[y][x];
        if (d > farDist && d <= 26 && grid[y][x] === 0) { farDist = d; far = { x, y }; }
      }
    }
    const route = pathFromPrev(field.prev, far.x, far.y)
      .filter(([x, y]) => grid[y][x] === 0);
    if (route.length > 5) {
      sentries.push({ route, step: Math.floor(rng() * route.length), dir: 1, x: anchor.x, y: anchor.y, px: anchor.x, py: anchor.y, wait: 0 });
    }
  }
  return { start, exit, solution, gates, keys, checkpoints, sentries };
}

function buildDepth(index, seed) {
  const cfg = DEPTHS[index];
  const rng = makeRng(seed + index * 7919);
  const grid = carveMaze(cfg.cols, cfg.rows, rng, cfg.braid);
  const feats = placeFeatures(grid, cfg, rng);
  return Object.assign({ cfg, grid, seed }, feats);
}

/* A* over the tile grid. Locked gates block unless the caller says the
   mapmaker holds a key, so the preview line never promises a locked route. */
function findPath(grid, sx, sy, tx, ty, gatesPassable) {
  const rows = grid.length, cols = grid[0].length;
  if (tx < 0 || ty < 0 || tx >= cols || ty >= rows || grid[ty][tx] === 1) return null;
  const key = (x, y) => y * cols + x;
  const gScore = new Map([[key(sx, sy), 0]]);
  const came = new Map();
  const openHeap = [[Math.abs(tx - sx) + Math.abs(ty - sy), sx, sy]];
  const closed = new Set();
  while (openHeap.length) {
    let bi = 0;
    for (let i = 1; i < openHeap.length; i++) if (openHeap[i][0] < openHeap[bi][0]) bi = i;
    const [, x, y] = openHeap.splice(bi, 1)[0];
    if (closed.has(key(x, y))) continue;
    closed.add(key(x, y));
    if (x === tx && y === ty) {
      const path = [[x, y]];
      let cur = key(x, y);
      while (came.has(cur)) { cur = came.get(cur); path.push([cur % cols, Math.floor(cur / cols)]); }
      return path.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const tile = grid[ny][nx];
      if (tile === 1 || (tile === 2 && !gatesPassable)) continue;
      const g = gScore.get(key(x, y)) + 1;
      if (g < (gScore.get(key(nx, ny)) ?? Infinity)) {
        gScore.set(key(nx, ny), g);
        came.set(key(nx, ny), key(x, y));
        openHeap.push([g + Math.abs(tx - nx) + Math.abs(ty - ny), nx, ny]);
      }
    }
  }
  return null;
}

window.TideMaze = { DEPTHS, makeRng, buildDepth, findPath, bfsField };
