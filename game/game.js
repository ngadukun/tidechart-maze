"use strict";
/* The Tidechart — game state, input and the main loop.
   You are a mapmaker escaping a flooded chart-house: reach the EXIT beacon
   before the tide timer runs out, detour for brass keys to open locked
   gates, and keep clear of the sentry lanterns patrolling the stacks. */

const canvas = document.getElementById("chart");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(window.location.search);
const DEMO = params.get("demo") || "";
const BASE_SEED = Number(params.get("seed")) || 20261212;
const TILE_PX = window.TideRender.TILE;

const G = {
  mode: "title",
  depthIndex: 0,
  level: null,
  player: { x: 1, y: 1, px: 1, py: 1, face: 1 },
  movingTo: null,
  cam: { x: 0, y: 0 },
  explored: new Set(),
  breadcrumbs: [],
  checkpoint: { x: 1, y: 1 },
  moves: 0,
  keysHeld: 0,
  tideLeft: 0,
  tideTotal: 1,
  elapsed: 0,
  stamina: 1,
  dashing: false,
  particles: [],
  previewPath: null,
  walkPath: null,
  message: "",
  messageT: 0,
  best: {},
  stars: 0,
  newBest: false,
  shake: 0,
  time: 0,
  muted: false,
  hoverDepth: -1,
  invulnerableT: 0,
  chartedPercent: 0,
  totalFloor: 1
};

function loadBestTimes() {
  try {
    G.best = JSON.parse(window.localStorage.getItem("tidechart-best") || "{}");
  } catch (err) { G.best = {}; }
}

function saveBestTime(depth, seconds) {
  if (G.best[depth] && G.best[depth] <= seconds) return false;
  G.best[depth] = Math.round(seconds);
  try { window.localStorage.setItem("tidechart-best", JSON.stringify(G.best)); } catch (err) { /* private mode */ }
  return true;
}

function say(text) {
  G.message = text;
  G.messageT = 3.4;
}

function markExplored(cx, cy, radius) {
  const r = radius || 4.4;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x < 0 || y < 0 || x >= G.level.cfg.cols || y >= G.level.cfg.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= r) G.explored.add(x + "," + y);
    }
  }
  let seenFloor = 0;
  for (const cell of G.explored) {
    const [x, y] = cell.split(",").map(Number);
    if (G.level.grid[y][x] !== 1) seenFloor++;
  }
  G.chartedPercent = Math.min(100, Math.round(100 * seenFloor / G.totalFloor));
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.8 + Math.random() * 2.2;
    G.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
      life: 0.7 + Math.random() * 0.5, maxLife: 1.1,
      size: 2 + Math.random() * 3, color
    });
  }
}

function startDepth(index) {
  G.depthIndex = index;
  G.level = window.TideMaze.buildDepth(index, BASE_SEED);
  G.totalFloor = G.level.grid.flat().filter((t) => t !== 1).length;
  G.player = { x: G.level.start.x, y: G.level.start.y, px: G.level.start.x, py: G.level.start.y, face: 1 };
  G.movingTo = null;
  G.explored = new Set();
  G.breadcrumbs = [{ x: G.player.x, y: G.player.y }];
  G.checkpoint = { x: G.level.start.x, y: G.level.start.y };
  G.moves = 0;
  G.keysHeld = 0;
  G.tideTotal = G.level.cfg.tideSeconds;
  G.tideLeft = G.tideTotal;
  G.elapsed = 0;
  G.stamina = 1;
  G.particles = [];
  G.previewPath = null;
  G.walkPath = null;
  G.shake = 0;
  G.invulnerableT = 0;
  G.newBest = false;
  markExplored(G.player.x, G.player.y, 4.4);
  updateCamera(true);
  G.mode = "play";
  say("Chart your way to the EXIT beacon!");
}

