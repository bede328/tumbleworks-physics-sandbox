// TumbleWorks — the physics engine.
//
// A small Verlet particle engine written for this game. Every solid is a
// handful of particles held together by distance constraints: a block is
// four corner particles plus its edges and diagonals, a plank is three
// particles on a line, a rope is a chain, a wheel is one round particle.
// Verlet integration makes stacks tumble and ropes swing without any
// solver more complicated than "pull every constraint back to its rest
// length a few times per step", which is exactly the feel a sandbox
// wants: structures hold until they should not, then they fall apart
// in a satisfying heap.

/** One point of mass. `previousX/Y` carry the velocity implicitly. */
export class Particle {
  constructor(x, y, radius, inverseMass) {
    this.x = x;
    this.y = y;
    this.previousX = x;
    this.previousY = y;
    this.radius = radius;
    this.inverseMass = inverseMass;
    this.pinned = false;
    // Particles joined by a constraint never collide with each other:
    // without this a wrecking ball (radius 34) would shove the rope
    // particle above it on every step and never swing.
    this.links = new Set();
  }

  /** Move this particle by a delta, dragging its history along with it. */
  moveBy(dx, dy) {
    this.x += dx;
    this.y += dy;
    this.previousX += dx;
    this.previousY += dy;
  }
}

/** A distance constraint: two particles that want to stay `rest` apart. */
export class DistanceConstraint {
  constructor(a, b, rest, stiffness) {
    this.a = a;
    this.b = b;
    this.rest = rest;
    this.stiffness = stiffness;
    a.links.add(b);
    b.links.add(a);
  }

  /** Pull both ends toward (or away from) the rest length, once. */
  relax() {
    const dx = this.b.x - this.a.x;
    const dy = this.b.y - this.a.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;
    const diff = ((dist - this.rest) / dist) * this.stiffness;
    const totalInverse = this.a.inverseMass + this.b.inverseMass;
    if (totalInverse === 0) return;
    const aShare = (this.a.inverseMass / totalInverse) * diff;
    const bShare = (this.b.inverseMass / totalInverse) * diff;
    if (!this.a.pinned) {
      this.a.x += dx * aShare;
      this.a.y += dy * aShare;
    }
    if (!this.b.pinned) {
      this.b.x -= dx * bShare;
      this.b.y -= dy * bShare;
    }
  }
}

/** An immovable axis-aligned box: ground slabs, platforms, basket walls. */
export class StaticBox {
  constructor(x, y, width, height, color) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.color = color;
  }
}

/**
 * The world: particles, constraints, static boxes, gravity, and one
 * fixed step of simulation. Bodies are grouped into `parts` (see
 * parts.js) so the renderer and the goals can talk about "a block"
 * instead of "four particles".
 */
export class PhysicsWorld {
  constructor(width, height, groundY) {
    this.width = width;
    this.height = height;
    this.groundY = groundY;
    this.gravity = 900;
    this.gravityOn = true;
    this.particles = [];
    this.constraints = [];
    this.staticBoxes = [];
    this.parts = [];
    this.airDrag = 0.995;
    this.groundFriction = 0.86;
  }

  addParticle(particle) {
    this.particles.push(particle);
    return particle;
  }

  addConstraint(constraint) {
    this.constraints.push(constraint);
    return constraint;
  }

  addStaticBox(box) {
    this.staticBoxes.push(box);
    return box;
  }

  addPart(part) {
    this.parts.push(part);
    return part;
  }

  /** Drop every dynamic part; statics (ground, platforms) stay. */
  clearParts() {
    this.particles = [];
    this.constraints = [];
    this.parts = [];
  }

  /** One fixed step of `dt` seconds: integrate, relax, collide. */
  step(dt) {
    // Substep: three smaller steps hold a stack together far better
    // than one big step, for the same total simulated time.
    const substeps = 3;
    const subDt = dt / substeps;
    for (let s = 0; s < substeps; s++) this.stepOnce(subDt);
  }

