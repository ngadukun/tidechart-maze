"use strict";
/* The Tidechart — all canvas drawing: the inked nautical-chart maze, lantern
   fog, the live minimap that fills as you explore, HUD, title and end screens. */

const VIEW_W = 864;
const VIEW_H = 800;
const TILE = 36;
const PANEL_X = VIEW_W;
const INK = "#0a2e3a";
const PARCHMENT = "#ead9ac";
const BRASS = "#c9a45c";
const BRASS_BRIGHT = "#f0cd7e";
const TEAL = "#14606e";
const FOAM = "#bfe6e2";

function tileHash(x, y) {
  let h = (x * 73856093) ^ (y * 19349663) ^ 0x5f3759df;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWallTile(ctx, sx, sy, gx, gy, level) {
  const grad = ctx.createLinearGradient(sx, sy, sx, sy + TILE);
  grad.addColorStop(0, "#175263");
  grad.addColorStop(0.55, "#0e3d4c");
  grad.addColorStop(1, "#082a36");
  ctx.fillStyle = grad;
  ctx.fillRect(sx, sy, TILE, TILE);
  // Chart hatching, fixed per tile so the ink never swims.
  ctx.strokeStyle = "rgba(140,190,195,0.16)";
  ctx.lineWidth = 1;
  const h = tileHash(gx, gy);
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const off = 6 + i * 11 + h * 4;
    ctx.moveTo(sx + off, sy + TILE - 4);
    ctx.lineTo(sx + off + 7, sy + 5);
  }
  ctx.stroke();
  // Brass edge highlight wherever the wall meets a corridor.
  ctx.fillStyle = BRASS;
  const open = (x, y) => level.grid[y] && level.grid[y][x] !== 1;
  if (open(gx, gy + 1)) ctx.fillRect(sx, sy + TILE - 3, TILE, 3);
  if (open(gx, gy - 1)) ctx.fillRect(sx, sy, TILE, 2);
  if (open(gx + 1, gy)) ctx.fillRect(sx + TILE - 3, sy, 3, TILE);
  if (open(gx - 1, gy)) ctx.fillRect(sx, sy, 2, TILE);
  if (h > 0.82) { // a rivet of brass in some walls
    ctx.fillStyle = BRASS_BRIGHT;
    ctx.beginPath();
    ctx.arc(sx + TILE / 2, sy + TILE / 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloorTile(ctx, sx, sy, gx, gy) {
  const h = tileHash(gx * 3 + 1, gy * 5 + 2);
  ctx.fillStyle = h > 0.5 ? PARCHMENT : "#e2cf9e";
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.strokeStyle = "rgba(122,96,52,0.20)";
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
  if (h > 0.78) { // faint soundings, like depth numbers on a real chart
    ctx.fillStyle = "rgba(20,96,110,0.45)";
    ctx.font = "italic 10px Georgia, serif";
    ctx.fillText(String(2 + Math.floor(h * 40)), sx + 4, sy + 13);
  }
  if (h < 0.07) { // a tiny inked wave
    ctx.strokeStyle = "rgba(20,96,110,0.5)";
    ctx.beginPath();
    ctx.arc(sx + 11, sy + 24, 5, Math.PI, 0);
    ctx.arc(sx + 21, sy + 24, 5, Math.PI, 0);
    ctx.stroke();
  }
}

function drawGate(ctx, sx, sy, gate, time) {
  ctx.fillStyle = "#6e4f22";
  ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
  ctx.fillStyle = gate.open ? "#3d5a4a" : "#8a6428";
  for (let i = 0; i < 4; i++) ctx.fillRect(sx + 5 + i * 8, sy + 3, 4, TILE - 6);
  ctx.fillStyle = BRASS_BRIGHT;
  ctx.fillRect(sx + 2, sy + 7, TILE - 4, 3);
  ctx.fillRect(sx + 2, sy + TILE - 10, TILE - 4, 3);
  if (!gate.open) {
    const pulse = 1 + Math.sin(time * 3) * 0.08;
    ctx.save();
    ctx.translate(sx + TILE / 2, sy + TILE / 2);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "#f5d98b";
    roundRect(ctx, -6, -3, 12, 11, 2);
    ctx.fill();
    ctx.strokeStyle = "#f5d98b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -3, 5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = "#5a3d12";
    ctx.beginPath();
    ctx.arc(0, 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawKey(ctx, sx, sy, time) {
  const bob = Math.sin(time * 2.6 + sx) * 2.5;
  ctx.save();
  ctx.translate(sx + TILE / 2, sy + TILE / 2 + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = "#b8862e";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(-6, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = BRASS_BRIGHT;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(13, 0);
  ctx.moveTo(9, 0); ctx.lineTo(9, 6);
  ctx.moveTo(13, 0); ctx.lineTo(13, 7);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "rgba(240,205,126,0.35)";
  ctx.beginPath();
  ctx.arc(sx + TILE / 2, sy + TILE / 2 + bob, 13 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawExitBeacon(ctx, sx, sy, time) {
  const cx = sx + TILE / 2, cy = sy + TILE / 2;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 46);
  glow.addColorStop(0, "rgba(255,224,130,0.85)");
  glow.addColorStop(1, "rgba(255,224,130,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 46, cy - 46, 92, 92);
  ctx.strokeStyle = BRASS_BRIGHT;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 13 + Math.sin(time * 2.4) * 2, 0, Math.PI * 2);
  ctx.stroke();
  // Beacon flag on a brass pole.
  ctx.strokeStyle = "#7a5a24";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 12);
  ctx.lineTo(cx, cy - 16);
  ctx.stroke();
  ctx.fillStyle = "#d94f3d";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16);
  ctx.quadraticCurveTo(cx + 12, cy - 13 + Math.sin(time * 5) * 2, cx + 17, cy - 9);
  ctx.quadraticCurveTo(cx + 9, cy - 7, cx, cy - 5);
  ctx.closePath();
  ctx.fill();
  // EXIT label pill so the way out reads at a glance, even shrunk.
  ctx.font = "bold 12px Georgia, serif";
  const w = ctx.measureText("EXIT").width + 14;
  ctx.fillStyle = "#123f2c";
  roundRect(ctx, cx - w / 2, cy + 15, w, 17, 8);
  ctx.fill();
  ctx.strokeStyle = BRASS_BRIGHT;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#ffe9a8";
  ctx.textAlign = "center";
  ctx.fillText("EXIT", cx, cy + 28);
  ctx.textAlign = "left";
}

function drawChartTable(ctx, sx, sy, active, time) {
  ctx.fillStyle = "#7a5a34";
  ctx.fillRect(sx + 5, sy + 12, TILE - 10, 13);
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(sx + 8, sy + 8, TILE - 16, 11);
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sx + 11, sy + 16);
  ctx.lineTo(sx + 17, sy + 11);
  ctx.lineTo(sx + 23, sy + 15);
  ctx.stroke();
  const flame = 2.4 + Math.sin(time * 7 + sx) * 0.7;
  ctx.fillStyle = active ? "#ffd76e" : "#9a8a68";
  ctx.beginPath();
  ctx.arc(sx + TILE - 9, sy + 8, flame, 0, Math.PI * 2);
  ctx.fill();
  if (active) {
    ctx.fillStyle = "rgba(255,215,110,0.25)";
    ctx.beginPath();
    ctx.arc(sx + TILE - 9, sy + 8, 11, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSentry(ctx, px, py, time) {
  const cx = px + TILE / 2, cy = py + TILE / 2 + Math.sin(time * 3 + px) * 2;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 52);
  glow.addColorStop(0, "rgba(255,120,60,0.55)");
  glow.addColorStop(1, "rgba(255,120,60,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 52, cy - 52, 104, 104);
  // Hooded lantern keeper: dark cloak, burning lantern face.
  ctx.fillStyle = "#2b1a2e";
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 14);
  ctx.quadraticCurveTo(cx - 13, cy - 12, cx, cy - 15);
  ctx.quadraticCurveTo(cx + 13, cy - 12, cx + 11, cy + 14);
  ctx.quadraticCurveTo(cx, cy + 9, cx - 11, cy + 14);
  ctx.fill();
  ctx.fillStyle = "#ffb35c";
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7a2d12";
  ctx.beginPath();
  ctx.arc(cx - 2.6, cy - 5, 1.7, 0, Math.PI * 2);
  ctx.arc(cx + 2.6, cy - 5, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#7a2d12";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy + 1, 3, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

function drawMapmaker(ctx, px, py, face, time, dashing) {
  const cx = px + TILE / 2, cy = py + TILE / 2 + Math.sin(time * 6) * 1.2;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 120);
  glow.addColorStop(0, "rgba(255,214,120,0.5)");
  glow.addColorStop(1, "rgba(255,214,120,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 120, cy - 120, 240, 240);
  // Teal cloak with a brass clasp.
  ctx.fillStyle = "#0f5a68";
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 15);
  ctx.quadraticCurveTo(cx - 13, cy - 10, cx, cy - 14);
  ctx.quadraticCurveTo(cx + 13, cy - 10, cx + 11, cy + 15);
  ctx.quadraticCurveTo(cx, cy + 10, cx - 11, cy + 15);
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Face and chartmaker's cap.
  ctx.fillStyle = "#f2c894";
  ctx.beginPath();
  ctx.arc(cx, cy - 5, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8a6428";
  ctx.beginPath();
  ctx.arc(cx, cy - 8, 7.4, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(cx - 9, cy - 9, 18, 3);
  ctx.fillStyle = "#263238";
  const look = face * 2.2;
  ctx.beginPath();
  ctx.arc(cx - 2.6 + look, cy - 4, 1.4, 0, Math.PI * 2);
  ctx.arc(cx + 2.6 + look, cy - 4, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held toward the facing side.
  const lx = cx + face * 15, ly = cy + 4 + Math.sin(time * 5) * 1.6;
  ctx.strokeStyle = "#7a5a24";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + face * 8, cy + 2);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  ctx.fillStyle = "#5a3d12";
  roundRect(ctx, lx - 5, ly - 7, 10, 13, 2);
  ctx.fill();
  ctx.fillStyle = dashing ? "#fff3b0" : "#ffd76e";
  ctx.beginPath();
  ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawMazeView(ctx, G) {
  const level = G.level;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, VIEW_H);
  ctx.clip();
  ctx.fillStyle = "#051a22";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const shakeX = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 14 : 0;
  const shakeY = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 14 : 0;
  const camX = G.cam.x + shakeX, camY = G.cam.y + shakeY;
  const x0 = Math.max(0, Math.floor(camX / TILE));
  const y0 = Math.max(0, Math.floor(camY / TILE));
  const x1 = Math.min(level.cfg.cols - 1, Math.ceil((camX + VIEW_W) / TILE));
  const y1 = Math.min(level.cfg.rows - 1, Math.ceil((camY + VIEW_H) / TILE));
  const litRadius = 5.2;

  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const sx = gx * TILE - camX, sy = gy * TILE - camY;
      const seen = G.explored.has(gx + "," + gy);
      const dist = Math.hypot(gx - G.player.px, gy - G.player.py);
      if (!seen) {
        // Uncharted ink: near-black with a whisper of chart grid.
        ctx.fillStyle = "#04141b";
        ctx.fillRect(sx, sy, TILE, TILE);
        if ((gx + gy) % 4 === 0) {
          ctx.fillStyle = "rgba(120,180,185,0.10)";
          ctx.beginPath();
          ctx.arc(sx + TILE / 2, sy + TILE / 2, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }
      const tile = level.grid[gy][gx];
      if (tile === 1) drawWallTile(ctx, sx, sy, gx, gy, level);
      else drawFloorTile(ctx, sx, sy, gx, gy);
      if (tile === 2) {
        const gate = level.gates.find((g) => g.x === gx && g.y === gy);
        if (gate) drawGate(ctx, sx, sy, gate, G.time);
      }
      // Explored but outside the lantern: inked, dimmed, remembered.
      if (dist > litRadius) {
        ctx.fillStyle = "rgba(4,26,34,0.40)";
        ctx.fillRect(sx, sy, TILE, TILE);
      } else if (dist > litRadius - 1.6) {
        ctx.fillStyle = "rgba(4,26,34," + (0.40 * (dist - (litRadius - 1.6)) / 1.6).toFixed(3) + ")";
        ctx.fillRect(sx, sy, TILE, TILE);
      }
    }
  }

  // Breadcrumb ink dots along the trail already walked.
  ctx.fillStyle = "rgba(16,80,92,0.75)";
  for (const dot of G.breadcrumbs) {
    const sx = dot.x * TILE - camX + TILE / 2, sy = dot.y * TILE - camY + TILE / 2;
    if (sx < -10 || sy < -10 || sx > VIEW_W + 10 || sy > VIEW_H + 10) continue;
    ctx.beginPath();
    ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Click-to-walk route preview: a dashed brass course line.
  const route = G.walkPath && G.walkPath.length ? G.walkPath : G.previewPath;
  if (route && route.length > 1 && G.mode === "play") {
    ctx.strokeStyle = "rgba(240,205,126,0.95)";
    ctx.lineWidth = 4.5;
    ctx.shadowColor = "rgba(90,58,10,0.9)";
    ctx.shadowBlur = 3;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -G.time * 26;
    ctx.beginPath();
    ctx.moveTo(G.player.px * TILE - camX + TILE / 2, G.player.py * TILE - camY + TILE / 2);
    for (const [rx, ry] of route) ctx.lineTo(rx * TILE - camX + TILE / 2, ry * TILE - camY + TILE / 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    const [tx, ty] = route[route.length - 1];
    ctx.strokeStyle = BRASS_BRIGHT;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(tx * TILE - camX + TILE / 2, ty * TILE - camY + TILE / 2, 9 + Math.sin(G.time * 4) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  const seenAt = (x, y) => G.explored.has(x + "," + y);
  for (const cp of level.checkpoints) {
    if (seenAt(cp.x, cp.y)) {
      drawChartTable(ctx, cp.x * TILE - camX, cp.y * TILE - camY,
        G.checkpoint.x === cp.x && G.checkpoint.y === cp.y, G.time);
    }
  }
  for (const key of level.keys) {
    if (!key.taken && seenAt(key.x, key.y)) drawKey(ctx, key.x * TILE - camX, key.y * TILE - camY, G.time);
  }
  if (seenAt(level.exit.x, level.exit.y) ||
      Math.hypot(level.exit.x - G.player.px, level.exit.y - G.player.py) < 6.5) {
    drawExitBeacon(ctx, level.exit.x * TILE - camX, level.exit.y * TILE - camY, G.time);
  } else {
    drawExitArrow(ctx, G, camX, camY);
  }
  for (const sentry of level.sentries) {
    if (seenAt(Math.round(sentry.px), Math.round(sentry.py))) {
      drawSentry(ctx, sentry.px * TILE - camX, sentry.py * TILE - camY, G.time);
    }
  }
  drawMapmaker(ctx, G.player.px * TILE - camX, G.player.py * TILE - camY,
    G.player.face, G.time, G.dashing);

  // Particles: brass sparks on keys, spray at the beacon.
  for (const p of G.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.beginPath();
    ctx.arc(p.x * TILE - camX, p.y * TILE - camY, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawRisingTide(ctx, G);
  // Vignette.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.85);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(2,12,16,0.55)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
}

function drawExitArrow(ctx, G, camX, camY) {
  // The beacon is known even through the ink: a small compass arrow at the
  // lantern's edge points the way out, so the goal is never a blind guess.
  const px = G.player.px * TILE - camX + TILE / 2;
  const py = G.player.py * TILE - camY + TILE / 2;
  const ex = G.level.exit.x * TILE - camX + TILE / 2;
  const ey = G.level.exit.y * TILE - camY + TILE / 2;
  const angle = Math.atan2(ey - py, ex - px);
  const ax = px + Math.cos(angle) * 86, ay = py + Math.sin(angle) * 86;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = "rgba(240,205,126,0.9)";
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-7, -7);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = "bold 11px Georgia, serif";
  ctx.fillStyle = "#ffe9a8";
  ctx.textAlign = "center";
  ctx.fillText("EXIT", ax, ay - 14);
  ctx.textAlign = "left";
}

function drawRisingTide(ctx, G) {
  // Water creeps up the screen edges as the tide timer falls.
  const frac = Math.max(0, Math.min(1, G.tideLeft / G.tideTotal));
  const rise = (1 - frac) * 150;
  if (rise < 4) return;
  ctx.fillStyle = "rgba(18,110,128,0.42)";
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  for (let x = 0; x <= VIEW_W; x += 24) {
    const y = VIEW_H - rise + Math.sin(x * 0.028 + G.time * 2.2) * 7;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(191,230,226,0.8)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= VIEW_W; x += 24) {
    const y = VIEW_H - rise + Math.sin(x * 0.028 + G.time * 2.2) * 7;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

function drawMinimap(ctx, G, mx, my, mw, mh) {
  const level = G.level;
  ctx.fillStyle = "#051e28";
  roundRect(ctx, mx - 6, my - 6, mw + 12, mh + 12, 8);
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2;
  ctx.stroke();
  const cw = mw / level.cfg.cols, ch = mh / level.cfg.rows;
  for (let y = 0; y < level.cfg.rows; y++) {
    for (let x = 0; x < level.cfg.cols; x++) {
      if (!G.explored.has(x + "," + y)) continue;
      ctx.fillStyle = level.grid[y][x] === 1 ? "#14505f" : PARCHMENT;
      if (level.grid[y][x] === 2) ctx.fillStyle = "#c9862e";
      ctx.fillRect(mx + x * cw, my + y * ch, Math.ceil(cw), Math.ceil(ch));
    }
  }
  for (const key of level.keys) {
    if (!key.taken && G.explored.has(key.x + "," + key.y)) {
      ctx.fillStyle = "#e8a51c";
      ctx.beginPath();
      ctx.arc(mx + (key.x + 0.5) * cw, my + (key.y + 0.5) * ch, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const sentry of level.sentries) {
    if (G.explored.has(Math.round(sentry.px) + "," + Math.round(sentry.py))) {
      ctx.fillStyle = "#ff7a45";
      ctx.beginPath();
      ctx.arc(mx + (sentry.px + 0.5) * cw, my + (sentry.py + 0.5) * ch, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Exit star, always charted: the beacon burns through the ink.
  const ex = mx + (level.exit.x + 0.5) * cw, ey = my + (level.exit.y + 0.5) * ch;
  ctx.fillStyle = "#2e9e5b";
  ctx.beginPath();
  ctx.arc(ex, ey, 8 + Math.sin(G.time * 3) * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 11px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("★", ex, ey + 4);
  ctx.textAlign = "left";
  // Player dot with a white ring.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(mx + (G.player.px + 0.5) * cw, my + (G.player.py + 0.5) * ch, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0f5a68";
  ctx.beginPath();
  ctx.arc(mx + (G.player.px + 0.5) * cw, my + (G.player.py + 0.5) * ch, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawPanel(ctx, G) {
  const x = PANEL_X;
  const grad = ctx.createLinearGradient(x, 0, x + 416, 0);
  grad.addColorStop(0, "#0b3542");
  grad.addColorStop(1, "#06222b");
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, 416, VIEW_H);
  ctx.fillStyle = BRASS;
  ctx.fillRect(x, 0, 3, VIEW_H);
  const px = x + 26;
  ctx.fillStyle = BRASS_BRIGHT;
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText("THE TIDECHART", px, 46);
  ctx.fillStyle = FOAM;
  ctx.font = "italic 16px Georgia, serif";
  ctx.fillText(G.level.cfg.name, px, 72);

  // Tide timer, big and counted.
  const danger = G.tideLeft <= 30 && G.mode === "play";
  ctx.fillStyle = danger && Math.floor(G.time * 2) % 2 ? "#ff8a70" : "#9fc4c9";
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText("🌊 TIDE — escape before it floods", px, 108);
  ctx.fillStyle = danger ? "#ff8a70" : "#ffffff";
  ctx.font = "bold 52px Georgia, serif";
  ctx.fillText(formatTime(G.tideLeft), px, 158);
  // Tide bar.
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  roundRect(ctx, px, 168, 364, 12, 6);
  ctx.fill();
  ctx.fillStyle = danger ? "#e0553a" : TEAL === "#14606e" ? "#2a9db3" : TEAL;
  const frac = Math.max(0, G.tideLeft / G.tideTotal);
  if (frac > 0) { roundRect(ctx, px, 168, 364 * frac, 12, 6); ctx.fill(); }

  ctx.font = "bold 21px Georgia, serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("MOVES  " + G.moves, px, 214);
  const totalKeys = G.level.keys.length;
  ctx.fillText("KEYS  " + "🔑".repeat(G.keysHeld) + "·".repeat(Math.max(0, totalKeys - G.keysHeld)) +
    "  " + G.keysHeld + "/" + totalKeys, px + 170, 214);
  ctx.fillText("CHARTED  " + G.chartedPercent + "%", px, 246);
  const best = G.best[G.depthIndex];
  ctx.fillStyle = "#9fc4c9";
  ctx.font = "16px Georgia, serif";
  ctx.fillText(best ? "Best escape: " + formatTime(best) : "Best escape: — not yet charted", px + 185, 246);

  // Dash stamina.
  ctx.fillStyle = "#9fc4c9";
  ctx.font = "bold 13px Georgia, serif";
  ctx.fillText("DASH (Shift)", px, 272);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  roundRect(ctx, px + 110, 262, 180, 10, 5);
  ctx.fill();
  ctx.fillStyle = BRASS_BRIGHT;
  if (G.stamina > 0.02) { roundRect(ctx, px + 110, 262, 180 * G.stamina, 10, 5); ctx.fill(); }

  ctx.fillStyle = BRASS_BRIGHT;
  ctx.font = "bold 16px Georgia, serif";
  ctx.fillText("CHART — fills in as you explore", px, 306);
  drawMinimap(ctx, G, px, 318, 364, 238);

  ctx.font = "15px Georgia, serif";
  ctx.fillStyle = "#dcebe7";
  const legend = [
    "★ green beacon = EXIT      🔑 brass key opens a gate",
    "orange lantern = sentry — it costs you 12s",
    "chart table = checkpoint   ink dots = your trail"
  ];
  legend.forEach((line, i) => ctx.fillText(line, px, 592 + i * 24));
  ctx.fillStyle = "#9fc4c9";
  const controls = [
    "WASD / arrows — walk        click — chart a course",
    "Shift — dash      P — pause      R — restart",
    "M — " + (G.muted ? "unmute" : "mute") + "        reach the EXIT before the tide"
  ];
  controls.forEach((line, i) => ctx.fillText(line, px, 678 + i * 24));
  if (G.message && G.messageT > 0) {
    ctx.fillStyle = "rgba(6,34,43,0.92)";
    roundRect(ctx, px - 6, 742, 376, 42, 8);
    ctx.fill();
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 16px Georgia, serif";
    ctx.fillText(G.message, px + 4, 769);
  }
}

function depthSelectRects() {
  return [0, 1, 2].map((i) => ({ x: 190 + i * 310, y: 548, w: 280, h: 118, depth: i }));
}

function drawCompassRose(ctx, cx, cy, r, time) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(time * 0.12) * 0.06);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i % 2 ? "rgba(201,164,92,0.55)" : "rgba(240,205,126,0.9)";
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.14, 0);
    ctx.lineTo(0, r * 0.22);
    ctx.lineTo(-r * 0.14, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(201,164,92,0.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = BRASS_BRIGHT;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTitle(ctx, G) {
  ctx.fillStyle = "#06222b";
  ctx.fillRect(0, 0, 1280, 800);
  drawMazeView(ctx, G);
  ctx.fillStyle = "rgba(3,20,27,0.84)";
  ctx.fillRect(0, 0, 1280, 800);
  drawCompassRose(ctx, 640, 196, 92, G.time);
  ctx.textAlign = "center";
  ctx.fillStyle = BRASS_BRIGHT;
  ctx.font = "bold 84px Georgia, serif";
  ctx.fillText("THE TIDECHART", 640, 150);
  ctx.fillStyle = FOAM;
  ctx.font = "italic 24px Georgia, serif";
  ctx.fillText("You are the mapmaker. The chart-house is flooding. Ink your way out.", 640, 196 + 118);
  ctx.fillStyle = "#dcebe7";
  ctx.font = "20px Georgia, serif";
  const how = [
    "Reach the green EXIT beacon before the tide timer runs out.",
    "Brass keys open locked gates on the route — detour to find them.",
    "Sentry lanterns send you back to the last chart table, minus 12 seconds.",
    "Your chart fills in as you explore. Click any corridor to chart a course there."
  ];
  how.forEach((line, i) => ctx.fillText(line, 640, 372 + i * 32));
  ctx.fillStyle = "#9fc4c9";
  ctx.font = "17px Georgia, serif";
  ctx.fillText("WASD / arrows walk · mouse click pathfinds · Shift dash · P pause · R restart · M mute", 640, 512);
  for (const rect of depthSelectRects()) {
    const cfg = window.TideMaze.DEPTHS[rect.depth];
    const hover = G.hoverDepth === rect.depth;
    ctx.fillStyle = hover ? "rgba(20,96,110,0.95)" : "rgba(10,46,58,0.95)";
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    ctx.strokeStyle = hover ? BRASS_BRIGHT : BRASS;
    ctx.lineWidth = hover ? 3.5 : 2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 21px Georgia, serif";
    ctx.fillText(cfg.name.split(" — ")[0], rect.x + rect.w / 2, rect.y + 36);
    ctx.fillStyle = FOAM;
    ctx.font = "italic 16px Georgia, serif";
    ctx.fillText(cfg.name.split(" — ")[1], rect.x + rect.w / 2, rect.y + 60);
    ctx.fillStyle = "#dcebe7";
    ctx.font = "15px Georgia, serif";
    ctx.fillText(cfg.cols + "×" + cfg.rows + " maze · " + cfg.gates + (cfg.gates > 1 ? " gates" : " gate") +
      " · " + cfg.sentries + (cfg.sentries > 1 ? " sentries" : " sentry"), rect.x + rect.w / 2, rect.y + 84);
    const best = G.best[rect.depth];
    ctx.fillStyle = BRASS_BRIGHT;
    ctx.fillText(best ? "best " + formatTime(best) : "press " + (rect.depth + 1) + " or click", rect.x + rect.w / 2, rect.y + 106);
  }
  ctx.textAlign = "left";
}

function drawStars(ctx, cx, cy, stars, time) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 84;
    const earned = i < stars;
    const pop = earned ? 1 + Math.sin(time * 3 + i) * 0.06 : 1;
    ctx.save();
    ctx.translate(x, cy);
    ctx.scale(pop, pop);
    ctx.fillStyle = earned ? "#f5c542" : "rgba(255,255,255,0.18)";
    ctx.strokeStyle = earned ? "#ffe9a8" : "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const r = p % 2 ? 15 : 34;
      const a = -Math.PI / 2 + p * Math.PI / 5;
      if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawEndScreen(ctx, G, won) {
  ctx.fillStyle = "#06222b";
  ctx.fillRect(0, 0, 1280, 800);
  drawMazeView(ctx, G);
  ctx.fillStyle = "rgba(3,20,27,0.78)";
  ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = "rgba(8,42,54,0.96)";
  roundRect(ctx, 330, 150, 620, 470, 18);
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = "center";
  if (won) {
    ctx.fillStyle = BRASS_BRIGHT;
    ctx.font = "bold 54px Georgia, serif";
    ctx.fillText("CHARTED & CLEAR!", 640, 232);
    ctx.fillStyle = FOAM;
    ctx.font = "italic 21px Georgia, serif";
    ctx.fillText("You escaped " + G.level.cfg.name + " ahead of the tide.", 640, 270);
    drawStars(ctx, 640, 340, G.stars, G.time);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("Time " + formatTime(G.elapsed) + "   ·   Moves " + G.moves +
      "   ·   Charted " + G.chartedPercent + "%", 640, 432);
    ctx.fillStyle = "#dcebe7";
    ctx.font = "20px Georgia, serif";
    ctx.fillText("Tide to spare: " + formatTime(G.tideLeft) +
      (G.newBest ? "   ·   ★ new best time!" : ""), 640, 472);
    ctx.fillStyle = BRASS_BRIGHT;
    ctx.font = "bold 22px Georgia, serif";
    ctx.fillText(G.depthIndex < 2
      ? "Press ENTER for " + window.TideMaze.DEPTHS[G.depthIndex + 1].name
      : "Every depth charted. Press ENTER to chart them again.", 640, 540);
    ctx.fillStyle = "#9fc4c9";
    ctx.font = "17px Georgia, serif";
    ctx.fillText("R — replay this depth      T — title screen", 640, 578);
  } else {
    ctx.fillStyle = "#ff8a70";
    ctx.font = "bold 56px Georgia, serif";
    ctx.fillText("THE TIDE TOOK THE CHART", 640, 248);
    ctx.fillStyle = FOAM;
    ctx.font = "italic 21px Georgia, serif";
    ctx.fillText("The water reached the reading room first this time.", 640, 292);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText("Moves " + G.moves + "   ·   Charted " + G.chartedPercent +
      "%   ·   Keys " + G.keysHeld + "/" + G.level.keys.length, 640, 368);
    ctx.fillStyle = "#dcebe7";
    ctx.font = "20px Georgia, serif";
    ctx.fillText("Tip: click a corridor to chart a course, and dash with Shift.", 640, 424);
    ctx.fillStyle = BRASS_BRIGHT;
    ctx.font = "bold 24px Georgia, serif";
    ctx.fillText("Press R or ENTER to try this depth again", 640, 512);
    ctx.fillStyle = "#9fc4c9";
    ctx.font = "17px Georgia, serif";
    ctx.fillText("T — title screen", 640, 552);
  }
  ctx.textAlign = "left";
}

function drawPause(ctx, G) {
  drawMazeView(ctx, G);
  drawPanel(ctx, G);
  ctx.fillStyle = "rgba(3,20,27,0.66)";
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = "center";
  ctx.fillStyle = BRASS_BRIGHT;
  ctx.font = "bold 64px Georgia, serif";
  ctx.fillText("PAUSED", 640, 380);
  ctx.fillStyle = FOAM;
  ctx.font = "italic 22px Georgia, serif";
  ctx.fillText("The tide waits for no one — except now. Press P to resume.", 640, 428);
  ctx.textAlign = "left";
}

function drawGame(ctx, G) {
  if (G.mode === "title") drawTitle(ctx, G);
  else if (G.mode === "win") drawEndScreen(ctx, G, true);
  else if (G.mode === "over") drawEndScreen(ctx, G, false);
  else if (G.mode === "pause") drawPause(ctx, G);
  else { drawMazeView(ctx, G); drawPanel(ctx, G); }
}

window.TideRender = { drawGame, depthSelectRects, formatTime, VIEW_W, VIEW_H, TILE };