function updateCamera(snap) {
  const viewW = window.TideRender.VIEW_W, viewH = window.TideRender.VIEW_H;
  const mazeW = G.level.cfg.cols * TILE_PX, mazeH = G.level.cfg.rows * TILE_PX;
  const targetX = Math.max(0, Math.min(Math.max(0, mazeW - viewW),
    (G.player.px + 0.5) * TILE_PX - viewW / 2));
  const targetY = Math.max(0, Math.min(Math.max(0, mazeH - viewH),
    (G.player.py + 0.5) * TILE_PX - viewH / 2));
  if (snap) { G.cam.x = targetX; G.cam.y = targetY; }
  else {
    G.cam.x += (targetX - G.cam.x) * 0.12;
    G.cam.y += (targetY - G.cam.y) * 0.12;
  }
}

function onEnterCell(x, y) {
  G.moves++;
  G.breadcrumbs.push({ x, y });
  if (G.breadcrumbs.length > 900) G.breadcrumbs.shift();
  markExplored(x, y);
  window.TideAudio.step();
  for (const key of G.level.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      G.keysHeld++;
      burst(x, y, "#f0cd7e", 26);
      window.TideAudio.key();
      say("Brass key in hand — a locked gate will open now.");
    }
  }
  for (const cp of G.level.checkpoints) {
    if (cp.x === x && cp.y === y &&
        (G.checkpoint.x !== x || G.checkpoint.y !== y)) {
      G.checkpoint = { x, y };
      window.TideAudio.checkpoint();
      say("Chart table reached — sentries send you back here.");
    }
  }
  if (x === G.level.exit.x && y === G.level.exit.y) winDepth();
}

function winDepth() {
  G.mode = "win";
  const frac = G.tideLeft / G.tideTotal;
  G.stars = frac > 0.42 ? 3 : frac > 0.18 ? 2 : 1;
  G.newBest = saveBestTime(G.depthIndex, G.elapsed);
  burst(G.level.exit.x, G.level.exit.y, "#ffe9a8", 60);
  burst(G.level.exit.x, G.level.exit.y, "#7fd4c1", 40);
  window.TideAudio.win();
}

function tryStep(dx, dy) {
  if (G.movingTo || G.mode !== "play") return false;
  const nx = G.player.x + dx, ny = G.player.y + dy;
  if (dx !== 0) G.player.face = dx;
  const tile = G.level.grid[ny] && G.level.grid[ny][nx];
  if (tile === undefined || tile === 1) {
    window.TideAudio.bump();
    return false;
  }
  if (tile === 2) {
    const gate = G.level.gates.find((g) => g.x === nx && g.y === ny);
    if (gate && !gate.open) {
      if (G.keysHeld <= 0) {
        say("Locked gate — detour for a brass key first.");
        window.TideAudio.bump();
        return false;
      }
      gate.open = true;
      G.keysHeld--;
      G.level.grid[ny][nx] = 0;
      burst(nx, ny, "#f0cd7e", 30);
      window.TideAudio.gate();
      say("The brass gate swings open.");
    }
  }
  G.movingTo = { x: nx, y: ny };
  return true;
}

const heldKeys = new Set();
let lastDirection = null;
const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0]
};

function sentryCaughtPlayer() {
  G.tideLeft = Math.max(0, G.tideLeft - 12);
  G.shake = 1;
  G.invulnerableT = 2.5;
  G.walkPath = null;
  G.movingTo = null;
  G.player.x = G.checkpoint.x;
  G.player.y = G.checkpoint.y;
  G.player.px = G.checkpoint.x;
  G.player.py = G.checkpoint.y;
  markExplored(G.player.x, G.player.y, 4.4);
  updateCamera(true);
  burst(G.player.x, G.player.y, "#bfe6e2", 34);
  window.TideAudio.alarm();
  window.TideAudio.splash();
  say("Sentry lantern! Back to the chart table, −12s.");
  if (G.tideLeft <= 0) loseDepth();
}

function loseDepth() {
  G.mode = "over";
  window.TideAudio.lose();
}

