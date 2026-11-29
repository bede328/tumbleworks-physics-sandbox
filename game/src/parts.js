// TumbleWorks — part factories.
//
// A "part" is what the player spawns, drags and deletes: a block, a ball,
// a plank, a rope, a wheel, a little motor car, a tower, a basket. Each
// factory builds its particles and constraints in the physics world and
// returns a part record the renderer and the goals understand. Nothing
// here knows about the screen; it only knows about the world.

import { Particle, DistanceConstraint, StaticBox } from './physics.js';

const BLOCK_COLORS = ['#e4572e', '#f2a541', '#2e86ab', '#23a094', '#7d5ba6', '#c44569'];
const BALL_COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ff8fa3'];

let nextPartId = 1;

function newPart(kind, particles, constraints, extra) {
  const part = { id: nextPartId++, kind, particles, constraints, ...extra };
  return part;
}

function cornerParticles(world, cx, cy, halfW, halfH, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const offsets = [
    [-halfW, -halfH],
    [halfW, -halfH],
    [halfW, halfH],
    [-halfW, halfH],
  ];
  return offsets.map(([ox, oy]) => {
    const x = cx + ox * cos - oy * sin;
    const y = cy + ox * sin + oy * cos;
    return world.addParticle(new Particle(x, y, 4, 1));
  });
}

function linkQuad(world, corners) {
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3],
  ];
  return edges.map(([i, j]) => {
    const a = corners[i];
    const b = corners[j];
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    return world.addConstraint(new DistanceConstraint(a, b, rest, 1));
  });
}

/** A solid coloured block that stacks, tumbles and can be knocked over. */
export function makeBlock(world, cx, cy, width, height, angle, colorIndex) {
  const corners = cornerParticles(world, cx, cy, width / 2, height / 2, angle || 0);
  const constraints = linkQuad(world, corners);
  const color = BLOCK_COLORS[(colorIndex ?? 0) % BLOCK_COLORS.length];
  const part = newPart('block', corners, constraints, {
    width, height, color, angle: angle || 0,
  });
  world.addPart(part);
  return part;
}

/** A bouncy ball: one round particle, nothing to hold together. */
export function makeBall(world, cx, cy, radius, colorIndex) {
  const particle = world.addParticle(new Particle(cx, cy, radius, 1));
  const color = BALL_COLORS[(colorIndex ?? 0) % BALL_COLORS.length];
  const part = newPart('ball', [particle], [], { radius, color, scored: false });
  world.addPart(part);
  return part;
}

/** A wooden plank: three particles on a line, stiff enough to bridge gaps. */
export function makePlank(world, cx, cy, length, angle) {
  const cos = Math.cos(angle || 0);
  const sin = Math.sin(angle || 0);
  const points = [-0.5, 0, 0.5].map((t) => ({
    x: cx + t * length * cos,
    y: cy + t * length * sin,
  }));
  const particles = points.map((pt) => world.addParticle(new Particle(pt.x, pt.y, 4, 1)));
  const constraints = [0, 1].map((i) => {
    const a = particles[i];
    const b = particles[i + 1];
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    return world.addConstraint(new DistanceConstraint(a, b, rest, 0.95));
  });
  const part = newPart('plank', particles, constraints, { length, angle: angle || 0 });
  world.addPart(part);
  return part;
}

/** A rope: a chain of light particles, pinned at its top end. */
export function makeRope(world, cx, cy, length, segments) {
  const particles = [];
  const step = length / segments;
  for (let i = 0; i <= segments; i++) {
    const p = world.addParticle(new Particle(cx, cy + i * step, 3, 1));
    if (i === 0) p.pinned = true;
    particles.push(p);
  }
  const constraints = [];
  for (let i = 0; i < segments; i++) {
    constraints.push(world.addConstraint(
      new DistanceConstraint(particles[i], particles[i + 1], step, 1),
    ));
  }
  const part = newPart('rope', particles, constraints, { length });
  world.addPart(part);
  return part;
}

