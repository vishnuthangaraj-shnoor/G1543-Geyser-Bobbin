/**
 * Geyser Bobbin (G1543) — Geyser Vent Craters, Warnings & Erupting Plumes Renderer
 * Drawn in two passes: craters/rings below bobbins, tall erupting plumes over blocked threads.
 */

import { GEYSER_PHASES, RADII } from '../core/constants.js';
import { PALETTE } from './renderContext.js';

/**
 * Pass 1: Draw geyser craters, indicator emblems, shrinking warning countdown rings,
 * and subtle cooling mist beneath bobbins/plumes.
 */
export function drawGeyserCraters(ctx, sim, timeSec, reducedMotion = false) {
  if (!sim || !sim.vents) return;
  const r = RADII.GEYSER_CRATER;

  for (const vent of sim.vents.vents) {
    ctx.save();
    ctx.translate(vent.x, vent.y);

    // Subtle ground scorch shadow
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fill();

    // Rim color by phase
    const rimColor =
      vent.phase === GEYSER_PHASES.ERUPTING
        ? PALETTE.danger
        : vent.phase === GEYSER_PHASES.WARNING
          ? PALETTE.warn
          : vent.phase === GEYSER_PHASES.COOLING
            ? 'rgba(111, 211, 232, 0.55)'
            : '#4d6475';

    // Outer metallic crater ring
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    const rimGrad = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r);
    rimGrad.addColorStop(0, '#091016');
    rimGrad.addColorStop(0.7, '#1b2a36');
    rimGrad.addColorStop(1, '#314454');
    ctx.fillStyle = rimGrad;
    ctx.fill();
    ctx.lineWidth = vent.indicator ? 2 : 3;
    ctx.strokeStyle = rimColor;
    ctx.stroke();

    // Inner glowing pit
    const innerGlow =
      vent.phase === GEYSER_PHASES.ERUPTING
        ? 'rgba(255, 110, 72, 0.92)'
        : vent.phase === GEYSER_PHASES.WARNING
          ? `rgba(240, 185, 74, ${0.4 + 0.45 * vent.warnProgress})`
          : vent.phase === GEYSER_PHASES.COOLING
            ? 'rgba(111, 211, 232, 0.32)'
            : 'rgba(24, 48, 62, 0.8)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = innerGlow;
    ctx.fill();

    // Indicator vent glyph
    if (vent.indicator) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 14, 0, Math.PI * 2);
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(226, 178, 92, 0.45)';
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Shrinking warning countdown ring
    if (vent.phase === GEYSER_PHASES.WARNING) {
      const remainingRatio = Math.max(0, 1 - vent.warnProgress);
      const shrinkR = r + 4 + remainingRatio * 24;
      ctx.beginPath();
      ctx.arc(0, 0, shrinkR, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.warn;
      ctx.globalAlpha = 0.45 + 0.5 * vent.warnProgress;
      ctx.stroke();

      // Solid radial countdown arc
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remainingRatio);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = PALETTE.warn;
      ctx.stroke();
    }

    // Cooling mist ring
    if (vent.phase === GEYSER_PHASES.COOLING) {
      const alpha = Math.max(0, 0.42 * (1 - vent.phaseProgress));
      const mistR = r + 10 + (reducedMotion ? 8 : vent.phaseProgress * 28);
      ctx.beginPath();
      ctx.arc(0, 0, mistR, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(176, 224, 240, ${alpha})`;
      ctx.fill();
    }

    // Erupting base heat ring
    if (vent.phase === GEYSER_PHASES.ERUPTING) {
      const pulse = reducedMotion ? 1 : 1 + Math.sin(timeSec * 14) * 0.08;
      ctx.beginPath();
      ctx.arc(0, 0, (r + 12) * pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(240, 109, 79, 0.22)';
      ctx.fill();
    }

    // Tiny numeric countdown badge while warning/erupting
    if (vent.phase === GEYSER_PHASES.WARNING || vent.phase === GEYSER_PHASES.ERUPTING) {
      ctx.font = '700 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0c1218';
      ctx.fillText(`${vent.timeRemaining.toFixed(1)}`, 0, 0.5);
    }

    ctx.restore();
  }
}

/**
 * Pass 2: Draw tall erupting steam columns across blocked routes above wound threads & bobbins.
 */
export function drawGeyserPlumes(ctx, sim, timeSec, reducedMotion = false) {
  if (!sim || !sim.vents) return;

  for (const vent of sim.vents.vents) {
    if (vent.phase !== GEYSER_PHASES.ERUPTING) continue;

    ctx.save();
    ctx.translate(vent.x, vent.y);

    const sway = reducedMotion ? 0 : Math.sin(timeSec * 11 + vent.x * 0.02) * 5;
    const plumeH = vent.indicator ? 66 : 92 + (reducedMotion ? 0 : Math.sin(timeSec * 17) * 6);
    const topW = vent.indicator ? 26 : 38;

    // Translucent steam cone
    const grad = ctx.createLinearGradient(0, 4, sway, -plumeH);
    grad.addColorStop(0, vent.indicator ? 'rgba(240, 185, 74, 0.65)' : 'rgba(255, 132, 92, 0.72)');
    grad.addColorStop(0.35, 'rgba(235, 245, 250, 0.58)');
    grad.addColorStop(1, 'rgba(210, 236, 248, 0.0)');

    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(-18 + sway * 0.4, -plumeH * 0.55, -topW + sway, -plumeH);
    ctx.lineTo(topW + sway, -plumeH);
    ctx.quadraticCurveTo(18 + sway * 0.4, -plumeH * 0.55, 12, 0);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp blocked-route warning bar over non-indicator erupting vents
    if (!vent.indicator) {
      ctx.beginPath();
      ctx.arc(0, -18, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 59, 79, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -22);
      ctx.lineTo(4, -14);
      ctx.moveTo(4, -22);
      ctx.lineTo(-4, -14);
      ctx.stroke();
    }

    ctx.restore();
  }
}