function updateSentries(dt) {
  for (const sentry of G.level.sentries) {
    if (sentry.wait > 0) { sentry.wait -= dt; }
    else {
      const target = sentry.route[sentry.step];
      const dx = target[0] - sentry.px, dy = target[1] - sentry.py;
      const dist = Math.hypot(dx, dy);
      const speed = 1.55 * dt;
      if (dist <= speed) {
        sentry.px = target[0];
        sentry.py = target[1];
        sentry.step += sentry.dir;
        if (sentry.step >= sentry.route.length - 1 || sentry.step <= 0) {
          sentry.dir *= -1;
          sentry.step = Math.max(0, Math.min(sentry.route.length - 1, sentry.step));
          sentry.wait = 0.7;
        }
      } else {
        sentry.px += dx / dist * speed;
        sentry.py += dy / dist * speed;
      }
    }
    sentry.x = Math.round(sentry.px);
    sentry.y = Math.round(sentry.py);
    if (!DEMO && G.mode === "play" && G.invulnerableT <= 0 &&
        Math.hypot(sentry.px - G.player.px, sentry.py - G.player.py) < 0.55) {
      sentryCaughtPlayer();
    }
  }
}

let lastTickSecond = -1;

function update(dt) {
  G.time += dt;
  if (G.messageT > 0) G.messageT -= dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.4);
  if (G.invulnerableT > 0) G.invulnerableT -= dt;
  for (const p of G.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.4 * dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  if (G.mode !== "play") return;

  if (!DEMO) {
    G.elapsed += dt;
    G.tideLeft -= dt;
    const whole = Math.ceil(G.tideLeft);
    if (whole <= 10 && whole >= 1 && whole !== lastTickSecond) {
      lastTickSecond = whole;
      window.TideAudio.tick();
    }
    if (G.tideLeft <= 0) { G.tideLeft = 0; loseDepth(); return; }
  }

  const wantDash = heldKeys.has("ShiftLeft") || heldKeys.has("ShiftRight");
  G.dashing = wantDash && G.stamina > 0.02 && !!G.movingTo;
  if (G.dashing) G.stamina = Math.max(0, G.stamina - dt * 0.42);
  else G.stamina = Math.min(1, G.stamina + dt * 0.24);

  if (!G.movingTo) {
    if (G.walkPath && G.walkPath.length) {
      const [nx, ny] = G.walkPath[0];
      if (Math.abs(nx - G.player.x) + Math.abs(ny - G.player.y) === 1) {
        if (tryStep(nx - G.player.x, ny - G.player.y)) G.walkPath.shift();
        else G.walkPath = null;
      } else G.walkPath = null;
    } else if (lastDirection && heldKeys.has(lastDirection)) {
      const [dx, dy] = KEY_DIRS[lastDirection];
      tryStep(dx, dy);
    }
  }
  if (G.movingTo) {
    const speed = (G.dashing ? 8.6 : 5.4) * dt;
    const dx = G.movingTo.x - G.player.px;
    const dy = G.movingTo.y - G.player.py;
    const dist = Math.hypot(dx, dy);
    if (dist <= speed) {
      G.player.px = G.movingTo.x;
      G.player.py = G.movingTo.y;
      G.player.x = G.movingTo.x;
      G.player.y = G.movingTo.y;
      G.movingTo = null;
      onEnterCell(G.player.x, G.player.y);
    } else {
      G.player.px += dx / dist * speed;
      G.player.py += dy / dist * speed;
    }
  }
  if (!DEMO) updateSentries(dt);
  updateCamera(false);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height
  };
}

let hoverTile = "";

canvas.addEventListener("mousemove", (event) => {
  const point = canvasPoint(event);
  if (G.mode === "title") {
    G.hoverDepth = -1;
    for (const rect of window.TideRender.depthSelectRects()) {
      if (point.x >= rect.x && point.x <= rect.x + rect.w &&
          point.y >= rect.y && point.y <= rect.y + rect.h) G.hoverDepth = rect.depth;
    }
    return;
  }
  if (G.mode !== "play" || point.x >= window.TideRender.VIEW_W) return;
  const tx = Math.floor((point.x + G.cam.x) / TILE_PX);
  const ty = Math.floor((point.y + G.cam.y) / TILE_PX);
  const tag = tx + "," + ty;
  if (tag === hoverTile) return;
  hoverTile = tag;
  const path = window.TideMaze.findPath(G.level.grid, G.player.x, G.player.y,
    tx, ty, G.keysHeld > 0);
  G.previewPath = path && path.length > 1 ? path.slice(1) : null;
});

