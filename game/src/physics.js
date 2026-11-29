// Rubble Yard — the physics engine, written from scratch.
// Bodies are circles or rotated rectangles. Each fixed step: gravity and
// damping, integrate, then solve contacts and distance joints with a few
// position iterations. No libraries, no network, just arithmetic.

import { CONFIG } from './config.js';

// ---- small vector helpers (plain {x, y} objects, no allocation games) ----
export function vec(x, y) { return { x, y }; }
export function add(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
export function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
export function scale(a, s) { return { x: a.x * s, y: a.y * s }; }
export function dot(a, b) { return a.x * b.x + a.y * b.y; }
export function cross(a, b) { return a.x * b.y - a.y * b.x; }
export function length(a) { return Math.hypot(a.x, a.y); }
export function normalize(a) {
  const l = length(a);
  return l > 1e-9 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
}
export function rotate(p, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/**
 * A body. `shape` is 'circle' (r) or 'box' (hw, hh half extents).
 * Static bodies have invMass 0 and never move. `kind` names the part
 * ('ball', 'crate', 'plank', 'wheel', 'boulder', 'tnt', 'target', 'ground').
 */
export function makeBody(shape, x, y, opts = {}) {
  const density = opts.density ?? 1;
  let mass = 0;
  let inertia = 0;
  if (shape === 'circle') {
    const r = opts.r ?? 20;
    mass = Math.PI * r * r * density * 0.0009;
    inertia = 0.5 * mass * r * r;
  } else {
    const hw = opts.hw ?? 25, hh = opts.hh ?? 25;
    mass = 4 * hw * hh * density * 0.0009;
    inertia = (mass * (4 * hw * hw + 4 * hh * hh)) / 12;
  }
  const isStatic = opts.static === true;
  return {
    id: opts.id ?? 0,
    shape,
    kind: opts.kind ?? 'crate',
    x, y,
    angle: opts.angle ?? 0,
    vx: 0, vy: 0,
    angVel: 0,
    r: opts.r ?? 0,
    hw: opts.hw ?? 0,
    hh: opts.hh ?? 0,
    mass: isStatic ? 0 : mass,
    invMass: isStatic ? 0 : 1 / mass,
    inertia: isStatic ? 0 : inertia,
    invInertia: isStatic ? 0 : 1 / inertia,
    restitution: opts.restitution ?? 0.25,
    friction: opts.friction ?? 0.55,
    color: opts.color ?? '#e9c46a',
    static: isStatic,
    // Runtime bookkeeping, filled by the world.
    startX: x, startY: y,   // where the piece was built (collapse tracking)
    hits: 0,                // hard impacts taken (TNT fuse)
    sleeping: false,
    scored: false,          // target already paid out
    removed: false,
  };
}

/** World-space corners of a box body, in order. */
export function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const pts = [
    { x: -b.hw, y: -b.hh }, { x: b.hw, y: -b.hh },
    { x: b.hw, y: b.hh }, { x: -b.hw, y: b.hh },
  ];
  return pts.map((p) => ({ x: b.x + p.x * c - p.y * s, y: b.y + p.x * s + p.y * c }));
}

/** The two edge axes of a box body (unit vectors). */
export function boxAxes(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

/** Point velocity of a body at world point p (linear + rotational). */
export function pointVelocity(b, p) {
  const r = sub(p, { x: b.x, y: b.y });
  return { x: b.vx - b.angVel * r.y, y: b.vy + b.angVel * r.x };
}

/**
 * Apply an impulse at world point p. Static bodies ignore it.
 * Returns the relative speed change, used to count hard hits.
 */
export function applyImpulse(b, impulse, p) {
  if (b.invMass === 0) return 0;
  b.vx += impulse.x * b.invMass;
  b.vy += impulse.y * b.invMass;
  const r = sub(p, { x: b.x, y: b.y });
  b.angVel += b.invInertia * cross(r, impulse);
  return length(impulse) * b.invMass;
}

/** Apply a plain force at the centre of mass for one step of length dt. */
export function applyForce(b, fx, fy, dt) {
  if (b.invMass === 0) return;
  b.vx += fx * b.invMass * dt;
  b.vy += fy * b.invMass * dt;
}

// ---- collision detection ----

/**
 * Circle vs circle. Returns null, or { nx, ny, depth, px, py } with the
 * contact normal pointing from a to b and a contact point.
 */
export function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = a.r + b.r;
  if (dist >= minDist || dist < 1e-9) return null;
  const nx = dx / dist, ny = dy / dist;
  return {
    nx, ny,
    depth: minDist - dist,
    px: a.x + nx * (a.r - (minDist - dist) / 2),
    py: a.y + ny * (a.r - (minDist - dist) / 2),
  };
}

/** Closest point on a box body to world point p. */
export function closestPointOnBox(b, p) {
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const local = {
    x: (p.x - b.x) * c - (p.y - b.y) * s,
    y: (p.x - b.x) * s + (p.y - b.y) * c,
  };
  const cx = clamp(local.x, -b.hw, b.hw);
  const cy = clamp(local.y, -b.hh, b.hh);
  const cc = Math.cos(b.angle), ss = Math.sin(b.angle);
  return { x: b.x + cx * cc - cy * ss, y: b.y + cx * ss + cy * cc };
}

/**
 * Circle vs box (either order). Normal points from the box toward the circle
 * when the circle is the second argument.
 */
export function collideCircleBox(circle, box) {
  const closest = closestPointOnBox(box, { x: circle.x, y: circle.y });
  const dx = circle.x - closest.x, dy = circle.y - closest.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= circle.r) return null;
  if (dist < 1e-9) {
    // Circle centre inside the box: push out along the smallest axis.
    const axes = boxAxes(box);
    const local = rotate({ x: circle.x - box.x, y: circle.y - box.y }, -box.angle);
    const ox = box.hw - Math.abs(local.x);
    const oy = box.hh - Math.abs(local.y);
    if (ox < oy) {
      const s = local.x >= 0 ? 1 : -1;
      return { nx: axes[0].x * s, ny: axes[0].y * s, depth: ox + circle.r, px: closest.x, py: closest.y };
    }
    const s = local.y >= 0 ? 1 : -1;
    return { nx: axes[1].x * s, ny: axes[1].y * s, depth: oy + circle.r, px: closest.x, py: closest.y };
  }
  return { nx: dx / dist, ny: dy / dist, depth: circle.r - dist, px: closest.x, py: closest.y };
}