/** A wheel: one round particle that remembers how far it has rolled. */
export function makeWheel(world, cx, cy, radius) {
  const particle = world.addParticle(new Particle(cx, cy, radius, 1));
  const part = newPart('wheel', [particle], [], { radius, spin: 0, spinX: cx });
  world.addPart(part);
  return part;
}

/**
 * A little motor car: a block chassis on two wheels, held by axle
 * constraints. `drive` is -1, 0 or 1; the main loop pushes the car
 * along while it is set.
 */
export function makeCar(world, cx, cy) {
  const chassis = cornerParticles(world, cx, cy - 14, 42, 12, 0);
  const chassisConstraints = linkQuad(world, chassis);
  const wheelRadius = 15;
  const wheelL = world.addParticle(new Particle(cx - 26, cy + 12, wheelRadius, 1));
  const wheelR = world.addParticle(new Particle(cx + 26, cy + 12, wheelRadius, 1));
  const axles = [wheelL, wheelR].map((wheel, i) => {
    const anchor = chassis[i === 0 ? 3 : 2];
    const rest = Math.hypot(wheel.x - anchor.x, wheel.y - anchor.y);
    return world.addConstraint(new DistanceConstraint(anchor, wheel, rest, 0.8));
  });
  const particles = [...chassis, wheelL, wheelR];
  const constraints = [...chassisConstraints, ...axles];
  const part = newPart('car', particles, constraints, {
    width: 84, height: 24, color: '#e4572e', angle: 0,
    wheels: [wheelL, wheelR], wheelRadius, drive: 1, spin: 0,
  });
  world.addPart(part);
  return part;
}

/** A tower of stacked blocks on a wooden platform, ready to be toppled. */
export function makeTower(world, baseX, groundY, rows, cols) {
  const blockW = 54;
  const blockH = 34;
  const blocks = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // 10 px gaps: corner particles (radius 4) of neighbouring blocks
      // must not overlap, or the stack explodes on its own. Blocks rest
      // on the platform's top (groundY - 12), never inside the platform.
      const x = baseX + (col - (cols - 1) / 2) * (blockW + 10);
      const y = groundY - 12 - blockH / 2 - row * (blockH + 10);
      blocks.push(makeBlock(world, x, y, blockW, blockH, 0, (row + col) % BLOCK_COLORS.length));
    }
  }
  const platform = world.addStaticBox(new StaticBox(
    baseX - (cols * (blockW + 10)) / 2 - 8, groundY - 12, cols * (blockW + 10) + 16, 12, '#8a5a33',
  ));
  return { blocks, platform, baseX, groundY, blockW, blockH };
}

/**
 * A basket: two static walls and a floor forming a U, plus a sensor
 * rectangle the goals watch for balls dropping in.
 */
export function makeBasket(world, cx, floorY) {
  const wallH = 56;
  const halfW = 46;
  const color = '#2e86ab';
  const left = world.addStaticBox(new StaticBox(cx - halfW - 8, floorY - wallH, 8, wallH, color));
  const right = world.addStaticBox(new StaticBox(cx + halfW, floorY - wallH, 8, wallH, color));
  const floor = world.addStaticBox(new StaticBox(cx - halfW - 8, floorY - 8, halfW * 2 + 16, 8, color));
  const sensor = { x: cx - halfW, y: floorY - wallH, width: halfW * 2, height: wallH };
  const part = newPart('basket', [], [], { cx, floorY, sensor, boxes: [left, right, floor] });
  world.addPart(part);
  return part;
}

/** Remove a part and every particle/constraint that belongs to it. */
export function removePart(world, part) {
  world.particles = world.particles.filter((p) => !part.particles.includes(p));
  world.constraints = world.constraints.filter((c) => !part.constraints.includes(c));
  world.parts = world.parts.filter((p) => p !== part);
}

/** Find the part whose nearest particle is within `maxDist` of a point. */
export function partNearPoint(world, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const part of world.parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = part;
      }
    }
  }
  return best;
}
