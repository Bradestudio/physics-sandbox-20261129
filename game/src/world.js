// Rubble Yard — world state: bodies, joints, spawning, goals and score.
// The physics engine moves bodies; this file decides what exists, what counts
// as a win, and what happens when TNT goes off.

import { CONFIG, TOOLS } from './config.js';
import { makeBody, makeJoint, applyImpulse, sub, length, rotate } from './physics.js';
import { makeRng, randRange } from './random.js';

let nextId = 1;

/** A fresh, empty world: floor, walls, and the goal platform. */
export function createWorld(seed) {
  const world = {
    seed,
    rng: makeRng(seed),
    bodies: [],
    joints: [],
    particles: [],
    gravity: CONFIG.gravity,
    score: 0,
    toppled: 0,
    collapses: 0,
    time: 0,
    paused: false,
    grab: null,            // { body, local, point } set by input.js
    selectedTool: 'ball',
    plankAngle: 0,         // build-mode plank rotation
    pinFirst: null,        // first body picked for a pin joint
    message: '',           // banner text shown by the renderer
    messageUntil: 0,
    shake: 0,              // screen shake, decays over time
    goal: { x: 980, y: CONFIG.groundY - 60, w: 220, h: 24 }, // target platform
    structureStart: [],    // { body, x, y } snapshot for collapse detection
    structureCounted: new Set(),
  };
  // Ground slab and the two side walls (static).
  const ground = makeBody('box', CONFIG.width / 2, CONFIG.groundY + 30, {
    hw: CONFIG.width / 2, hh: 30, static: true, kind: 'ground', color: CONFIG.palette.ground,
  });
  const wallL = makeBody('box', -20, CONFIG.height / 2, {
    hw: 20, hh: CONFIG.height / 2, static: true, kind: 'ground',
  });
  const wallR = makeBody('box', CONFIG.width + 20, CONFIG.height / 2, {
    hw: 20, hh: CONFIG.height / 2, static: true, kind: 'ground',
  });
  // The goal platform: a raised steel shelf on the right.
  const shelf = makeBody('box', world.goal.x, world.goal.y + world.goal.h / 2, {
    hw: world.goal.w / 2, hh: world.goal.h / 2, static: true, kind: 'ground',
    color: CONFIG.palette.steel,
  });
  const legL = makeBody('box', world.goal.x - world.goal.w / 2 + 12, CONFIG.groundY - 24, {
    hw: 12, hh: 36, static: true, kind: 'ground', color: CONFIG.palette.steel,
  });
  const legR = makeBody('box', world.goal.x + world.goal.w / 2 - 12, CONFIG.groundY - 24, {
    hw: 12, hh: 36, static: true, kind: 'ground', color: CONFIG.palette.steel,
  });
  world.bodies.push(ground, wallL, wallR, shelf, legL, legR);
  return world;
}

/** Remove every non-static body and joint; keep the yard itself. */
export function clearWorld(world) {
  world.bodies = world.bodies.filter((b) => b.static);
  world.joints = [];
  world.particles = [];
  world.grab = null;
  world.pinFirst = null;
  world.structureStart = [];
  world.structureCounted = new Set();
  world.score = 0;
  world.toppled = 0;
  world.collapses = 0;
  world.message = '';
  world.shake = 0;
}

/** Show a banner message for `seconds`. */
export function announce(world, text, seconds = 2.5) {
  world.message = text;
  world.messageUntil = world.time + seconds;
}