/** Project a set of points onto an axis; returns [min, max]. */
function projectPoints(points, axis) {
  let min = Infinity, max = -Infinity;
  for (const p of points) {
    const d = dot(p, axis);
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/**
 * Box vs box via the separating axis theorem. Returns null, or a contact
 * with the normal pointing from a to b.
 */
export function collideBoxBox(a, b) {
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const [minA, maxA] = projectPoints(cornersA, axis);
    const [minB, maxB] = projectPoints(cornersB, axis);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Face the normal from a toward b.
  const toB = { x: b.x - a.x, y: b.y - a.y };
  if (dot(bestAxis, toB) < 0) bestAxis = { x: -bestAxis.x, y: -bestAxis.y };
  // Contact point: midpoint of the deepest corner of b inside a (or vice versa).
  let deepest = cornersB[0];
  let deepestD = Infinity;
  for (const p of cornersB) {
    const local = rotate({ x: p.x - a.x, y: p.y - a.y }, -a.angle);
    const d = Math.max(Math.abs(local.x) - a.hw, Math.abs(local.y) - a.hh);
    if (d < deepestD) { deepestD = d; deepest = p; }
  }
  for (const p of cornersA) {
    const local = rotate({ x: p.x - b.x, y: p.y - b.y }, -b.angle);
    const d = Math.max(Math.abs(local.x) - b.hw, Math.abs(local.y) - b.hh);
    if (d < deepestD) { deepestD = d; deepest = p; }
  }
  return { nx: bestAxis.x, ny: bestAxis.y, depth: minOverlap, px: deepest.x, py: deepest.y };
}

/** Dispatch to the right pair test. Normal always points from a to b. */
export function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const c = collideCircleBox(a, b);
    return c ? { nx: -c.nx, ny: -c.ny, depth: c.depth, px: c.px, py: c.py } : null;
  }
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

// ---- solver ----

/**
 * Resolve one contact: push the bodies apart along the normal and apply a
 * velocity impulse with restitution and Coulomb friction.
 */
export function solveContact(a, b, contact) {
  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0) return 0;
  const n = { x: contact.nx, y: contact.ny };
  const p = { x: contact.px, y: contact.py };
  // Positional correction, split by inverse mass.
  const correction = Math.max(contact.depth - CONFIG.restEpsilon, 0) / totalInv;
  a.x -= n.x * correction * a.invMass * 0.8;
  a.y -= n.y * correction * a.invMass * 0.8;
  b.x += n.x * correction * b.invMass * 0.8;
  b.y += n.y * correction * b.invMass * 0.8;
  // Velocity impulse.
  const va = pointVelocity(a, p);
  const vb = pointVelocity(b, p);
  const rv = sub(vb, va);
  const velAlong = dot(rv, n);
  if (velAlong > 0) return 0; // separating already
  const restitution = Math.min(a.restitution, b.restitution);
  let j = -(1 + restitution) * velAlong / totalInv;
  const impulse = scale(n, j);
  const dvA = applyImpulse(a, scale(impulse, -1), p);
  const dvB = applyImpulse(b, impulse, p);
  // Friction, perpendicular to the normal.
  const tangent = normalize({ x: -n.y, y: n.x });
  const vt = dot(sub(pointVelocity(b, p), pointVelocity(a, p)), tangent);
  const mu = Math.sqrt(a.friction * b.friction);
  const jt = clamp(-vt / totalInv, -j * mu, j * mu);
  applyImpulse(a, scale(tangent, -jt), p);
  applyImpulse(b, scale(tangent, jt), p);
  return Math.max(dvA, dvB);
}