  /** One substep of the simulation. */
  stepOnce(dt) {
    const gravity = this.gravityOn ? this.gravity : 0;
    const accelStep = gravity * dt * dt;
    for (const p of this.particles) {
      if (p.pinned) continue;
      const vx = (p.x - p.previousX) * this.airDrag;
      const vy = (p.y - p.previousY) * this.airDrag;
      p.previousX = p.x;
      p.previousY = p.y;
      p.x += vx;
      p.y += vy + accelStep;
    }
    // Motor cars hold their speed: the drive sets the horizontal
    // velocity of every particle directly, so ground friction cannot
    // stall the car and a jump keeps its speed through the air.
    for (const part of this.parts) {
      if (part.kind !== 'car' || !part.drive) continue;
      const hold = part.drive * 300 * dt;
      for (const p of part.particles) {
        if (p.pinned) continue;
        p.previousX = p.x - hold;
      }
    }
    for (let i = 0; i < 12; i++) {
      // Alternate the relaxation direction each pass: a fixed order
      // biases the stack sideways, one iteration at a time.
      if (i % 2 === 0) {
        for (const c of this.constraints) c.relax();
      } else {
        for (let j = this.constraints.length - 1; j >= 0; j--) this.constraints[j].relax();
      }
    }
    this.collideParticles();
    this.collideEdges();
    this.collideStatics();
    this.collideBounds();
    this.sleepStillParticles();
  }

  /**
   * Freeze particles that are barely moving: a stack's slow jitter
   * accumulates into a lean otherwise, while anything a player can see
   * move is far faster than this threshold.
   */
  sleepStillParticles() {
    for (const p of this.particles) {
      if (p.pinned) continue;
      const vx = p.x - p.previousX;
      const vy = p.y - p.previousY;
      if (vx * vx + vy * vy < 0.03 * 0.03) {
        p.previousX = p.x;
        p.previousY = p.y;
      }
    }
  }