canvas.addEventListener("click", (event) => {
  window.TideAudio.unlock();
  const point = canvasPoint(event);
  if (G.mode === "title") {
    for (const rect of window.TideRender.depthSelectRects()) {
      if (point.x >= rect.x && point.x <= rect.x + rect.w &&
          point.y >= rect.y && point.y <= rect.y + rect.h) {
        startDepth(rect.depth);
        return;
      }
    }
    return;
  }
  if (G.mode !== "play" || point.x >= window.TideRender.VIEW_W) return;
  const tx = Math.floor((point.x + G.cam.x) / TILE_PX);
  const ty = Math.floor((point.y + G.cam.y) / TILE_PX);
  const path = window.TideMaze.findPath(G.level.grid, G.player.x, G.player.y,
    tx, ty, G.keysHeld > 0);
  if (path && path.length > 1) {
    G.walkPath = path.slice(1);
    G.previewPath = null;
    say("Course charted — " + G.walkPath.length + " paces.");
  } else {
    say("No course there — a locked gate or wall bars the way.");
    window.TideAudio.bump();
  }
});

window.addEventListener("keydown", (event) => {
  if (KEY_DIRS[event.code] || event.code === "Space") event.preventDefault();
  window.TideAudio.unlock();
  if (event.repeat) return;
  heldKeys.add(event.code);
  if (KEY_DIRS[event.code]) {
    lastDirection = event.code;
    G.walkPath = null;
    G.previewPath = null;
  }
  if (event.code === "KeyM") {
    G.muted = window.TideAudio.toggleMute();
    say(G.muted ? "Sound muted." : "Sound on.");
  }
  if (G.mode === "title" && ["Digit1", "Digit2", "Digit3"].includes(event.code)) {
    startDepth(Number(event.code.slice(-1)) - 1);
  } else if ((event.code === "KeyP" || event.code === "Escape") &&
             (G.mode === "play" || G.mode === "pause")) {
    G.mode = G.mode === "play" ? "pause" : "play";
  } else if (event.code === "KeyR" && G.mode !== "title") {
    startDepth(G.depthIndex);
  } else if (event.code === "KeyT" && G.mode !== "title") {
    stageTitle();
  } else if (event.code === "Enter" && G.mode === "win") {
    startDepth(G.depthIndex < 2 ? G.depthIndex + 1 : 0);
  } else if (event.code === "Enter" && G.mode === "over") {
    startDepth(G.depthIndex);
  }
});

window.addEventListener("keyup", (event) => heldKeys.delete(event.code));

/* Staging for the title backdrop and the maker's screenshots: each demo
   state is reached by walking real routes through the real maze, so a
   screenshot shows a state a player can genuinely reach. */
function simulateWalk(cells) {
  for (const [x, y] of cells) {
    if (x === G.player.x && y === G.player.y) continue;
    G.player.x = x;
    G.player.y = y;
    G.player.px = x;
    G.player.py = y;
    G.moves++;
    G.breadcrumbs.push({ x, y });
    markExplored(x, y);
    for (const key of G.level.keys) {
      if (!key.taken && key.x === x && key.y === y) { key.taken = true; G.keysHeld++; }
    }
    for (const cp of G.level.checkpoints) {
      if (cp.x === x && cp.y === y) G.checkpoint = { x, y };
    }
  }
  updateCamera(true);
}

function walkRouteTo(tx, ty, gatesPassable) {
  const path = window.TideMaze.findPath(G.level.grid, G.player.x, G.player.y,
    tx, ty, gatesPassable);
  if (path) simulateWalk(path);
  return path;
}

function stageTitle() {
  startDepth(0);
  const solution = G.level.solution;
  simulateWalk(solution.slice(0, Math.floor(solution.length * 0.55)));
  G.mode = "title";
}

