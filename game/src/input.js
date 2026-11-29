// Rubble Yard — mouse and keyboard input.
// The toolbar picks a tool; the canvas places parts, grabs bodies, pins
// joints or erases. Everything converts screen pixels to logical world
// coordinates through the canvas scale the main loop sets.

import { CONFIG, TOOLS } from './config.js';
import { spawnPart, bodyAt, eraseBody, pinBodies, clearWorld, announce } from './world.js';
import { rotate, sub } from './physics.js';
import { toolbarHit } from './render.js';

/**
 * Wire up input on `canvas` for `world`. `toWorld` converts a pointer event
 * to logical coordinates. Returns a small handle with `detach()` for tests.
 */
export function attachInput(canvas, world, toWorld) {
  const pointer = { x: 0, y: 0, down: false };

  function selectTool(id) {
    world.selectedTool = id;
    world.pinFirst = null;
  }

  function onPointerDown(ev) {
    const p = toWorld(ev);
    pointer.x = p.x; pointer.y = p.y; pointer.down = true;
    // Toolbar click first.
    const tool = toolbarHit(p.x, p.y);
    if (tool) { selectTool(tool.id); return; }
    const kind = world.selectedTool;
    if (kind === 'erase') {
      const b = bodyAt(world, p.x, p.y);
      if (b) eraseBody(world, b);
      return;
    }
    if (kind === 'pin') {
      const b = bodyAt(world, p.x, p.y);
      if (!b) return;
      if (!world.pinFirst) {
        world.pinFirst = { body: b, point: { x: p.x, y: p.y } };
        announce(world, 'Pin: now click the second body', 1.5);
        return;
      }
      if (world.pinFirst.body === b) { world.pinFirst = null; return; }
      pinBodies(world, world.pinFirst.body, world.pinFirst.point, b, { x: p.x, y: p.y });
      announce(world, 'Pinned!', 1);
      world.pinFirst = null;
      return;
    }
    if (kind === 'grab') {
      const b = bodyAt(world, p.x, p.y);
      if (b) {
        world.grab = {
          body: b,
          local: rotate(sub({ x: p.x, y: p.y }, { x: b.x, y: b.y }), -b.angle),
          point: { x: p.x, y: p.y },
        };
      }
      return;
    }
    // Spawn tools place a part where the player clicks.
    const spawned = spawnPart(world, kind, p.x, p.y);
    if (spawned && kind === 'plank') {
      // A freshly placed plank can be grabbed right away to fine-tune it.
      world.grab = {
        body: spawned,
        local: { x: 0, y: 0 },
        point: { x: p.x, y: p.y },
      };
    }
  }

  function onPointerMove(ev) {
    const p = toWorld(ev);
    pointer.x = p.x; pointer.y = p.y;
    if (world.grab) world.grab.point = { x: p.x, y: p.y };
  }

  function onPointerUp() {
    pointer.down = false;
    world.grab = null;
  }

  function onKeyDown(ev) {
    const k = ev.key.toLowerCase();
    // Number keys select tools.
    for (const tool of TOOLS) {
      if (tool.key === k) { selectTool(tool.id); return; }
    }
    if (k === 'r') {
      world.plankAngle += Math.PI / 12; // 15 degrees
      if (world.plankAngle >= Math.PI) world.plankAngle -= Math.PI;
      if (world.selectedTool === 'plank') {
        announce(world, `Plank angle ${Math.round((world.plankAngle * 180) / Math.PI)}°`, 1);
      }
    } else if (k === 'p') {
      selectTool('pin');
    } else if (k === 'g') {
      selectTool('grab');
    } else if (k === ' ') {
      world.paused = !world.paused;
      ev.preventDefault();
    } else if (k === 'c') {
      clearWorld(world);
      announce(world, 'Yard cleared — build something new!', 2);
    } else if (k === 't') {
      // Quick test: drop a boulder above the cursor.
      spawnPart(world, 'boulder', pointer.x, 60);
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('keydown', onKeyDown);

  return {
    detach() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}

/** Re-exported so main.js can read the current pointer for the cursor. */
export function makePointerState() {
  return { x: 0, y: 0, down: false };
}

export { CONFIG };
