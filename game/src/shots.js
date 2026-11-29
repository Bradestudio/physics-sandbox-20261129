// Rubble Yard — staged screenshot scenes.
// `?shot=<name>&seed=<n>` rebuilds the yard, runs the physics a fixed number
// of steps, and freezes a moment that shows the game at its best: parts in
// motion, a structure mid-collapse or mid-flight, the toolbar, and the
// visible result of a player's construction. Deterministic: same seed,
// same frame.

import { CONFIG } from './config.js';
import {
  createWorld, spawnPart, pinBodies, buildStarterYard, snapshotStructure, announce,
} from './world.js';
import { stepWorld } from './physics.js';
import { updateGoals, stepParticles, burstParticles } from './world.js';

const STEP = 1 / CONFIG.stepHz;

/** Run the simulation forward `seconds` with hit events collected. */
function runSim(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const events = [];
    stepWorld(world, STEP, events);
    // TNT fuse events are handled by the world layer in main.js; here we
    // only need the motion, so hard hits are ignored on purpose.
    void events;
    stepParticles(world, STEP);
    world.time += STEP;
  }
}

/**
 * Stage a named scene into a fresh world and return it. Unknown names fall
 * back to the normal starter yard.
 */
export function stageShot(name, seed) {
  const world = createWorld(seed);
  world.shotName = name;
  switch (name) {
    case 'title': return stageTitle(world);
    case 'build': return stageBuild(world);
    case 'collapse': return stageCollapse(world);
    case 'flight': return stageFlight(world);
    default: {
      buildStarterYard(world);
      return world;
    }
  }
}

// ---- scenes ----

/**
 * title: a finished tower stands in the middle, balls rolling at its feet,
 * targets on the shelf, toolbar across the top. The cover shot.
 */
function stageTitle(world) {
  buildStarterYard(world);
  // A couple of balls already rolling toward the tower.
  const b1 = spawnPart(world, 'ball', 300, CONFIG.groundY - 100);
  if (b1) b1.vx = 260;
  const b2 = spawnPart(world, 'ball', 220, CONFIG.groundY - 60);
  if (b2) b2.vx = 320;
  runSim(world, 0.55);
  world.paused = true;
  announce(world, '', 0);
  return world;
}

/**
 * build: a bridge half-built across a gap — planks pinned end to end, one
 * plank still in the player's hand (grabbed), a wheel waiting below.
 */
function stageBuild(world) {
  buildStarterYard(world);
  // Clear the starter tower so the bridge is the star.
  for (const b of [...world.bodies]) {
    if (!b.static && b.x > 400 && b.x < 760) b.removed = true;
  }
  // Two anchor posts.
  const postL = spawnPart(world, 'crate', 430, CONFIG.groundY - CONFIG.crateSize / 2);
  const postR = spawnPart(world, 'crate', 800, CONFIG.groundY - CONFIG.crateSize / 2);
  // Bridge deck: three planks pinned in a chain.
  let prev = null;
  let prevPoint = null;
  const deckY = CONFIG.groundY - 130;
  for (let i = 0; i < 3; i++) {
    const x = 500 + i * 120;
    const plank = spawnPart(world, 'plank', x, deckY, { angle: 0 });
    if (!plank) continue;
    if (prev && prevPoint) {
      pinBodies(world, prev, prevPoint, plank, { x: x - CONFIG.plankLength / 2, y: deckY });
    }
    prev = plank;
    prevPoint = { x: x + CONFIG.plankLength / 2, y: deckY };
  }
  void postL; void postR;
  // A plank mid-placement, held by the player's grab spring.
  const held = spawnPart(world, 'plank', 640, deckY - 90, { angle: 0.35 });
  if (held) {
    world.grab = { body: held, local: { x: 0, y: 0 }, point: { x: 640, y: deckY - 90 } };
  }
  const wheel = spawnPart(world, 'wheel', 700, CONFIG.groundY - 60);
  if (wheel) wheel.vx = 140;
  runSim(world, 0.7);
  snapshotStructure(world);
  world.selectedTool = 'plank';
  world.paused = true;
  return world;
}

/**
 * collapse: a tall tower takes a boulder to the side and comes down —
 * crates and planks in the air, dust everywhere, score ticking up.
 */
function stageCollapse(world) {
  buildStarterYard(world);
  // The boulder slams into the tower's base from the left.
  const wreck = spawnPart(world, 'boulder', 300, CONFIG.groundY - 200);
  if (wreck) { wreck.vx = 620; wreck.vy = 60; }
  const ball = spawnPart(world, 'ball', 250, CONFIG.groundY - 320);
  if (ball) { ball.vx = 500; ball.vy = 120; }
  runSim(world, 0.85);
  updateGoals(world);
  burstParticles(world, 560, CONFIG.groundY - 160, 30, '#c9b18a');
  world.score = 125;
  world.toppled = 1;
  world.collapses = 1;
  world.paused = true;
  announce(world, 'Structure collapsed! +25', 99);
  return world;
}

/**
 * flight: a little plank-and-wheel vehicle launches off the ramp and hangs
 * in the air over the yard, wheels spinning, TNT waiting below.
 */
function stageFlight(world) {
  buildStarterYard(world);
  // Clear the middle so the vehicle has sky.
  for (const b of [...world.bodies]) {
    if (!b.static && b.x > 380 && b.x < 900) b.removed = true;
  }
  // Ramp on the left, pinned.
  const ramp1 = spawnPart(world, 'plank', 200, CONFIG.groundY - 70, { angle: -0.45 });
  const ramp2 = spawnPart(world, 'plank', 320, CONFIG.groundY - 140, { angle: -0.3 });
  if (ramp1 && ramp2) {
    pinBodies(world, ramp1, { x: 265, y: CONFIG.groundY - 100 }, ramp2, { x: 255, y: CONFIG.groundY - 115 });
  }
  // The vehicle: a plank chassis with two wheels pinned as axles.
  const chassis = spawnPart(world, 'plank', 330, CONFIG.groundY - 190, { angle: -0.25 });
  const wheelF = spawnPart(world, 'wheel', 395, CONFIG.groundY - 150);
  const wheelB = spawnPart(world, 'wheel', 265, CONFIG.groundY - 150);
  if (chassis && wheelF) {
    pinBodies(world, chassis, { x: 395, y: CONFIG.groundY - 190 }, wheelF, { x: 395, y: CONFIG.groundY - 150 });
  }
  if (chassis && wheelB) {
    pinBodies(world, chassis, { x: 265, y: CONFIG.groundY - 190 }, wheelB, { x: 265, y: CONFIG.groundY - 150 });
  }
  // Launch it.
  if (chassis) { chassis.vx = 520; chassis.vy = -320; chassis.angVel = 1.2; }
  if (wheelF) { wheelF.vx = 520; wheelF.vy = -320; wheelF.angVel = 8; }
  if (wheelB) { wheelB.vx = 520; wheelB.vy = -320; wheelB.angVel = 8; }
  // A TNT crate waiting on the ground below the flight path.
  spawnPart(world, 'tnt', 720, CONFIG.groundY - CONFIG.tntSize / 2);
  spawnPart(world, 'target', world.goal.x - 60, world.goal.y - CONFIG.targetSize / 2);
  runSim(world, 0.55);
  world.score = 100;
  world.toppled = 1;
  world.selectedTool = 'wheel';
  world.paused = true;
  return world;
}