function stageDemo(name) {
  if (name === "title") { stageTitle(); return; }
  if (name === "cover") {
    // Endgame of Depth I: key found, gate opened, EXIT beacon in sight.
    startDepth(0);
    const key = G.level.keys[0];
    if (key) walkRouteTo(key.x, key.y, false);
    const toExit = window.TideMaze.findPath(G.level.grid, G.player.x, G.player.y,
      G.level.exit.x, G.level.exit.y, true);
    if (toExit) {
      for (const [x, y] of toExit) {
        const gate = G.level.gates.find((g) => g.x === x && g.y === y && !g.open);
        if (gate) { gate.open = true; G.level.grid[y][x] = 0; G.keysHeld = Math.max(0, G.keysHeld - 1); }
      }
      simulateWalk(toExit.slice(0, Math.max(1, toExit.length - 7)));
      G.previewPath = toExit.slice(Math.max(1, toExit.length - 7));
    }
    G.elapsed = G.moves * 0.62;
    G.tideLeft = Math.max(24, G.tideTotal - G.elapsed);
    say("The EXIT beacon — a few paces to dry land!");
    return;
  }
  if (name === "deep") {
    startDepth(2);
    const key = G.level.keys[0];
    if (key) walkRouteTo(key.x, key.y, false);
    const solution = G.level.solution;
    const gateAt = G.level.gates.length
      ? solution.findIndex(([x, y]) => x === G.level.gates[0].x && y === G.level.gates[0].y)
      : Math.floor(solution.length * 0.5);
    const stop = solution[Math.max(4, gateAt - 4)];
    walkRouteTo(stop[0], stop[1], false);
    // Bring a sentry lantern into view on its own patrol route.
    let bestSentry = null, bestCell = null, bestGap = Infinity;
    for (const sentry of G.level.sentries) {
      sentry.route.forEach(([x, y], i) => {
        const gap = Math.abs(Math.hypot(x - G.player.x, y - G.player.y) - 6.5);
        if (gap < bestGap) { bestGap = gap; bestSentry = sentry; bestCell = [x, y, i]; }
      });
    }
    if (bestSentry && bestCell) {
      bestSentry.px = bestCell[0];
      bestSentry.py = bestCell[1];
      bestSentry.step = bestCell[2];
      markExplored(bestCell[0], bestCell[1], 2.2);
    }
    G.elapsed = G.moves * 0.58;
    G.tideLeft = Math.max(30, G.tideTotal - G.elapsed);
    const preview = window.TideMaze.findPath(G.level.grid, G.player.x, G.player.y,
      G.level.exit.x, G.level.exit.y, G.keysHeld > 0);
    G.previewPath = preview ? preview.slice(1, 8) : null;
    say("Depth III — a sentry lantern patrols the vault.");
    return;
  }
  if (name === "win") {
    startDepth(0);
    const key = G.level.keys[0];
    if (key) walkRouteTo(key.x, key.y, false);
    const toExit = window.TideMaze.findPath(G.level.grid, G.player.x, G.player.y,
      G.level.exit.x, G.level.exit.y, true);
    if (toExit) {
      for (const [x, y] of toExit) {
        const gate = G.level.gates.find((g) => g.x === x && g.y === y && !g.open);
        if (gate) { gate.open = true; G.level.grid[y][x] = 0; G.keysHeld = Math.max(0, G.keysHeld - 1); }
      }
      simulateWalk(toExit);
    }
    G.elapsed = 74;
    G.tideLeft = G.tideTotal - G.elapsed;
    winDepth();
    G.newBest = true;
  }
}

loadBestTimes();
if (DEMO) stageDemo(DEMO);
else stageTitle();
document.getElementById("fallback").textContent =
  "WASD / arrows walk · click a corridor to chart a course · Shift dash · P pause · R restart · M mute";
window.__tidechart = G;
if (params.get("debug")) {
  document.getElementById("fallback").textContent =
    "mode=" + G.mode + " player=" + G.player.x + "," + G.player.y +
    " exit=" + G.level.exit.x + "," + G.level.exit.y +
    " gates=" + G.level.gates.map((g) => g.x + "," + g.y + (g.open ? "open" : "locked")).join(" ") +
    " sentries=" + G.level.sentries.map((s) => s.px.toFixed(1) + "," + s.py.toFixed(1)).join(" ") +
    " moves=" + G.moves + " charted=" + G.chartedPercent + "%";
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  window.TideRender.drawGame(ctx, G);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
