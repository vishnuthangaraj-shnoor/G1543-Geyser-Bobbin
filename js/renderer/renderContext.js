/**
 * Geyser Bobbin (G1543) — Shared Render Palette & Context Helpers
 * Centralizes visual colors, canvas drawing helpers, and offscreen canvas factory.
 */

export const PALETTE = Object.freeze({
  bgDeep: '#0d161e',
  boardOuter: '#14202b',
  boardInner: '#182633',
  boardBorder: 'rgba(226, 178, 92, 0.34)',
  gridMinor: 'rgba(130, 168, 194, 0.065)',
  gridMajor: 'rgba(130, 168, 194, 0.13)',
  rivet: 'rgba(226, 178, 92, 0.25)',
  zoneLabel: 'rgba(178, 197, 212, 0.5)',
  pipeBase: '#2a3d4d',
  pipeTrim: '#405a70',
  pipePulseCalm: 'rgba(111, 211, 232, 0.35)',
  pipePulseWarn: 'rgba(240, 185, 74, 0.72)',
  pipePulseErupt: 'rgba(240, 109, 79, 0.92)',
  blueprintBase: 'rgba(178, 197, 212, 0.38)',
  blueprintRelay: 'rgba(226, 178, 92, 0.65)',
  blueprintLocked: 'rgba(127, 151, 170, 0.22)',
  optionalGuide: 'rgba(240, 109, 79, 0.45)',
  sealedGlow: 'rgba(76, 212, 149, 0.45)',
  nodeFill: '#1d2d3b',
  nodeRing: '#9eb6c8',
  nodeVisited: '#6fd3e8',
  nodeLocked: '#3c4b58',
  brass: '#e2b25c',
  steam: '#6fd3e8',
  warn: '#f0b94a',
  danger: '#f06d4f',
  limit: '#ff3b4f',
  nominal: '#4cd495',
  text: '#eef4f8',
  textMuted: '#8da6b8',
});

/**
 * Create an offscreen canvas safely (returns null if unavailable in Node).
 * @param {number} width
 * @param {number} height
 */
export function createOffscreenCanvas(width, height) {
  if (typeof document === 'undefined') return null;
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.round(width));
  el.height = Math.max(1, Math.round(height));
  return el;
}

/**
 * Trace a rounded rectangle path compatible across all modern browsers.
 */
export function traceRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Draw a crisp pill label centered at (x, y).
 */
export function drawPill(ctx, x, y, text, opts = {}) {
  const font = opts.font || '700 12px ui-monospace, Consolas, monospace';
  const padX = opts.padX ?? 9;
  const height = opts.height ?? 22;
  const bg = opts.bg || 'rgba(10, 16, 22, 0.88)';
  const border = opts.border || PALETTE.brass;
  const color = opts.color || PALETTE.text;

  ctx.save();
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const w = Math.ceil(metrics.width + padX * 2);
  const h = height;

  traceRoundedRect(ctx, x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}
