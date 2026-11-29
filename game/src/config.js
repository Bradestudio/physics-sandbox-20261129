// Rubble Yard — tunables for the whole game.
// Every number the physics, the world and the renderer share lives here so a
// single tweak rebalances the sandbox without hunting through the engine.
export const CONFIG = {
  // Logical playfield. The canvas scales to the window; the world stays 1280x720.
  width: 1280,
  height: 720,
  groundY: 660,

  // Physics.
  gravity: 1500,          // px / s^2, pulling down
  stepHz: 120,            // fixed physics steps per second
  solverIterations: 6,   // position solver passes per step
  maxSubSteps: 4,         // safety cap when a frame runs long
  airDrag: 0.12,          // linear velocity damping per second
  angularDrag: 0.25,
  sleepSpeed: 6,          // below this speed a body may rest
  restEpsilon: 0.35,      // positional slop in contacts

  // Mouse spring used to drag bodies around.
  grabStiffness: 0.02,
  grabDamping: 0.35,
  grabMaxForce: 9000,

  // Spawning.
  ballRadius: 22,
  boulderRadius: 46,
  crateSize: 52,
  plankLength: 150,
  plankThickness: 16,
  wheelRadius: 26,
  tntSize: 44,
  targetSize: 46,
  maxBodies: 220,

  // TNT.
  tntBlastRadius: 190,
  tntBlastImpulse: 1500,
  tntFuseHits: 2,         // hard hits before it blows

  // Scoring.
  targetPoints: 100,
  targetFallDistance: 90, // px a target must drop / slide to count as toppled
  collapsePoints: 25,     // per structural piece that falls far from its start

  // Colours of the yard.
  palette: {
    skyTop: '#2b3a55',
    skyBottom: '#141c2b',
    ground: '#4a3b2a',
    groundTop: '#6b5636',
    steel: '#8d99ae',
    wood: '#b07d4f',
    woodDark: '#8a5f38',
    ball: '#e63946',
    boulder: '#7d8597',
    wheel: '#22223b',
    wheelHub: '#f4a261',
    tnt: '#c1121f',
    target: '#ffd60a',
    crate: '#e9c46a',
    pin: '#90e0ef',
    ui: '#f1faee',
    uiDim: '#a8b2c1',
    accent: '#ffb703',
  },
};

// The toolbar the player picks parts from. `key` is the keyboard shortcut,
// `kind` is the body kind world.js spawns, `label` is the button text.
export const TOOLS = [
  { id: 'ball',    key: '1', kind: 'ball',    label: 'Ball',    hint: 'Bouncy steel ball' },
  { id: 'crate',   key: '2', kind: 'crate',   label: 'Crate',   hint: 'Wooden crate, stacks well' },
  { id: 'plank',   key: '3', kind: 'plank',   label: 'Plank',   hint: 'Beam — R rotates, P pins' },
  { id: 'wheel',   key: '4', kind: 'wheel',   label: 'Wheel',   hint: 'Rolls, good for vehicles' },
  { id: 'boulder', key: '5', kind: 'boulder', label: 'Boulder', hint: 'Heavy wrecking ball' },
  { id: 'tnt',     key: '6', kind: 'tnt',     label: 'TNT',     hint: 'Blows up on hard hits' },
  { id: 'target',  key: '7', kind: 'target',  label: 'Target',  hint: 'Knock it down for points' },
  { id: 'pin',     key: '8', kind: 'pin',     label: 'Pin',     hint: 'Click two bodies to joint them' },
  { id: 'erase',   key: '9', kind: 'erase',   label: 'Erase',   hint: 'Click a body to remove it' },
  { id: 'grab',    key: '0', kind: 'grab',    label: 'Grab',    hint: 'Drag bodies with a spring' },
];
