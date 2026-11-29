// TumbleWorks — the game itself.
//
// Wires the engine (physics.js), the parts (parts.js), the toolbar
// (toolbar.js), the goals (goals.js) and the renderer (render.js) into
// one playable page: a fixed-step loop, mouse drag-and-drop spawning,
// keyboard shortcuts, a tiny synth for score sounds, and the
// `?shot=<name>&seed=<n>` mode that freezes a preset scene for
// screenshots. No network, no libraries, no build step.

import { PhysicsWorld } from './physics.js';
import {
  makeBlock, makeBall, makePlank, makeRope, makeWheel, makeCar,
  makeTower, makeBasket, removePart, partNearPoint,
} from './parts.js';
import { makeSeededRandom } from './rng.js';
import { layoutToolbar, toolbarButtonAt, drawToolbar, TOOLBAR_HEIGHT } from './toolbar.js';
import { GoalTracker, GOAL_DESCRIPTIONS } from './goals.js';
import {
  drawBackground, drawStaticBox, drawPart, drawConfetti, drawHud,
  drawBanner, drawSpawnGhost,
} from './render.js';
import { buildDefaultScene, buildShotScene, makeConfetti } from './shots.js';

const WORLD_WIDTH = 1280;
const WORLD_HEIGHT = 800;
const GROUND_Y = 700;
const STEP_SECONDS = 1 / 60;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = WORLD_WIDTH;
canvas.height = WORLD_HEIGHT;

const world = new PhysicsWorld(WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y);
const goals = new GoalTracker();
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

const state = {
  selectedTool: 'block',
  paused: false,
  mouse: { x: WORLD_WIDTH / 2, y: 300, down: false, inside: false },
  dragged: null,
  dragOffset: { x: 0, y: 0 },
  clouds: makeClouds(makeSeededRandom(seed)),
  confetti: [],
  time: 0,
  audio: null,
};

let scene = null;
if (shotName) {
  scene = buildShotScene(world, shotName, seed);
  goals.setMode(shotName === 'result' ? 'basket' : 'tower', scene.tower, scene.basket);
  if (shotName === 'result') {
    goals.score = 325;
    goals.baskets = 1;
    goals.message = 'Basket Shot — 1 / 3 sunk!  Tower toppled!';
    goals.showBanner('SWISH!  +100', 0, 999);
    state.confetti = makeConfetti(makeSeededRandom(seed), 980, 420, 70);
  }
  if (shotName === 'build') state.selectedTool = 'block';
  if (shotName === 'drive') state.selectedTool = 'car';
  stepScene(scene.steps);
  state.paused = true;
} else {
  const random = makeSeededRandom(seed);
  scene = buildDefaultScene(world, random);
  goals.setMode('tower', scene.tower, scene.basket);
}

/** Six soft clouds spread across the sky. */
function makeClouds(random) {
  const clouds = [];
  for (let i = 0; i < 6; i++) {
    clouds.push({
      x: random() * WORLD_WIDTH,
      y: 60 + random() * 160,
      speed: 4 + random() * 8,
    });
  }
  return clouds;
}

/** Run the simulation forward `count` fixed steps, driving cars. */
function stepScene(count) {
  for (let i = 0; i < count; i++) {
    spinCarWheels();
    world.step(STEP_SECONDS);
    updateConfetti(STEP_SECONDS);
    state.time += STEP_SECONDS;
  }
}

/** Spin every motor car's wheels by the distance they have rolled. */
function spinCarWheels() {
  for (const part of world.parts) {
    if (part.kind !== 'car') continue;
    for (const wheel of part.wheels) {
      const previousWheelX = part.lastWheelX ?? wheel.x;
      part.spin = (part.spin || 0) + (wheel.x - previousWheelX) / wheel.radius;
      part.lastWheelX = wheel.x;
    }
  }
}

/** Let confetti fall and tumble until it lands on the ground. */
function updateConfetti(dt) {
  for (const piece of state.confetti) {
    piece.vy += 260 * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.angle += piece.spin * dt;
    if (piece.y > GROUND_Y - 2) {
      piece.y = GROUND_Y - 2;
      piece.vy = 0;
      piece.vx = 0;
      piece.spin = 0;
    }
  }
}

/** A two-note blip when something scores; created lazily on first use. */
function playScoreSound() {
  try {
    if (!state.audio) {
      state.audio = new (window.AudioContext || window.webkitAudioContext)();
    }
    const audio = state.audio;
    if (audio.state === 'suspended') void audio.resume();
    [660, 880].forEach((frequency, i) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.12, audio.currentTime + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + i * 0.09 + 0.25);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(audio.currentTime + i * 0.09);
      oscillator.stop(audio.currentTime + i * 0.09 + 0.3);
    });
  } catch {
    // Sound is garnish: a browser without audio still plays the game.
  }
}

let lastScore = 0;

/** One frame: step the world (unless paused), score, draw everything. */
function frame() {
  if (!state.paused) {
    spinCarWheels();
    world.step(STEP_SECONDS);
    updateConfetti(STEP_SECONDS);
    state.time += STEP_SECONDS;
  }
  goals.update(world, state.time);
  if (goals.score > lastScore && !shotName) {
    playScoreSound();
    if (goals.mode === 'basket' && goals.banner) {
      state.confetti = makeConfetti(makeSeededRandom(Date.now() % 100000), 980, 420, 60);
    }
    lastScore = goals.score;
  }
  render(state.time);
  requestAnimationFrame(frame);
}

