// TumbleWorks — preset scenes for screenshots.
//
// `?shot=<name>&seed=<n>` builds one fixed scene and steps it a fixed
// number of frames before the first paint, so every screenshot is a
// real render of the game's own code and is identical on every run.
// The four scenes match the four screenshots the bounty asks for:
// built parts in motion, a structure mid-collapse, the toolbar, and a
// visible result of the player's construction.

import { makeSeededRandom } from './rng.js';
import {
  makeBlock, makeBall, makePlank, makeRope, makeCar, makeTower, makeBasket,
} from './parts.js';
import { StaticBox } from './physics.js';

const WORLD_WIDTH = 1280;
const GROUND_Y = 700;

/** Build the default free-play yard: tower, basket, ramp and loose parts. */
export function buildDefaultScene(world, random) {
  world.clearParts();
  world.staticBoxes = [];
  world.addStaticBox(new StaticBox(0, GROUND_Y, WORLD_WIDTH, 6, '#7a4a21'));
  const tower = makeTower(world, 420, GROUND_Y, 4, 3);
  makeBasket(world, 1010, GROUND_Y);
  // A ramp for the car: two tilted planks leaning on a block stack.
  makeBlock(world, 180, GROUND_Y - 17, 54, 34, 0, 2);
  makeBlock(world, 180, GROUND_Y - 51, 54, 34, 0, 3);
  makePlank(world, 260, GROUND_Y - 60, 130, -0.42);
  const parkedCar = makeCar(world, 120, GROUND_Y - 60);
  parkedCar.drive = 0; // Parked: click it with the Car tool to start its motor.
  // Loose parts scattered for the player to grab.
  makeBall(world, 640, GROUND_Y - 60, 20, 0);
  makeBall(world, 700, GROUND_Y - 40, 16, 2);
  makeBlock(world, 760, GROUND_Y - 17, 54, 34, 0.2, 4);
  makePlank(world, 880, GROUND_Y - 10, 110, 0.1);
  return { tower, basket: world.parts.find((p) => p.kind === 'basket') };
}

/**
 * Build one named shot scene. Returns the scene plus how many fixed
 * steps to run before the first paint, and whether the car should drive.
 */
export function buildShotScene(world, name, seed) {
  const random = makeSeededRandom(seed || 1);
  world.clearParts();
  world.staticBoxes = [];
  world.addStaticBox(new StaticBox(0, GROUND_Y, WORLD_WIDTH, 6, '#7a4a21'));
  let tower = null;
  let basket = null;
  let steps = 0;
  let driveCars = false;

  if (name === 'collapse') {
    // A tall tower with a wrecking ball swinging in from the left:
    // photographed as the ball smashes into the tower's flank.
    tower = makeTower(world, 640, GROUND_Y, 5, 3);
    const rope = makeRope(world, 640, 200, 450, 3);
    const ballParticle = rope.particles[rope.particles.length - 1];
    ballParticle.radius = 34;
    const ball = { id: 9001, kind: 'ball', particles: [ballParticle], constraints: [], radius: 34, color: '#2b2d42', scored: false };
    world.parts.push(ball);
    // Hang the rope out to the left, ball already swinging right.
    const ropePoints = [[640, 200], [520, 240], [400, 280], [280, 320]];
    rope.particles.forEach((particle, i) => {
      particle.x = ropePoints[i][0];
      particle.y = ropePoints[i][1];
      particle.previousX = ropePoints[i][0];
      particle.previousY = ropePoints[i][1];
    });
    ballParticle.previousX = 280 - 480 / 180;
    makeBlock(world, 900, GROUND_Y - 17, 54, 34, 0.3, 1);
    makeBall(world, 980, GROUND_Y - 40, 18, 3);
    steps = 135;
  } else if (name === 'drive') {
    // The motor car launches off a cliff edge: caught mid-flight over
    // the gap, tower and basket waiting on the far platform.
    world.addStaticBox(new StaticBox(80, 560, 420, 140, '#8a5a33'));
    world.addStaticBox(new StaticBox(700, 640, 500, 60, '#8a5a33'));
    const car = makeCar(world, 200, 538);
    car.drive = 1;
    tower = makeTower(world, 900, 640, 3, 3);
    basket = makeBasket(world, 1120, 640);
    driveCars = true;
    steps = 80;
  } else if (name === 'build') {
    // A plank bridge spanning two block stacks, a ball resting on it,
    // the car waiting at the left — a build in progress.
    makeBlock(world, 480, GROUND_Y - 17, 54, 34, 0, 0);
    makeBlock(world, 480, GROUND_Y - 61, 54, 34, 0, 1);
    makeBlock(world, 480, GROUND_Y - 105, 54, 34, 0, 2);
    makeBlock(world, 800, GROUND_Y - 17, 54, 34, 0, 3);
    makeBlock(world, 800, GROUND_Y - 61, 54, 34, 0, 4);
    makeBlock(world, 800, GROUND_Y - 105, 54, 34, 0, 5);
    makePlank(world, 640, GROUND_Y - 132, 300, 0);
    makePlank(world, 640, GROUND_Y - 148, 170, 0.05);
    makeBall(world, 640, GROUND_Y - 175, 18, 1);
    makeCar(world, 170, GROUND_Y - 40);
    steps = 18;
  } else if (name === 'result') {
    // The payoff: a ball sunk in the basket, confetti in the air, the
    // tower toppled beside it, score already on the board.
    tower = makeTower(world, 380, GROUND_Y, 4, 3);
    // Tip the tower over by shoving its top blocks sideways.
    for (let i = 0; i < tower.blocks.length; i++) {
      const block = tower.blocks[i];
      const row = Math.floor(i / 3);
      if (row >= 2) {
        for (const p of block.particles) {
          p.x += 60 + row * 25;
          p.previousX = p.x - 150 / 180;
        }
      }
    }
    basket = makeBasket(world, 980, GROUND_Y);
    makeBall(world, 980, GROUND_Y - 30, 20, 0).scored = true;
    makeBall(world, 860, GROUND_Y - 40, 16, 2);
    makeCar(world, 180, GROUND_Y - 40);
    steps = 48;
  } else {
    // Unknown shot name: fall back to the default yard.
    const scene = buildDefaultScene(world, random);
    tower = scene.tower;
    basket = scene.basket;
    steps = 30;
  }

  return {
    tower,
    basket: basket || world.parts.find((p) => p.kind === 'basket') || null,
    steps,
    driveCars,
  };
}

/** Seed confetti pieces above a point, for the result shot's celebration. */
export function makeConfetti(random, cx, cy, count) {
  const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#7d5ba6'];
  const pieces = [];
  for (let i = 0; i < count; i++) {
    pieces.push({
      x: cx + (random() - 0.5) * 320,
      y: cy - random() * 160,
      vx: (random() - 0.5) * 120,
      vy: 40 + random() * 90,
      angle: random() * Math.PI * 2,
      spin: (random() - 0.5) * 8,
      color: colors[i % colors.length],
    });
  }
  return pieces;
}
