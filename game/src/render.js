// Rubble Yard — the renderer. Everything is drawn with canvas paths, so the
// game needs no image assets: wood grain, steel, smoke and sparks are all
// painted from code, and every frame reads the world and nothing else.

import { CONFIG, TOOLS } from './config.js';
import { boxCorners } from './physics.js';

const TOOLBAR_H = 64;
const TOOLBAR_Y = 8;

/** Draw one frame of `world` onto `ctx` (already scaled to logical size). */
export function render(ctx, world) {
  const W = CONFIG.width, H = CONFIG.height;
  ctx.save();
  if (world.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawSky(ctx, W, H);
  drawBackYard(ctx, W, H, world);
  drawJoints(ctx, world);
  for (const b of world.bodies) drawBody(ctx, b);
  drawParticles(ctx, world);
  drawGrabSpring(ctx, world);
  ctx.restore();
  drawToolbar(ctx, world, W);
  drawHud(ctx, world, W);
  drawBanner(ctx, world, W);
  drawHelp(ctx, world, W, H);
}

// ---- scenery ----

function drawSky(ctx, W, H) {
  const pal = CONFIG.palette;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, pal.skyTop);
  grad.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Distant crane silhouettes.
  ctx.fillStyle = 'rgba(10, 14, 24, 0.55)';
  ctx.fillRect(90, 180, 14, 480);
  ctx.fillRect(90, 180, 220, 14);
  ctx.fillRect(300, 194, 6, 60);
  ctx.fillRect(1080, 260, 12, 400);
  ctx.fillRect(1080, 260, 150, 12);
  // A low sun and a few clouds.
  ctx.fillStyle = 'rgba(255, 183, 3, 0.85)';
  ctx.beginPath(); ctx.arc(1150, 90, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  for (const [cx, cy, s] of [[300, 110, 1], [620, 70, 0.7], [880, 150, 0.85]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40 * s, cy + 6, 46 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBackYard(ctx, W, H, world) {
  const pal = CONFIG.palette;
  // Ground slab.
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, CONFIG.groundY, W, H - CONFIG.groundY);
  ctx.fillStyle = pal.groundTop;
  ctx.fillRect(0, CONFIG.groundY, W, 10);
  // Hazard stripes along the ground edge.
  ctx.save();
  ctx.beginPath(); ctx.rect(0, CONFIG.groundY + 10, W, 12); ctx.clip();
  for (let x = -20; x < W + 20; x += 40) {
    ctx.fillStyle = x / 40 % 2 === 0 ? '#ffd60a' : '#22223b';
    ctx.beginPath();
    ctx.moveTo(x, CONFIG.groundY + 22); ctx.lineTo(x + 20, CONFIG.groundY + 10);
    ctx.lineTo(x + 40, CONFIG.groundY + 10); ctx.lineTo(x + 20, CONFIG.groundY + 22);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Goal shelf label.
  ctx.fillStyle = pal.uiDim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL SHELF — knock targets off it', world.goal.x, world.goal.y - 66);
  ctx.fillStyle = 'rgba(255, 214, 10, 0.25)';
  ctx.fillRect(world.goal.x - world.goal.w / 2, world.goal.y - 60, world.goal.w, 4);
}

// ---- bodies ----

function drawBody(ctx, b) {
  if (b.removed) return;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.shape === 'circle') drawCirclePart(ctx, b);
  else drawBoxPart(ctx, b);
  ctx.restore();
  // Pin marker on pinned planks is drawn by drawJoints; targets get a star.
  if (b.kind === 'target') drawTargetStar(ctx, b);
}

function drawCirclePart(ctx, b) {
  const pal = CONFIG.palette;
  ctx.fillStyle = b.color;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.stroke();
  if (b.kind === 'wheel') {
    // Spokes + hub so rolling reads clearly.
    ctx.strokeStyle = pal.wheelHub;
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * (b.r - 5), -Math.sin(a) * (b.r - 5));
      ctx.lineTo(Math.cos(a) * (b.r - 5), Math.sin(a) * (b.r - 5));
      ctx.stroke();
    }
    ctx.fillStyle = pal.wheelHub;
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  } else if (b.kind === 'boulder') {
    // Cracks and shading for weight.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-b.r * 0.4, -b.r * 0.2); ctx.lineTo(0, b.r * 0.2); ctx.lineTo(b.r * 0.3, -b.r * 0.35);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.35, b.r * 0.45, 0, Math.PI * 2); ctx.fill();
  } else if (b.kind === 'ball') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBoxPart(ctx, b) {
  const pal = CONFIG.palette;
  ctx.fillStyle = b.color;
  ctx.fillRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.strokeRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
  if (b.kind === 'plank') {
    // Wood grain lines along the beam.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 1.5;
    for (const off of [-b.hh * 0.4, 0, b.hh * 0.4]) {
      ctx.beginPath();
      ctx.moveTo(-b.hw + 6, off);
      ctx.lineTo(b.hw - 6, off);
      ctx.stroke();
    }
    // Bolt heads at the ends.
    ctx.fillStyle = pal.woodDark;
    ctx.beginPath(); ctx.arc(-b.hw + 10, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(b.hw - 10, 0, 4, 0, Math.PI * 2); ctx.fill();
  } else if (b.kind === 'crate') {
    // Cross braces.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-b.hw, -b.hh); ctx.lineTo(b.hw, b.hh);
    ctx.moveTo(b.hw, -b.hh); ctx.lineTo(-b.hw, b.hh);
    ctx.stroke();
  } else if (b.kind === 'tnt') {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 1);
    // Fuse spark.
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -b.hh); ctx.quadraticCurveTo(6, -b.hh - 10, 0, -b.hh - 14); ctx.stroke();
  } else if (b.kind === 'target') {
    ctx.fillStyle = '#b08900';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('100', 0, 1);
  } else if (b.kind === 'ground') {
    // Steel shelf gets rivets; the ground slab stays flat.
    if (b.color === pal.steel) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let x = -b.hw + 12; x < b.hw; x += 24) {
        ctx.beginPath(); ctx.arc(x, 0, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawTargetStar(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y - b.hh - 14);
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 9 : 4;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawJoints(ctx, world) {
  ctx.strokeStyle = CONFIG.palette.pin;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const j of world.joints) {
    if (j.broken) continue;
    const pa = { x: j.a.x, y: j.a.y };
    const pb = { x: j.b.x, y: j.b.y };
    // Draw at the joint anchors.
    const la = { x: j.localA.x, y: j.localA.y };
    const lb = { x: j.localB.x, y: j.localB.y };
    const ca = Math.cos(j.a.angle), sa = Math.sin(j.a.angle);
    const cb = Math.cos(j.b.angle), sb = Math.sin(j.b.angle);
    const wa = { x: pa.x + la.x * ca - la.y * sa, y: pa.y + la.x * sa + la.y * ca };
    const wb = { x: pb.x + lb.x * cb - lb.y * sb, y: pb.y + lb.x * sb + lb.y * cb };
    ctx.beginPath(); ctx.moveTo(wa.x, wa.y); ctx.lineTo(wb.x, wb.y); ctx.stroke();
    ctx.fillStyle = CONFIG.palette.pin;
    ctx.beginPath(); ctx.arc(wa.x, wa.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(wb.x, wb.y, 6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawGrabSpring(ctx, world) {
  const grab = world.grab;
  if (!grab || !grab.body) return;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(grab.point.x, grab.point.y);
  ctx.lineTo(grab.body.x, grab.body.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

// ---- interface ----

function drawToolbar(ctx, world, W) {
  const pal = CONFIG.palette;
  ctx.fillStyle = 'rgba(12, 18, 30, 0.88)';
  ctx.fillRect(0, TOOLBAR_Y, W, TOOLBAR_H);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, TOOLBAR_Y + 0.5, W - 1, TOOLBAR_H - 1);
  // Title block on the left.
  ctx.fillStyle = pal.accent;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('RUBBLE YARD', 16, TOOLBAR_Y + 22);
  ctx.fillStyle = pal.uiDim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('physics sandbox', 16, TOOLBAR_Y + 46);
  // Tool buttons.
  const btnW = 86, btnH = 48, gap = 8;
  let x = 210;
  TOOLS.forEach((tool, i) => {
    const selected = world.selectedTool === tool.id;
    ctx.fillStyle = selected ? pal.accent : 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x, TOOLBAR_Y + 8, btnW, btnH);
    ctx.strokeStyle = selected ? '#fff' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.strokeRect(x + 0.5, TOOLBAR_Y + 8.5, btnW - 1, btnH - 1);
    ctx.fillStyle = selected ? '#1a1a2e' : pal.ui;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tool.label, x + btnW / 2, TOOLBAR_Y + 27);
    ctx.fillStyle = selected ? 'rgba(26, 26, 46, 0.75)' : pal.uiDim;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`[${tool.key}]`, x + btnW / 2, TOOLBAR_Y + 45);
    // Store the button rect for hit-testing in input.js.
    tool._x = x; tool._y = TOOLBAR_Y + 8; tool._w = btnW; tool._h = btnH;
    x += btnW + gap;
    void i;
  });
  void W;
}

function drawHud(ctx, world, W) {
  const pal = CONFIG.palette;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.ui;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`SCORE ${world.score}`, W - 18, 92);
  ctx.fillStyle = pal.uiDim;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`targets down ${world.toppled}   collapses ${world.collapses}`, W - 18, 116);
  ctx.fillText(`parts ${world.bodies.filter((b) => !b.static).length} / ${CONFIG.maxBodies}`, W - 18, 138);
  if (world.paused) {
    ctx.fillStyle = 'rgba(12, 18, 30, 0.7)';
    ctx.fillRect(W / 2 - 90, 300, 180, 52);
    ctx.fillStyle = pal.accent;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, 327);
  }
}

function drawBanner(ctx, world, W) {
  if (!world.message || world.time > world.messageUntil) return;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const alpha = Math.min(1, (world.messageUntil - world.time) * 2);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(12, 18, 30, 0.75)';
  const w = ctx.measureText(world.message).width + 48;
  ctx.fillRect(W / 2 - w / 2, 170, w, 52);
  ctx.fillStyle = CONFIG.palette.accent;
  ctx.fillText(world.message, W / 2, 197);
  ctx.globalAlpha = 1;
}

function drawHelp(ctx, world, W, H) {
  const pal = CONFIG.palette;
  const tool = TOOLS.find((t) => t.id === world.selectedTool);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(12, 18, 30, 0.72)';
  ctx.fillRect(12, H - 58, 560, 46);
  ctx.fillStyle = pal.ui;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(tool ? `${tool.label}: ${tool.hint}` : '', 24, H - 44);
  ctx.fillStyle = pal.uiDim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Click: place / grab   R: rotate plank   P: pin mode   Space: pause   C: clear yard', 24, H - 24);
  void W;
}

/** Expose the toolbar hit areas for input.js (buttons store their rects). */
export function toolbarHit(x, y) {
  for (const tool of TOOLS) {
    if (tool._x !== undefined && x >= tool._x && x <= tool._x + tool._w && y >= tool._y && y <= tool._y + tool._h) {
      return tool;
    }
  }
  return null;
}
export { boxCorners };