function render(now) {
  ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  drawBackground(ctx, WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y, state.clouds, now);
  for (const box of world.staticBoxes) drawStaticBox(ctx, box);
  for (const part of world.parts) drawPart(ctx, part);
  drawConfetti(ctx, state.confetti);
  drawHud(ctx, WORLD_WIDTH, 'TUMBLEWORKS', goals.message, goals.score, world.gravityOn, state.paused);
  drawBanner(ctx, WORLD_WIDTH, WORLD_HEIGHT, goals.banner);
  const layout = layoutToolbar(WORLD_WIDTH, WORLD_HEIGHT);
  drawToolbar(ctx, layout, state.selectedTool, goals.mode, world.gravityOn, state.paused);
  if (state.mouse.inside && state.mouse.y < WORLD_HEIGHT - TOOLBAR_HEIGHT && !state.dragged) {
    drawSpawnGhost(ctx, state.selectedTool, state.mouse.x, state.mouse.y);
  }
  // Hint line above the toolbar, so a first-time player knows the verbs.
  ctx.save();
  ctx.fillStyle = 'rgba(34, 34, 59, 0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Drag parts to move them  •  Click a toolbar tool, then click the yard to build  •  Click a car with the Car tool to start its motor  •  1–9 pick a tool',
    WORLD_WIDTH / 2,
    WORLD_HEIGHT - TOOLBAR_HEIGHT - 8,
  );
  ctx.restore();
}

/** Convert a pointer event to world coordinates (the canvas is scaled). */
function eventToWorld(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_HEIGHT,
  };
}

/** Spawn one part of the selected tool at a point. */
function spawnSelectedTool(x, y) {
  const tool = state.selectedTool;
  const colorIndex = Math.floor(Math.random() * 6);
  if (tool === 'block') makeBlock(world, x, y, 54, 34, 0, colorIndex);
  else if (tool === 'ball') makeBall(world, x, y, 20, colorIndex);
  else if (tool === 'plank') makePlank(world, x, y, 110, 0);
  else if (tool === 'wheel') makeWheel(world, x, y, 16);
  else if (tool === 'rope') makeRope(world, x, y - 45, 90, 6);
  else if (tool === 'car') makeCar(world, x, y);
  else if (tool === 'tower') makeTower(world, x, GROUND_Y, 4, 3);
  else if (tool === 'basket') makeBasket(world, x, GROUND_Y);
  else if (tool === 'eraser') {
    const part = partNearPoint(world, x, y, 40);
    if (part) removePart(world, part);
  }
}

/** Rebuild the starting yard and reset the goal tracker. */
function resetScene() {
  const random = makeSeededRandom(seed);
  const fresh = buildDefaultScene(world, random);
  scene = fresh;
  goals.setMode(goals.mode, fresh.tower, fresh.basket);
  goals.score = 0;
  lastScore = 0;
  state.confetti = [];
  state.paused = false;
}

/** Handle one toolbar button press. */
function pressToolbarButton(button) {
  const id = button.tool.id;
  if (button.group === 'goal') {
    goals.setMode(id.slice(5), scene.tower, scene.basket);
    return;
  }
  if (id === 'gravity') {
    world.gravityOn = !world.gravityOn;
    return;
  }
  if (id === 'pause') {
    state.paused = !state.paused;
    return;
  }
  if (id === 'reset') {
    resetScene();
    return;
  }
  if (id === 'clear') {
    world.clearParts();
    world.staticBoxes = world.staticBoxes.filter((b) => b.y >= GROUND_Y - 1);
    goals.setMode(goals.mode, null, null);
    return;
  }
  state.selectedTool = id;
}

canvas.addEventListener('pointerdown', (event) => {
  const point = eventToWorld(event);
  state.mouse.down = true;
  const layout = layoutToolbar(WORLD_WIDTH, WORLD_HEIGHT);
  const button = toolbarButtonAt(layout, point.x, point.y);
  if (button) {
    pressToolbarButton(button);
    return;
  }
  if (point.y >= WORLD_HEIGHT - TOOLBAR_HEIGHT) return;
  // Grab a nearby part to drag it; otherwise spawn the selected tool.
  const part = partNearPoint(world, point.x, point.y, 34);
  if (part && part.kind === 'car' && state.selectedTool === 'car') {
    // Clicking a car with the Car tool starts or stops its motor.
    part.drive = part.drive ? 0 : 1;
    return;
  }
  if (part && state.selectedTool !== 'eraser') {
    const centre = world.partCentre(part);
    state.dragged = part;
    state.dragOffset = { x: centre.x - point.x, y: centre.y - point.y };
  } else {
    spawnSelectedTool(point.x, point.y);
  }
});

canvas.addEventListener('pointermove', (event) => {
  const point = eventToWorld(event);
  state.mouse.x = point.x;
  state.mouse.y = point.y;
  state.mouse.inside = true;
  if (state.dragged) {
    const centre = world.partCentre(state.dragged);
    const dx = point.x + state.dragOffset.x - centre.x;
    const dy = point.y + state.dragOffset.y - centre.y;
    for (const p of state.dragged.particles) p.moveBy(dx, dy);
  }
});

canvas.addEventListener('pointerup', () => {
  state.mouse.down = false;
  state.dragged = null;
});

canvas.addEventListener('pointerleave', () => {
  state.mouse.inside = false;
  state.dragged = null;
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'g') world.gravityOn = !world.gravityOn;
  if (key === ' ') {
    state.paused = !state.paused;
    event.preventDefault();
  }
  if (key === 'r') resetScene();
  if (key >= '1' && key <= '9') {
    const tools = ['block', 'ball', 'plank', 'wheel', 'rope', 'car', 'tower', 'basket', 'eraser'];
    state.selectedTool = tools[Number(key) - 1];
  }
});

requestAnimationFrame(frame);
