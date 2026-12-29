/**
 * Geyser Bobbin (G1543) — Pressure Vignette & Floating Feedback Popups Renderer
 */

import { PRESSURE_ZONES, STAGE } from '../core/constants.js';
import { PALETTE } from './renderContext.js';

/**
 * Draw edge pressure warning vignette when pressure is elevated/critical/limit.
 */
export function drawPressureVignette(ctx, pressure, timeSec, reducedMotion = false) {
  if (!pressure || pressure.zone === PRESSURE_ZONES.NOMINAL) return;

  let color = 'rgba(240, 185, 74, ';
  let strength = 0.08;
  if (pressure.zone === PRESSURE_ZONES.CRITICAL) {
    color = 'rgba(240, 109, 79, ';
    strength = reducedMotion ? 0.14 : 0.13 + Math.sin(timeSec * 6) * 0.04;
  } else if (pressure.zone === PRESSURE_ZONES.LIMIT) {
    color = 'rgba(255, 59, 79, ';
    strength = reducedMotion ? 0.24 : 0.2 + Math.sin(timeSec * 12) * 0.07;
  }

  ctx.save();
  const grad = ctx.createRadialGradient(
    STAGE.WIDTH / 2,
    STAGE.HEIGHT / 2,
    STAGE.HEIGHT * 0.28,
    STAGE.WIDTH / 2,
    STAGE.HEIGHT / 2,
    STAGE.WIDTH * 0.62
  );
  grad.addColorStop(0, `${color}0)`);
  grad.addColorStop(1, `${color}${strength.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE.WIDTH, STAGE.HEIGHT);
  ctx.restore();
}

/**
 * Floating text popup pool (+points, -1 WIND, BLOCKED, STAGE B UNLOCKED, etc.).
 */
export function createPopupManager() {
  const items = [];

  function push({ x, y, text, color = PALETTE.brass, life = 0.95 }) {
    items.push({
      x,
      y,
      text: String(text || ''),
      color,
      life,
      maxLife: life,
    });
    if (items.length > 24) items.shift();
  }

  function update(dt) {
    const safeDt = Math.max(0, Number(dt) || 0);
    for (let i = items.length - 1; i >= 0; i -= 1) {
      items[i].life -= safeDt;
      items[i].y -= safeDt * 34;
      if (items[i].life <= 0) {
        items.splice(i, 1);
      }
    }
  }

  function draw(ctx) {
    if (items.length === 0) return;
    ctx.save();
    ctx.font = '800 14px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of items) {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8, 12, 18, 0.9)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();
  }

  function clear() {
    items.length = 0;
  }

  return Object.freeze({ push, update, draw, clear });
}
