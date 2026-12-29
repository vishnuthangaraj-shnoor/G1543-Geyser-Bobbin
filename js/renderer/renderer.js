/**
 * Geyser Bobbin (G1543) — Main Scene Renderer
 * Enforces strict back-to-front draw order:
 *   1. Baked basin board & grid
 *   2. Linked geyser pipes & zone labels
 *   3. Blueprint & optional trap guides
 *   4. Wound taut strands & double-wrap counts
 *   5. Live drag / cursor preview with cost pill
 *   6. Geyser craters & warning rings
 *   7. Anchor nodes & rotating spool bobbins
 *   8. Erupting steam plumes over blocked routes
 *   9. Particles & wind streaks
 *  10. Wind vane compass
 *  11. Edge pressure vignette
 *  12. Micro screen shake & floating feedback popups
 */

import { STAGE } from '../core/constants.js';
import { createBackgroundRenderer } from './background.js';
import { drawBobbins, drawNodes } from './bobbins.js';
import { drawGeyserCraters, drawGeyserPlumes } from './geysers.js';
import { createPopupManager, drawPressureVignette } from './overlays.js';
import { createParticlePool } from './particles.js';
import { drawLinkedPipes, drawWindVane, drawZoneLabels } from './pipesAndVanes.js';
import { drawBlueprintEdges, drawDragPreview, drawWoundThreads } from './threads.js';

/**
 * Create the main game renderer.
 * @param {HTMLCanvasElement} canvas
 * @param {object} viewport
 */
export function createRenderer(canvas, viewport) {
  const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  const background = createBackgroundRenderer();
  const particles = createParticlePool();
  const popups = createPopupManager();

  let visualTime = 0;
  let shakeIntensity = 0;
  let shakeDuration = 0;

  function triggerShake(intensity = 5, duration = 0.18, reducedMotion = false) {
    if (reducedMotion) return;
    shakeIntensity = Math.max(shakeIntensity, intensity);
    shakeDuration = Math.max(shakeDuration, duration);
  }

  function updateVisuals(dt, sim, settings = {}) {
    const safeDt = Math.max(0, Number(dt) || 0);
    visualTime += safeDt;
    if (shakeDuration > 0) {
      shakeDuration = Math.max(0, shakeDuration - safeDt);
      if (shakeDuration <= 0) shakeIntensity = 0;
    }
    particles.update(safeDt, sim, Boolean(settings.reducedMotion));
    popups.update(safeDt);
  }

  function render(sim, dragState = null, settings = {}) {
    if (!ctx || !viewport) return;
    const metrics = viewport.getMetrics();
    const reducedMotion = Boolean(settings.reducedMotion);

    // Clear full backing buffer cleanly (handles letterbox margins).
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#090f15';
    ctx.fillRect(0, 0, metrics.backingWidth, metrics.backingHeight);

    viewport.applyTransform(ctx);

    // Apply micro screen shake when active.
    if (shakeDuration > 0 && shakeIntensity > 0 && !reducedMotion) {
      const sx = (Math.random() - 0.5) * 2 * shakeIntensity;
      const sy = (Math.random() - 0.5) * 2 * shakeIntensity;
      ctx.translate(sx, sy);
    }

    const level = sim ? sim.level : null;
    // 1. Baked basin board & grid
    background.draw(ctx, level, metrics.dpr);

    if (!sim) {
      // Subtle idle frame when on Title screen before a level loads
      return;
    }

    // 2. Linked pipes & zone labels
    drawLinkedPipes(ctx, sim, visualTime);
    drawZoneLabels(ctx, level);

    // 3. Blueprint & optional guides
    drawBlueprintEdges(ctx, sim);

    // 4. Wound taut strands & double-wrap counts
    drawWoundThreads(ctx, sim);

    // 5. Live drag / cursor preview with cost pill
    drawDragPreview(ctx, sim, dragState);

    // 6. Geyser craters & warning countdown rings
    drawGeyserCraters(ctx, sim, visualTime, reducedMotion);

    // 7. Nodes & rotating bobbins
    const focusId = dragState ? (dragState.active ? dragState.hoverNodeId : dragState.focusedNodeId) : null;
    drawNodes(ctx, sim, focusId);
    drawBobbins(ctx, sim, visualTime, {
      symbolGlyphs: settings.symbolGlyphs !== false,
      reducedMotion,
    });

    // 8. Erupting steam plumes over blocked threads
    drawGeyserPlumes(ctx, sim, visualTime, reducedMotion);

    // 9. Particles & wind streaks
    particles.draw(ctx);

    // 10. Wind vane compass
    drawWindVane(ctx, sim.wind, visualTime);

    // 11. Edge pressure warning vignette
    drawPressureVignette(ctx, sim.pressure, visualTime, reducedMotion);

    // 12. Floating feedback popups
    popups.draw(ctx);
  }

  function resetEffects() {
    particles.clear();
    popups.clear();
    shakeIntensity = 0;
    shakeDuration = 0;
  }

  function invalidateBackground() {
    background.invalidate();
  }

  return Object.freeze({
    STAGE_WIDTH: STAGE.WIDTH,
    STAGE_HEIGHT: STAGE.HEIGHT,
    updateVisuals,
    render,
    triggerShake,
    emitSeamBurst: (x, y, color, reducedMotion) => particles.emitSeamBurst(x, y, color, reducedMotion),
    emitPurgeCloud: (x, y, reducedMotion) => particles.emitPurgeCloud(x, y, reducedMotion),
    addPopup: (opts) => popups.push(opts),
    getParticleCount: () => particles.getActiveCount(),
    resetEffects,
    invalidateBackground,
  });
}
