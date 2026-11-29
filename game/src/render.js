// TumbleWorks — rendering.
//
// Everything the player sees: sky, hills, ground, the parts themselves,
// the basket, the HUD (title, goal line, score), banners, and the ghost
// preview of the part about to be spawned. Materials are drawn to look
// like they weigh something — wood grain on planks, a gloss spot on
// balls, spokes on wheels — because a sandbox reads through its
// textures, not its menus.

import { TOOLBAR_HEIGHT } from './toolbar.js';

/** Precompute the sky gradient once per canvas size. */
export function makeSkyGradient(ctx, height) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#7ec8f7');
  gradient.addColorStop(0.55, '#bfe6fb');
  gradient.addColorStop(1, '#ffe9b8');
  return gradient;
}

/** Draw the sky, sun, drifting clouds and far hills. */
export function drawBackground(ctx, width, height, groundY, clouds, time) {
  ctx.save();
  ctx.fillStyle = makeSkyGradient(ctx, height);
  ctx.fillRect(0, 0, width, height);
  // Sun with a soft halo.
  const sunX = width - 130;
  const sunY = 92;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 90);
  halo.addColorStop(0, 'rgba(255, 236, 160, 0.95)');
  halo.addColorStop(1, 'rgba(255, 236, 160, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 90, sunY - 90, 180, 180);
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#ffdf6b';
  ctx.fill();
  // Clouds drift slowly across the sky.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (const cloud of clouds) {
    const cx = ((cloud.x + time * cloud.speed) % (width + 260)) - 130;
    ctx.beginPath();
    ctx.ellipse(cx, cloud.y, 52, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cloud.y + 6, 36, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 36, cloud.y + 7, 30, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far hills.
  ctx.fillStyle = '#8fce8f';
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.quadraticCurveTo(width * 0.22, groundY - 120, width * 0.48, groundY);
  ctx.quadraticCurveTo(width * 0.72, groundY - 90, width, groundY - 20);
  ctx.lineTo(width, groundY);
  ctx.closePath();
  ctx.fill();
  // Ground: grass strip over dirt.
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(0, groundY, width, height - groundY - TOOLBAR_HEIGHT);
  ctx.fillStyle = '#58a34a';
  ctx.fillRect(0, groundY, width, 14);
  ctx.fillStyle = '#4c8f3f';
  for (let x = 8; x < width; x += 26) {
    ctx.fillRect(x, groundY, 4, 8);
  }
  ctx.restore();
}

/** Draw a static box (platform, basket wall) with a bevelled face. */
export function drawStaticBox(ctx, box) {
  ctx.save();
  ctx.fillStyle = box.color;
  ctx.fillRect(box.x, box.y, box.width, box.height);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(box.x, box.y, box.width, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(box.x, box.y + box.height - 3, box.width, 3);
  ctx.restore();
}

/** Draw one part, by kind, from its particles. */
export function drawPart(ctx, part) {
  ctx.save();
  if (part.kind === 'block' || part.kind === 'car') {
    drawQuadPart(ctx, part);
  } else if (part.kind === 'ball') {
    drawBallPart(ctx, part);
  } else if (part.kind === 'plank') {
    drawPlankPart(ctx, part);
  } else if (part.kind === 'rope') {
    drawRopePart(ctx, part);
  } else if (part.kind === 'wheel') {
    drawWheelPart(ctx, part, part.particles[0]);
  } else if (part.kind === 'basket') {
    for (const box of part.boxes) drawStaticBox(ctx, box);
  }
  ctx.restore();
}

/** A quad part (block, car chassis): polygon through its corner particles. */
export function drawQuadPart(ctx, part) {
  const pts = part.particles.slice(0, 4);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = part.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke();
  // Inner panel line, so a stack reads as separate blocks.
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (part.kind === 'car') {
    drawCarDetails(ctx, part);
  }
}

/** Cabin window and wheels for the motor car. */
export function drawCarDetails(ctx, car) {
  const pts = car.particles.slice(0, 4);
  const cx = (pts[0].x + pts[2].x) / 2;
  const cy = (pts[0].y + pts[2].y) / 2;
  ctx.fillStyle = '#bfe6fb';
  ctx.beginPath();
  ctx.roundRect(cx - 16, cy - 8, 30, 12, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (const wheel of car.wheels) {
    drawWheelPart(ctx, car, wheel);
  }
}

/** A ball: filled circle, gloss spot, dark rim. */
export function drawBallPart(ctx, part) {
  const p = part.particles[0];
  ctx.beginPath();
  ctx.arc(p.x, p.y, part.radius, 0, Math.PI * 2);
  ctx.fillStyle = part.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x - part.radius * 0.3, p.y - part.radius * 0.35, part.radius * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();
}

/** A plank: a thick wooden line with grain strokes. */
export function drawPlankPart(ctx, part) {
  const a = part.particles[0];
  const b = part.particles[part.particles.length - 1];
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#b08954';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(90, 55, 20, 0.5)';
  ctx.stroke();
}

/** A rope: a sagging brown polyline through its particles. */
export function drawRopePart(ctx, part) {
  ctx.beginPath();
  ctx.moveTo(part.particles[0].x, part.particles[0].y);
  for (let i = 1; i < part.particles.length; i++) {
    ctx.lineTo(part.particles[i].x, part.particles[i].y);
  }
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6b4f2a';
  ctx.stroke();
}

/** A wheel: dark tyre, light hub, spokes that show the roll. */
export function drawWheelPart(ctx, part, wheelParticle) {
  const angle = part.spin || 0;
  ctx.beginPath();
  ctx.arc(wheelParticle.x, wheelParticle.y, wheelParticle.radius, 0, Math.PI * 2);
  ctx.fillStyle = '#2b2d42';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI * 2) / 3;
    ctx.moveTo(wheelParticle.x, wheelParticle.y);
    ctx.lineTo(
      wheelParticle.x + Math.cos(a) * (wheelParticle.radius - 3),
      wheelParticle.y + Math.sin(a) * (wheelParticle.radius - 3),
    );
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#f4f1ea';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(wheelParticle.x, wheelParticle.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
}

/** Confetti pieces: tiny coloured rectangles tumbling through the air. */
export function drawConfetti(ctx, pieces) {
  ctx.save();
  for (const piece of pieces) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.angle);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
  ctx.restore();
}

/** The top HUD: title left, goal line centre, score right. */
export function drawHud(ctx, width, title, goalLine, score, gravityOn, paused) {
  ctx.save();
  ctx.fillStyle = 'rgba(34, 34, 59, 0.85)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 330, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 26, 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('physics sandbox', 228, 37);
  ctx.font = 'bold 15px system-ui, sans-serif';
  const goalWidth = ctx.measureText(goalLine).width + 32;
  ctx.fillStyle = 'rgba(34, 34, 59, 0.85)';
  ctx.beginPath();
  ctx.roundRect((width - goalWidth) / 2, 12, goalWidth, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(goalLine, width / 2, 36);
  ctx.fillStyle = 'rgba(34, 34, 59, 0.85)';
  ctx.beginPath();
  ctx.roundRect(width - 172, 12, 160, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${score}`, width - 26, 36);
  ctx.textAlign = 'left';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const status = `${gravityOn ? 'Gravity ON' : 'Gravity OFF'}  •  ${paused ? 'PAUSED' : 'Running'}  •  G gravity · Space pause · R reset`;
  ctx.fillText(status, 14, 74);
  ctx.restore();
}

/** A big centre banner, e.g. "TOWER TOPPLED!". */
export function drawBanner(ctx, width, height, text) {
  if (!text) return;
  ctx.save();
  ctx.font = 'bold 44px system-ui, sans-serif';
  const textWidth = ctx.measureText(text).width + 48;
  ctx.fillStyle = 'rgba(34, 34, 59, 0.88)';
  ctx.beginPath();
  ctx.roundRect((width - textWidth) / 2, height / 2 - 90, textWidth, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 - 57);
  ctx.restore();
}

/** Ghost outline of the part the cursor is about to spawn. */
export function drawSpawnGhost(ctx, toolId, x, y) {
  if (!toolId || toolId === 'eraser') return;
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#22223b';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  if (toolId === 'block') ctx.strokeRect(x - 27, y - 17, 54, 34);
  if (toolId === 'ball') {
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (toolId === 'plank') {
    ctx.beginPath();
    ctx.moveTo(x - 55, y);
    ctx.lineTo(x + 55, y);
    ctx.stroke();
  }
  if (toolId === 'wheel') {
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (toolId === 'rope') {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 90);
    ctx.stroke();
  }
  if (toolId === 'car') ctx.strokeRect(x - 42, y - 26, 84, 52);
  if (toolId === 'tower') ctx.strokeRect(x - 85, y - 110, 170, 110);
  if (toolId === 'basket') ctx.strokeRect(x - 54, y - 56, 108, 56);
  ctx.restore();
}
