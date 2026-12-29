/**
 * Geyser Bobbin (G1543) — Offscreen Static Basin Board & Grid Renderer
 * Bakes the static basin board, grid, corner rivets, and decorative plate seams
 * onto an offscreen canvas rebuilt only on resize or level change.
 */

import { STAGE } from '../core/constants.js';
import { createOffscreenCanvas, PALETTE, traceRoundedRect } from './renderContext.js';

export function createBackgroundRenderer() {
  let cacheCanvas = null;
  let cachedKey = '';

  function rebuild(level, dpr = 1) {
    const scale = Math.max(1, Math.min(2, Number(dpr) || 1));
    const key = `${level?.id ?? 'none'}@${scale}`;
    if (cacheCanvas && cachedKey === key) return;

    cacheCanvas = createOffscreenCanvas(STAGE.WIDTH * scale, STAGE.HEIGHT * scale);
    cachedKey = key;
    if (!cacheCanvas) return;

    const ctx = cacheCanvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // Outer deep basalt backdrop
    const bgGrad = ctx.createRadialGradient(
      STAGE.WIDTH * 0.5,
      STAGE.HEIGHT * 0.48,
      120,
      STAGE.WIDTH * 0.5,
      STAGE.HEIGHT * 0.5,
      780
    );
    bgGrad.addColorStop(0, '#172634');
    bgGrad.addColorStop(0.65, '#101a23');
    bgGrad.addColorStop(1, PALETTE.bgDeep);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, STAGE.WIDTH, STAGE.HEIGHT);

    // Recessed basin plate
    const pad = STAGE.BOARD_PADDING;
    const bx = pad;
    const by = pad + 10;
    const bw = STAGE.WIDTH - pad * 2;
    const bh = STAGE.HEIGHT - pad * 2 - 10;

    traceRoundedRect(ctx, bx, by, bw, bh, 18);
    const plateGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    plateGrad.addColorStop(0, 'rgba(26, 40, 54, 0.85)');
    plateGrad.addColorStop(1, 'rgba(18, 29, 39, 0.92)');
    ctx.fillStyle = plateGrad;
    ctx.fill();

    // Subtle clipped engineering grid
    ctx.save();
    traceRoundedRect(ctx, bx, by, bw, bh, 18);
    ctx.clip();

    const minor = 40;
    const major = 160;
    ctx.lineWidth = 1;
    ctx.strokeStyle = PALETTE.gridMinor;
    ctx.beginPath();
    for (let x = bx; x <= bx + bw; x += minor) {
      ctx.moveTo(x, by);
      ctx.lineTo(x, by + bh);
    }
    for (let y = by; y <= by + bh; y += minor) {
      ctx.moveTo(bx, y);
      ctx.lineTo(bx + bw, y);
    }
    ctx.stroke();

    ctx.strokeStyle = PALETTE.gridMajor;
    ctx.beginPath();
    for (let x = bx; x <= bx + bw; x += major) {
      ctx.moveTo(x, by);
      ctx.lineTo(x, by + bh);
    }
    for (let y = by; y <= by + bh; y += major) {
      ctx.moveTo(bx, y);
      ctx.lineTo(bx + bw, y);
    }
    ctx.stroke();

    // Ambient thermal basin rings centered behind board
    ctx.strokeStyle = 'rgba(111, 211, 232, 0.045)';
    ctx.lineWidth = 2;
    for (const r of [180, 290, 410]) {
      ctx.beginPath();
      ctx.arc(STAGE.WIDTH / 2, STAGE.HEIGHT / 2 + 8, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Center split divider hint on dual-lane levels (Levels 2 & 4)
    if (level && (level.id === 2 || level.id === 4)) {
      ctx.setLineDash([8, 10]);
      ctx.strokeStyle = 'rgba(226, 178, 92, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(STAGE.WIDTH / 2, by + 24);
      ctx.lineTo(STAGE.WIDTH / 2, by + bh - 24);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Stage B core sanctum ring on Level 5
    if (level && level.id === 5) {
      ctx.strokeStyle = 'rgba(217, 130, 240, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(640, 360, 215, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Outer brass bezel border
    traceRoundedRect(ctx, bx, by, bw, bh, 18);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = PALETTE.boardBorder;
    ctx.stroke();

    // Corner brass rivets
    const rivets = [
      [bx + 18, by + 18],
      [bx + bw - 18, by + 18],
      [bx + 18, by + bh - 18],
      [bx + bw - 18, by + bh - 18],
    ];
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.rivet;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx, ry, 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 16, 22, 0.65)';
      ctx.fill();
    }
  }

  function invalidate() {
    cachedKey = '';
  }

  function draw(ctx, level, dpr = 1) {
    rebuild(level, dpr);
    if (cacheCanvas) {
      ctx.drawImage(cacheCanvas, 0, 0, STAGE.WIDTH, STAGE.HEIGHT);
    } else {
      ctx.fillStyle = PALETTE.bgDeep;
      ctx.fillRect(0, 0, STAGE.WIDTH, STAGE.HEIGHT);
    }
  }

  return Object.freeze({
    draw,
    invalidate,
    rebuild,
  });
}
