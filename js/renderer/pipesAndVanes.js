/**
 * Geyser Bobbin (G1543) — Linked Geyser Pipes, Zone Labels & Wind Vane Renderer
 */

import { GEYSER_PHASES, WIND_STATES } from '../core/constants.js';
import { PALETTE, traceRoundedRect } from './renderContext.js';

/**
 * Draw pulsing conduit pipes between every linked inverse geyser pair.
 */
export function drawLinkedPipes(ctx, sim, timeSec) {
  if (!sim || !sim.vents) return;
  const drawn = new Set();

  for (const vent of sim.vents.vents) {
    if (!vent.linkedPair) continue;
    const partner = sim.vents.byId.get(vent.linkedPair);
    if (!partner) continue;

    const pairKey = vent.id < partner.id ? `${vent.id}::${partner.id}` : `${partner.id}::${vent.id}`;
    if (drawn.has(pairKey)) continue;
    drawn.add(pairKey);

    const midX = (vent.x + partner.x) / 2;
    const midY = (vent.y + partner.y) / 2;
    const archY = Math.min(midY, 96) + (Math.abs(vent.y - partner.y) < 10 ? -40 : 0);

    // Pipe casing
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(vent.x, vent.y);
    ctx.quadraticCurveTo(midX, Math.max(58, archY), partner.x, partner.y);
    ctx.lineWidth = 8;
    ctx.strokeStyle = PALETTE.pipeBase;
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.pipeTrim;
    ctx.stroke();

    // Animated pressure pulse flowing toward whichever vent is warning/erupting
    const activeVent =
      vent.phase === GEYSER_PHASES.ERUPTING || vent.phase === GEYSER_PHASES.WARNING
        ? vent
        : partner;
    const pulseColor =
      activeVent.phase === GEYSER_PHASES.ERUPTING
        ? PALETTE.pipePulseErupt
        : activeVent.phase === GEYSER_PHASES.WARNING
          ? PALETTE.pipePulseWarn
          : PALETTE.pipePulseCalm;

    const dirSign = activeVent.id === vent.id ? 1 : -1;
    ctx.setLineDash([12, 18]);
    ctx.lineDashOffset = dirSign * timeSec * 48;
    ctx.lineWidth = 3;
    ctx.strokeStyle = pulseColor;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

/**
 * Draw subtle zone/lane labels baked in the level definition.
 */
export function drawZoneLabels(ctx, level) {
  if (!level || !Array.isArray(level.zones)) return;
  ctx.save();
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.zoneLabel;
  for (const zone of level.zones) {
    ctx.fillText(String(zone.label || '').toUpperCase(), zone.x, zone.y);
  }
  ctx.restore();
}

/**
 * Draw the diegetic steam-wind compass vane in the top-right basin corner.
 */
export function drawWindVane(ctx, wind, timeSec) {
  if (!wind || !wind.enabled) return;

  const cx = 1170;
  const cy = 112;
  const r = 34;

  ctx.save();
  // Housing
  ctx.beginPath();
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12, 20, 28, 0.86)';
  ctx.fill();

  const ringColor =
    wind.state === WIND_STATES.GUST
      ? PALETTE.steam
      : wind.state === WIND_STATES.WARN
        ? PALETTE.warn
        : 'rgba(168, 196, 218, 0.28)';

  ctx.lineWidth = 2;
  ctx.strokeStyle = ringColor;
  ctx.stroke();

  // Warn progress arc
  if (wind.state === WIND_STATES.WARN) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - wind.warnProgress));
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.warn;
    ctx.stroke();
  }

  // Cardinal ticks
  ctx.strokeStyle = 'rgba(178, 197, 212, 0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.lineTo(cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1));
    ctx.stroke();
  }

  // Arrow needle (shows telegraphed next direction on WARN, active on GUST)
  const dir = wind.state === WIND_STATES.CALM ? wind.nextDirection : wind.activeDirection;
  const jitter = wind.state === WIND_STATES.GUST ? Math.sin(timeSec * 16) * 0.06 : 0;
  const angle = (dir?.angle ?? 0) + jitter;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.lineTo(-9, -8);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-9, 8);
  ctx.closePath();
  ctx.fillStyle =
    wind.state === WIND_STATES.GUST
      ? PALETTE.steam
      : wind.state === WIND_STATES.WARN
        ? PALETTE.warn
        : 'rgba(178, 197, 212, 0.45)';
  ctx.fill();
  ctx.restore();

  // Caption pill below vane
  const label =
    wind.state === WIND_STATES.GUST
      ? `GUST ${wind.activeDirection.label.toUpperCase()}`
      : wind.state === WIND_STATES.WARN
        ? `WARN ${wind.nextDirection.label.toUpperCase()}`
        : 'CALM';
  traceRoundedRect(ctx, cx - 44, cy + r + 10, 88, 18, 9);
  ctx.fillStyle = 'rgba(10, 16, 22, 0.85)';
  ctx.fill();
  ctx.fillStyle = ringColor;
  ctx.font = '700 9.5px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + r + 19.5);
  ctx.restore();
}
