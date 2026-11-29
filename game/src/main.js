// Rubble Yard — the game loop. Owns the canvas, the fixed-timestep clock and
// the wiring between world, physics, input and renderer. Nothing here knows
// how a collision is solved; that is the engine's job.

import { CONFIG } from './config.js';
import { seedFromUrl, shotFromUrl } from './random.js';
import { createWorld, buildStarterYard, updateGoals, handleHitEvents, stepParticles } from './world.js';
import { stepWorld } from './physics.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const seed = seedFromUrl(window.location.search);
const shotName = shotFromUrl(window.location.search);

// A staged screenshot scene replaces the normal yard; otherwise the player
// gets the starter yard to knock down.
const world = shotName ? stageShot(shotName, seed) : createWorld(seed);
if (!shotName) buildStarterYard(world);

// ---- canvas sizing: logical 1280x720, scaled to the window ----
let scale = 1;
let offsetX = 0;
let offsetY = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  scale = Math.min(window.innerWidth / CONFIG.width, window.innerHeight / CONFIG.height) * dpr;
  offsetX = (canvas.width - CONFIG.width * scale) / 2;
  offsetY = (canvas.height - CONFIG.height * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

/** Convert a pointer event to logical world coordinates. */
function toWorld(ev) {
  const rect = canvas.getBoundingClientRect();
  const px = (ev.clientX - rect.left) * (canvas.width / rect.width);
  const py = (ev.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - offsetX) / scale, y: (py - offsetY) / scale };
}

attachInput(canvas, world, toWorld);

// ---- fixed-timestep loop ----
const STEP = 1 / CONFIG.stepHz;
let accumulator = 0;
let lastTime = performance.now();
let frameCount = 0;

function frame(now) {
  const elapsed = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  if (!world.paused) {
    accumulator += elapsed;
    let steps = 0;
    while (accumulator >= STEP && steps < CONFIG.maxSubSteps * CONFIG.stepHz / 60) {
      const events = [];
      stepWorld(world, STEP, events);
      handleHitEvents(world, events);
      stepParticles(world, STEP);
      world.time += STEP;
      accumulator -= STEP;
      steps++;
    }
    if (steps >= CONFIG.maxSubSteps * CONFIG.stepHz / 60) accumulator = 0;
    updateGoals(world);
    if (world.shake > 0) world.shake = Math.max(0, world.shake - elapsed * 30);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  render(ctx, world);
  // Screen-reader status, updated a few times a second.
  frameCount++;
  if (frameCount % 30 === 0 && statusEl) {
    statusEl.textContent = `Rubble Yard. Score ${world.score}. ${world.toppled} targets down. ` +
      `${world.bodies.filter((b) => !b.static).length} parts in the yard.`;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