/** Spawn one part of `kind` at (x, y). Returns the body, or null. */
export function spawnPart(world, kind, x, y, opts = {}) {
  if (world.bodies.length >= CONFIG.maxBodies) {
    announce(world, 'Yard is full — erase something first!', 2);
    return null;
  }
  const pal = CONFIG.palette;
  let body = null;
  switch (kind) {
    case 'ball':
      body = makeBody('circle', x, y, {
        r: CONFIG.ballRadius, kind: 'ball', color: pal.ball,
        restitution: 0.72, friction: 0.35, density: 1.1,
      });
      break;
    case 'crate':
      body = makeBody('box', x, y, {
        hw: CONFIG.crateSize / 2, hh: CONFIG.crateSize / 2, kind: 'crate',
        color: pal.crate, restitution: 0.1, friction: 0.7,
      });
      break;
    case 'plank':
      body = makeBody('box', x, y, {
        hw: CONFIG.plankLength / 2, hh: CONFIG.plankThickness / 2, kind: 'plank',
        angle: opts.angle ?? world.plankAngle, color: pal.wood,
        restitution: 0.05, friction: 0.6, density: 0.7,
      });
      break;
    case 'wheel':
      body = makeBody('circle', x, y, {
        r: CONFIG.wheelRadius, kind: 'wheel', color: pal.wheel,
        restitution: 0.3, friction: 0.9, density: 1.4,
      });
      break;
    case 'boulder':
      body = makeBody('circle', x, y, {
        r: CONFIG.boulderRadius, kind: 'boulder', color: pal.boulder,
        restitution: 0.15, friction: 0.5, density: 2.6,
      });
      break;
    case 'tnt':
      body = makeBody('box', x, y, {
        hw: CONFIG.tntSize / 2, hh: CONFIG.tntSize / 2, kind: 'tnt',
        color: pal.tnt, restitution: 0.1, friction: 0.6, density: 0.9,
      });
      break;
    case 'target':
      body = makeBody('box', x, y, {
        hw: CONFIG.targetSize / 2, hh: CONFIG.targetSize / 2, kind: 'target',
        color: pal.target, restitution: 0.2, friction: 0.5,
      });
      break;
    default:
      return null;
  }
  body.id = nextId++;
  body.startX = x;
  body.startY = y;
  if (opts.vx !== undefined) body.vx = opts.vx;
  if (opts.vy !== undefined) body.vy = opts.vy;
  world.bodies.push(body);
  return body;
}

/** Pin two bodies together at a world point with a distance joint. */
export function pinBodies(world, bodyA, pointA, bodyB, pointB) {
  const localA = rotate(sub(pointA, { x: bodyA.x, y: bodyA.y }), -bodyA.angle);
  const localB = rotate(sub(pointB, { x: bodyB.x, y: bodyB.y }), -bodyB.angle);
  const joint = makeJoint(bodyA, localA, bodyB, localB);
  world.joints.push(joint);
  return joint;
}

/** Erase a body and any joints attached to it. */
export function eraseBody(world, body) {
  body.removed = true;
  for (const j of world.joints) {
    if (j.a === body || j.b === body) j.broken = true;
  }
  if (world.grab && world.grab.body === body) world.grab = null;
  if (world.pinFirst === body) world.pinFirst = null;
}

/** Find the topmost non-static body containing point (x, y). */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.static || b.removed) continue;
    if (b.shape === 'circle') {
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy <= b.r * b.r) return b;
    } else {
      const local = rotate({ x: x - b.x, y: y - b.y }, -b.angle);
      if (Math.abs(local.x) <= b.hw && Math.abs(local.y) <= b.hh) return b;
    }
  }
  return null;
}

/** Blow up a TNT body: radial impulse, particles, shake, chain reactions. */
export function explodeTnt(world, tnt) {
  if (tnt.removed) return;
  const cx = tnt.x, cy = tnt.y;
  eraseBody(world, tnt);
  world.shake = 14;
  burstParticles(world, cx, cy, 42, '#ffba08');
  burstParticles(world, cx, cy, 26, '#6c757d');
  burstParticles(world, cx, cy, 18, '#c1121f');
  announce(world, 'BOOM!', 1.2);
  for (const b of world.bodies) {
    if (b.static || b.removed || b === tnt) continue;
    const d = { x: b.x - cx, y: b.y - cy };
    const dist = length(d);
    if (dist > CONFIG.tntBlastRadius + (b.shape === 'circle' ? b.r : 40)) continue;
    const dir = dist > 1 ? { x: d.x / dist, y: d.y / dist } : { x: 0, y: -1 };
    const falloff = 1 - dist / (CONFIG.tntBlastRadius + 60);
    const power = CONFIG.tntBlastImpulse * falloff;
    applyImpulse(b, { x: dir.x * power, y: dir.y * power - power * 0.25 }, { x: b.x, y: b.y });
    b.angVel += (world.rng() - 0.5) * 14;
    // Chain: a nearby TNT caught in the blast goes off a moment later.
    if (b.kind === 'tnt' && b.hits < CONFIG.tntFuseHits) {
      b.hits = CONFIG.tntFuseHits;
    }
  }
}

/** Spawn `count` debris particles at (x, y) with the given colour. */
export function burstParticles(world, x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const angle = world.rng() * Math.PI * 2;
    const speed = randRange(world.rng, 60, 520);
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120,
      life: randRange(world.rng, 0.4, 1.1),
      maxLife: 1.1,
      size: randRange(world.rng, 2, 6),
      color,
    });
  }
  if (world.particles.length > 600) world.particles.splice(0, world.particles.length - 600);
}