  /** Push overlapping round particles apart, heavier one moves less. */
  collideParticles() {
    const list = this.particles;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (a.links.has(b)) continue;
        if (a.inverseMass === 0 && b.inverseMass === 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy;
        if (distSq >= minDist * minDist || distSq === 0) continue;
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        const totalInverse = a.inverseMass + b.inverseMass;
        const aShare = (a.inverseMass / totalInverse) * push;
        const bShare = (b.inverseMass / totalInverse) * push;
        if (!a.pinned) {
          a.x -= dx * aShare;
          a.y -= dy * aShare;
        }
        if (!b.pinned) {
          b.x += dx * bShare;
          b.y += dy * bShare;
        }
        // Friction: scrub the tangential part of the relative velocity,
        // or a stack of blocks slides apart like ball bearings.
        const nx = dx / dist;
        const ny = dy / dist;
        const tx = -ny;
        const ty = nx;
        const relativeVx = (a.x - a.previousX) - (b.x - b.previousX);
        const relativeVy = (a.y - a.previousY) - (b.y - b.previousY);
        const tangential = relativeVx * tx + relativeVy * ty;
        const scrub = tangential * 0.45;
        if (!a.pinned) {
          a.previousX += tx * scrub * (a.inverseMass / totalInverse);
          a.previousY += ty * scrub * (a.inverseMass / totalInverse);
        }
        if (!b.pinned) {
          b.previousX -= tx * scrub * (b.inverseMass / totalInverse);
          b.previousY -= ty * scrub * (b.inverseMass / totalInverse);
        }
      }
    }
  }

  /**
   * Particle vs block edge: a block is a quad, and its corners alone are
   * point contacts a block above can slip between. Colliding every
   * foreign particle with the quad's four edges turns the top face into
   * a floor a stack can actually stand on. The push runs along the
   * edge's outward normal, so a particle that has sunk inside the quad
   * is pushed back out instead of through it.
   */
  collideEdges() {
    for (const part of this.parts) {
      if (part.kind !== 'block' && part.kind !== 'car') continue;
      const corners = part.particles.slice(0, 4);
      const centreX = (corners[0].x + corners[2].x) / 2;
      const centreY = (corners[0].y + corners[2].y) / 2;
      for (let e = 0; e < 4; e++) {
        const a = corners[e];
        const b = corners[(e + 1) % 4];
        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const len = Math.hypot(abx, aby);
        if (len === 0) continue;
        // Outward normal: perpendicular to the edge, pointing away
        // from the quad's centre.
        let nx = -aby / len;
        let ny = abx / len;
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        if ((midX - centreX) * nx + (midY - centreY) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        for (const p of this.particles) {
          if (part.particles.includes(p) || p.pinned) continue;
          // Signed distance from the particle to the edge line; only
          // particles whose projection falls on the segment count.
          const signed = (p.x - a.x) * nx + (p.y - a.y) * ny;
          if (signed >= p.radius || signed <= -p.radius) continue;
          const t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / (len * len);
          if (t < 0 || t > 1) continue;
          const push = p.radius - signed;
          const edgeInverse = (a.inverseMass + b.inverseMass) / 2;
          const totalInverse = p.inverseMass + edgeInverse;
          const particleShare = (p.inverseMass / totalInverse) * push;
          const edgeShare = (edgeInverse / totalInverse) * push;
          p.x += nx * particleShare;
          p.y += ny * particleShare;
          a.x -= nx * edgeShare * 0.5;
          a.y -= ny * edgeShare * 0.5;
          b.x -= nx * edgeShare * 0.5;
          b.y -= ny * edgeShare * 0.5;
          // Edge friction: scrub the particle's velocity along the edge,
          // or a block resting on another slides off like wet soap.
          const tx = abx / len;
          const ty = aby / len;
          const edgeVx = ((a.x - a.previousX) + (b.x - b.previousX)) / 2;
          const edgeVy = ((a.y - a.previousY) + (b.y - b.previousY)) / 2;
          const relativeAlong = ((p.x - p.previousX) - edgeVx) * tx +
            ((p.y - p.previousY) - edgeVy) * ty;
          const scrub = relativeAlong * 0.5;
          p.previousX += tx * scrub;
          p.previousY += ty * scrub;
        }
      }
    }
  }

  /** Keep particles out of every static box, with a little friction. */
  collideStatics() {
    for (const p of this.particles) {
      if (p.pinned) continue;
      for (const box of this.staticBoxes) {
        const closestX = Math.max(box.x, Math.min(p.x, box.x + box.width));
        const closestY = Math.max(box.y, Math.min(p.y, box.y + box.height));
        const dx = p.x - closestX;
        const dy = p.y - closestY;
        const distSq = dx * dx + dy * dy;
        if (distSq >= p.radius * p.radius) continue;
        if (distSq === 0) {
          // Particle centre is inside the box: push it out the top.
          p.y = box.y - p.radius;
          continue;
        }
        const dist = Math.sqrt(distSq);
        const push = (p.radius - dist) / dist;
        p.x += dx * push;
        p.y += dy * push;
        if (dy < 0) this.applyGroundFriction(p);
      }
    }
  }

  /** Floor, ceiling and side walls of the world. */
  collideBounds() {
    for (const p of this.particles) {
      if (p.pinned) continue;
      if (p.y + p.radius > this.groundY) {
        p.y = this.groundY - p.radius;
        this.applyGroundFriction(p);
      }
      if (p.y - p.radius < 0) p.y = p.radius;
      if (p.x - p.radius < 0) p.x = p.radius;
      if (p.x + p.radius > this.width) p.x = this.width - p.radius;
    }
  }

  /** Scrub horizontal velocity, the way a floor does to a sliding block. */
  applyGroundFriction(particle) {
    const vx = particle.x - particle.previousX;
    particle.previousX = particle.x - vx * this.groundFriction;
  }

  /** Centre of a part, averaged over its particles. */
  partCentre(part) {
    let x = 0;
    let y = 0;
    for (const p of part.particles) {
      x += p.x;
      y += p.y;
    }
    const n = Math.max(1, part.particles.length);
    return { x: x / n, y: y / n };
  }
}