/**
 * A distance joint: keeps two anchor points (local to each body) at a fixed
 * rest length. Used for pinned planks and vehicle axles.
 */
export function makeJoint(bodyA, localA, bodyB, localB) {
  const worldA = add({ x: bodyA.x, y: bodyA.y }, rotate(localA, bodyA.angle));
  const worldB = add({ x: bodyB.x, y: bodyB.y }, rotate(localB, bodyB.angle));
  return {
    a: bodyA, b: bodyB,
    localA, localB,
    rest: length(sub(worldB, worldA)),
    broken: false,
  };
}

export function jointWorldPoints(j) {
  return {
    pa: add({ x: j.a.x, y: j.a.y }, rotate(j.localA, j.a.angle)),
    pb: add({ x: j.b.x, y: j.b.y }, rotate(j.localB, j.b.angle)),
  };
}

/** One position iteration of a distance joint. */
export function solveJoint(j) {
  if (j.broken) return;
  const { pa, pb } = jointWorldPoints(j);
  const delta = sub(pb, pa);
  const dist = length(delta);
  if (dist < 1e-9) return;
  const totalInv = j.a.invMass + j.b.invMass;
  if (totalInv === 0) return;
  // Move each end toward the rest length, split by inverse mass, at half
  // strength per pass so several joints settle instead of fighting.
  const error = (dist - j.rest) / dist * 0.5;
  const shift = scale(delta, error);
  j.a.x += shift.x * (j.a.invMass / totalInv);
  j.a.y += shift.y * (j.a.invMass / totalInv);
  j.b.x -= shift.x * (j.b.invMass / totalInv);
  j.b.y -= shift.y * (j.b.invMass / totalInv);
}

/**
 * Step the whole world forward by dt seconds. `events` collects hard-hit
 * reports { body, speed } for the world to react to (TNT fuse, sounds).
 */
export function stepWorld(world, dt, events) {
  const bodies = world.bodies;
  const g = world.gravity;
  // Integrate forces.
  for (const b of bodies) {
    if (b.static || b.removed) continue;
    b.vy += g * dt;
    const damp = Math.max(0, 1 - CONFIG.airDrag * dt);
    b.vx *= damp;
    b.vy *= damp;
    b.angVel *= Math.max(0, 1 - CONFIG.angularDrag * dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.angVel * dt;
  }
  // Mouse spring (input.js sets world.grab).
  const grab = world.grab;
  if (grab && grab.body && !grab.body.removed) {
    const b = grab.body;
    const target = grab.point;
    const anchor = add({ x: b.x, y: b.y }, rotate(grab.local, b.angle));
    const dx = target.x - anchor.x, dy = target.y - anchor.y;
    const fx = dx * CONFIG.grabStiffness * b.mass * 60 - b.vx * CONFIG.grabDamping * b.mass;
    const fy = dy * CONFIG.grabStiffness * b.mass * 60 - b.vy * CONFIG.grabDamping * b.mass;
    const fLen = Math.hypot(fx, fy);
    const cap = CONFIG.grabMaxForce * Math.max(1, b.mass);
    const s = fLen > cap ? cap / fLen : 1;
    applyForce(b, fx * s, fy * s, dt);
    // A little torque so dragged planks follow the hand.
    const r = sub(anchor, { x: b.x, y: b.y });
    b.angVel += cross(r, { x: fx * s, y: fy * s }) * b.invInertia * dt * 0.4;
  }
  // Contacts, a few solver passes.
  for (let iter = 0; iter < CONFIG.solverIterations; iter++) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.removed) continue;
      for (let k = i + 1; k < bodies.length; k++) {
        const b = bodies[k];
        if (b.removed) continue;
        if (a.static && b.static) continue;
        // Cheap broad phase: bounding circles.
        const boundA = a.shape === 'circle' ? a.r : Math.hypot(a.hw, a.hh);
        const boundB = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx * dx + dy * dy > (boundA + boundB) * (boundA + boundB)) continue;
        const contact = collide(a, b);
        if (!contact) continue;
        const hard = solveContact(a, b, contact);
        if (iter === 0 && events && hard > 260) {
          events.push({ body: a, speed: hard });
          events.push({ body: b, speed: hard });
        }
      }
    }
    for (const j of world.joints) solveJoint(j);
  }
  // Keep everything inside the yard walls and floor.
  for (const b of bodies) {
    if (b.static || b.removed) continue;
    const bound = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
    if (b.x < bound) { b.x = bound; if (b.vx < 0) b.vx *= -0.4; }
    if (b.x > CONFIG.width - bound) { b.x = CONFIG.width - bound; if (b.vx > 0) b.vx *= -0.4; }
    if (b.y < bound) { b.y = bound; if (b.vy < 0) b.vy *= -0.4; }
    // Floor: the ground body handles the bounce; this is only a safety net.
    if (b.y > CONFIG.height + 200) b.removed = true;
  }
  // Prune removed bodies and broken joints.
  world.bodies = bodies.filter((b) => !b.removed);
  world.joints = world.joints.filter((j) => !j.broken && !j.a.removed && !j.b.removed);
}
