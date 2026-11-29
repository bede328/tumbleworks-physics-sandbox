// TumbleWorks — the build toolbar.
//
// The strip along the bottom of the screen: spawn tools on the left
// (block, ball, plank, wheel, rope, car, tower, basket), world controls
// on the right (gravity, pause, reset, clear), and the goal picker in
// the middle. Layout is computed from the canvas size so the same code
// draws the toolbar at any window size; hit-testing answers "which
// button, if any, is under this point".

export const SPAWN_TOOLS = [
  { id: 'block', label: 'Block', color: '#e4572e', hint: 'Click to drop a block' },
  { id: 'ball', label: 'Ball', color: '#ffd166', hint: 'Click to drop a ball' },
  { id: 'plank', label: 'Plank', color: '#b08954', hint: 'Click to lay a plank' },
  { id: 'wheel', label: 'Wheel', color: '#3a3a3a', hint: 'Click to drop a wheel' },
  { id: 'rope', label: 'Rope', color: '#7d5ba6', hint: 'Click to hang a rope' },
  { id: 'car', label: 'Car', color: '#ef476f', hint: 'Click to spawn a motor car' },
  { id: 'tower', label: 'Tower', color: '#2e86ab', hint: 'Click to raise a tower' },
  { id: 'basket', label: 'Basket', color: '#06d6a0', hint: 'Click to place a basket' },
  { id: 'eraser', label: 'Erase', color: '#8d99ae', hint: 'Click a part to remove it' },
];

export const CONTROL_TOOLS = [
  { id: 'gravity', label: 'Gravity', color: '#118ab2', hint: 'Toggle gravity on / off' },
  { id: 'pause', label: 'Pause', color: '#f2a541', hint: 'Freeze the simulation' },
  { id: 'reset', label: 'Reset', color: '#23a094', hint: 'Rebuild the starting scene' },
  { id: 'clear', label: 'Clear', color: '#c44569', hint: 'Remove every part' },
];

export const GOAL_MODES = [
  { id: 'free', label: 'Free' },
  { id: 'tower', label: 'Topple' },
  { id: 'basket', label: 'Basket' },
];

export const TOOLBAR_HEIGHT = 64;

/**
 * Lay the toolbar out for a canvas of `width` x `height`. Returns the
 * bar rectangle plus one rectangle per button, each tagged with its tool.
 */
export function layoutToolbar(width, height) {
  const bar = { x: 0, y: height - TOOLBAR_HEIGHT, width, height: TOOLBAR_HEIGHT };
  const buttons = [];
  const buttonWidth = 66;
  const goalWidth = 74;
  const buttonHeight = 46;
  const gap = 6;
  let x = 12;
  const y = bar.y + 9;
  for (const tool of SPAWN_TOOLS) {
    buttons.push({ tool, x, y, width: buttonWidth, height: buttonHeight, group: 'spawn' });
    x += buttonWidth + gap;
  }
  x += 10;
  for (const mode of GOAL_MODES) {
    buttons.push({ tool: { id: `goal:${mode.id}`, label: mode.label, color: '#2e86ab', hint: `Goal: ${mode.label}` }, x, y, width: goalWidth, height: buttonHeight, group: 'goal' });
    x += goalWidth + gap;
  }
  x = width - 12;
  for (let i = CONTROL_TOOLS.length - 1; i >= 0; i--) {
    const tool = CONTROL_TOOLS[i];
    x -= buttonWidth;
    buttons.push({ tool, x, y, width: buttonWidth, height: buttonHeight, group: 'control' });
    x -= gap;
  }
  return { bar, buttons };
}

/** Which toolbar button, if any, contains the point (x, y). */
export function toolbarButtonAt(layout, x, y) {
  for (const button of layout.buttons) {
    if (x >= button.x && x <= button.x + button.width &&
        y >= button.y && y <= button.y + button.height) {
      return button;
    }
  }
  return null;
}

/** Draw one toolbar button: colour chip on top, label centred below. */
export function drawToolbarButton(ctx, button, selected, active) {
  const { x, y, width, height } = button;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 9);
  ctx.fillStyle = selected ? '#ffffff' : (active ? '#ffe8a3' : '#f4f1ea');
  ctx.fill();
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.strokeStyle = selected ? button.tool.color : '#b9b2a4';
  ctx.stroke();
  // Colour chip: a small swatch of the tool's own colour.
  ctx.beginPath();
  ctx.roundRect(x + (width - 18) / 2, y + 6, 18, 11, 3);
  ctx.fillStyle = button.tool.color;
  ctx.fill();
  ctx.fillStyle = '#22223b';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(button.tool.label, x + width / 2, y + height - 13);
  ctx.restore();
}

/** Draw the whole toolbar bar and its buttons. */
export function drawToolbar(ctx, layout, selectedToolId, goalMode, gravityOn, paused) {
  const { bar } = layout;
  ctx.save();
  ctx.fillStyle = 'rgba(34, 34, 59, 0.92)';
  ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(bar.x, bar.y, bar.width, 2);
  for (const button of layout.buttons) {
    let selected = button.tool.id === selectedToolId;
    let active = false;
    if (button.tool.id === 'gravity') active = gravityOn;
    if (button.tool.id === 'pause') active = paused;
    if (button.group === 'goal') selected = button.tool.id === `goal:${goalMode}`;
    drawToolbarButton(ctx, button, selected, active);
  }
  ctx.restore();
}