/** Step particles: gravity, fade, remove dead ones. */
export function stepParticles(world, dt) {
  for (const p of world.particles) {
    p.vy += 900 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0 && p.y < CONFIG.height + 40);
}

/** Handle hard-hit events from the physics step (TNT fuse). */
export function handleHitEvents(world, events) {
  for (const ev of events) {
    const b = ev.body;
    if (!b || b.removed || b.kind !== 'tnt') continue;
    b.hits += 1;
    if (b.hits >= CONFIG.tntFuseHits) explodeTnt(world, b);
  }
  // Chain reactions: TNT flagged by a blast detonates now.
  for (const b of [...world.bodies]) {
    if (b.kind === 'tnt' && !b.removed && b.hits >= CONFIG.tntFuseHits) explodeTnt(world, b);
  }
}

/**
 * Score check, run every frame: a target counts as toppled when it has slid
 * or fallen well away from where it started, or dropped off its platform.
 * Structural pieces that fall far from their build spot count as a collapse.
 */
export function updateGoals(world) {
  for (const b of world.bodies) {
    if (b.removed || b.scored) continue;
    if (b.kind === 'target') {
      const moved = Math.hypot(b.x - b.startX, b.y - b.startY);
      const fellOff = b.y > CONFIG.groundY - CONFIG.targetSize / 2 + 4 && b.x > world.goal.x - world.goal.w / 2 - 20;
      if (moved > CONFIG.targetFallDistance || fellOff) {
        b.scored = true;
        world.score += CONFIG.targetPoints;
        world.toppled += 1;
        burstParticles(world, b.x, b.y, 24, CONFIG.palette.target);
        announce(world, `Target down! +${CONFIG.targetPoints}  (total ${world.score})`, 2);
      }
    }
  }
  // Collapse: planks and crates that wander far from where they were built.
  for (const entry of world.structureStart) {
    const b = entry.body;
    if (b.removed || world.structureCounted.has(b.id)) continue;
    const moved = Math.hypot(b.x - entry.x, b.y - entry.y);
    if (moved > 110) {
      world.structureCounted.add(b.id);
      world.score += CONFIG.collapsePoints;
      world.collapses += 1;
      announce(world, `Structure collapsed! +${CONFIG.collapsePoints}`, 1.6);
    }
  }
}

/** Snapshot the current planks/crates as "the structure" for collapse tracking. */
export function snapshotStructure(world) {
  world.structureStart = world.bodies
    .filter((b) => !b.static && (b.kind === 'plank' || b.kind === 'crate'))
    .map((b) => ({ body: b, x: b.x, y: b.y }));
  world.structureCounted = new Set();
}

/** Build the starter yard: a tower to knock down, a ramp, and a few targets. */
export function buildStarterYard(world) {
  clearWorld(world);
  // A crate tower in the middle, capped with a target.
  const tx = 560;
  for (let row = 0; row < 4; row++) {
    const y = CONFIG.groundY - CONFIG.crateSize / 2 - row * CONFIG.crateSize;
    spawnPart(world, 'crate', tx - CONFIG.crateSize / 2, y);
    spawnPart(world, 'crate', tx + CONFIG.crateSize / 2, y);
    if (row % 2 === 0) {
      spawnPart(world, 'plank', tx, y - CONFIG.crateSize / 2 - 8, { angle: 0 });
    }
  }
  spawnPart(world, 'target', tx, CONFIG.groundY - 4 * CONFIG.crateSize - CONFIG.targetSize / 2 - 16);
  // Two targets waiting on the goal shelf.
  spawnPart(world, 'target', world.goal.x - 60, world.goal.y - CONFIG.targetSize / 2);
  spawnPart(world, 'target', world.goal.x + 55, world.goal.y - CONFIG.targetSize / 2);
  // A ramp of planks on the left, pinned together.
  const p1 = spawnPart(world, 'plank', 180, CONFIG.groundY - 60, { angle: -0.5 });
  const p2 = spawnPart(world, 'plank', 300, CONFIG.groundY - 130, { angle: -0.35 });
  if (p1 && p2) pinBodies(world, p1, { x: 250, y: CONFIG.groundY - 95 }, p2, { x: 235, y: CONFIG.groundY - 105 });
  // A ball and a boulder ready to roll.
  spawnPart(world, 'ball', 120, CONFIG.groundY - 120);
  spawnPart(world, 'boulder', 420, CONFIG.groundY - CONFIG.boulderRadius - 4);
  snapshotStructure(world);
}

/** The toolbar definition, re-exported for the renderer and input. */
export function toolById(id) {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}
