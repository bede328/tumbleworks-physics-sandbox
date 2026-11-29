// TumbleWorks — goals and scoring.
//
// Free play is the sandbox; the two goal modes give it a point.
// Topple Tower: knock the tower's blocks off their platform. Basket
// Shot: drop a ball into the basket. Either way the score, the message
// line and the win banner are what the player (and the screenshot)
// reads back.

export const GOAL_DESCRIPTIONS = {
  free: 'Free Play — build anything, break everything.',
  tower: 'Topple Tower — knock 6 blocks off the platform!',
  basket: 'Basket Shot — drop a ball into the basket!',
};

const TOWER_TARGET = 6;
const BASKET_TARGET = 3;

/** Tracks one goal mode against the live world. */
export class GoalTracker {
  constructor() {
    this.mode = 'tower';
    this.score = 0;
    this.towerDown = 0;
    this.baskets = 0;
    this.message = GOAL_DESCRIPTIONS.tower;
    this.banner = '';
    this.bannerUntil = 0;
    this.tower = null;
    this.basket = null;
    this.countedBlocks = new Set();
  }

  setMode(mode, tower, basket) {
    this.mode = mode;
    this.tower = tower || null;
    this.basket = basket || null;
    this.towerDown = 0;
    this.baskets = 0;
    this.countedBlocks.clear();
    this.message = GOAL_DESCRIPTIONS[mode];
    this.banner = '';
  }

  /** Show a big centre-screen banner for `seconds` seconds. */
  showBanner(text, now, seconds) {
    this.banner = text;
    this.bannerUntil = now + seconds;
  }

  /** Re-score the world once per frame; called from the main loop. */
  update(world, now) {
    if (this.mode === 'tower') this.scoreTower(world, now);
    if (this.mode === 'basket') this.scoreBasket(world, now);
    if (now > this.bannerUntil) this.banner = '';
  }

  /** A tower block counts once it has left the platform's footprint. */
  scoreTower(world, now) {
    if (!this.tower) return;
    const { platform, blocks } = this.tower;
    const leftEdge = platform.x - 10;
    const rightEdge = platform.x + platform.width + 10;
    for (const block of blocks) {
      if (this.countedBlocks.has(block.id)) continue;
      const centre = world.partCentre(block);
      const offPlatform = centre.x < leftEdge || centre.x > rightEdge ||
        centre.y > platform.y + 60;
      if (offPlatform) {
        this.countedBlocks.add(block.id);
        this.towerDown += 1;
        this.score += 25;
        this.message = `Topple Tower — ${this.towerDown} / ${TOWER_TARGET} blocks down!`;
        if (this.towerDown >= TOWER_TARGET) {
          this.message = 'TOWER TOPPLED! Build another one!';
          this.showBanner('TOWER TOPPLED!  +150', now, 3);
          this.score += 150;
          this.towerDown = 0;
          // Counted blocks stay counted: the same heap must not pay twice.
        }
      }
    }
  }

  /** A ball scores once when its centre enters the basket's sensor. */
  scoreBasket(world, now) {
    if (!this.basket) return;
    const sensor = this.basket.sensor;
    for (const part of world.parts) {
      if (part.kind !== 'ball' || part.scored) continue;
      const centre = world.partCentre(part);
      const inside = centre.x >= sensor.x && centre.x <= sensor.x + sensor.width &&
        centre.y >= sensor.y && centre.y <= sensor.y + sensor.height;
      if (inside) {
        part.scored = true;
        this.baskets += 1;
        this.score += 100;
        this.message = `Basket Shot — ${this.baskets} / ${BASKET_TARGET} sunk!`;
        this.showBanner('SWISH!  +100', now, 2);
        if (this.baskets >= BASKET_TARGET) {
          this.message = 'HAT-TRICK! You cleared the basket goal!';
          this.showBanner('HAT-TRICK!', now, 3);
          this.score += 200;
          this.baskets = 0;
          for (const ball of world.parts) {
            if (ball.kind === 'ball') ball.scored = false;
          }
        }
      }
    }
  }
}
