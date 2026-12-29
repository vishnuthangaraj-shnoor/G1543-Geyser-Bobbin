/**
 * Geyser Bobbin (G1543) — DPR-Aware Viewport & Coordinate Mapping
 * Resizes the canvas cleanly for high-DPI displays and provides accurate
 * two-way conversion between pointer (client) coordinates and logical 1280×720 space.
 */

import { STAGE } from './constants.js';
import { createLogger } from './logger.js';

/**
 * Pure helper computing fitted 16:9 rect inside a CSS container box.
 * @param {number} cssWidth
 * @param {number} cssHeight
 * @param {number} [logicalWidth=STAGE.WIDTH]
 * @param {number} [logicalHeight=STAGE.HEIGHT]
 */
export function computeStageFit(
  cssWidth,
  cssHeight,
  logicalWidth = STAGE.WIDTH,
  logicalHeight = STAGE.HEIGHT
) {
  const safeW = Math.max(1, Number(cssWidth) || logicalWidth);
  const safeH = Math.max(1, Number(cssHeight) || logicalHeight);
  const scale = Math.min(safeW / logicalWidth, safeH / logicalHeight);
  const renderWidth = logicalWidth * scale;
  const renderHeight = logicalHeight * scale;
  const offsetX = (safeW - renderWidth) / 2;
  const offsetY = (safeH - renderHeight) / 2;

  return {
    cssWidth: safeW,
    cssHeight: safeH,
    logicalWidth,
    logicalHeight,
    renderWidth,
    renderHeight,
    offsetX,
    offsetY,
    scale,
  };
}

/**
 * Create a viewport controller bound to a canvas element.
 * @param {HTMLCanvasElement} canvas
 * @param {object} [options]
 * @param {number} [options.logicalWidth=STAGE.WIDTH]
 * @param {number} [options.logicalHeight=STAGE.HEIGHT]
 * @param {number} [options.maxDpr=2]
 * @param {Function} [options.onResize]
 * @param {object} [options.logger]
 */
export function createViewport(canvas, options = {}) {
  const log = options.logger ?? createLogger('viewport');
  const logicalWidth = Number(options.logicalWidth) || STAGE.WIDTH;
  const logicalHeight = Number(options.logicalHeight) || STAGE.HEIGHT;
  const maxDpr = Math.max(1, Math.min(3, Number(options.maxDpr) || 2));
  const onResize = typeof options.onResize === 'function' ? options.onResize : null;

  let metrics = {
    ...computeStageFit(logicalWidth, logicalHeight, logicalWidth, logicalHeight),
    dpr: 1,
    backingWidth: logicalWidth,
    backingHeight: logicalHeight,
    rectLeft: 0,
    rectTop: 0,
  };

  let resizeObserver = null;
  let windowBound = false;

  function readDpr() {
    if (typeof window === 'undefined') return 1;
    const raw = Number(window.devicePixelRatio) || 1;
    return Math.max(1, Math.min(maxDpr, raw));
  }

  function refreshRect() {
    if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      metrics.rectLeft = rect.left;
      metrics.rectTop = rect.top;
    }
    return rect;
  }

  function resize() {
    if (!canvas) return metrics;
    const host = canvas.parentElement || canvas;
    const rect =
      typeof host.getBoundingClientRect === 'function'
        ? host.getBoundingClientRect()
        : { width: logicalWidth, height: logicalHeight, left: 0, top: 0 };

    const cssWidth = rect.width > 0 ? rect.width : logicalWidth;
    const cssHeight = rect.height > 0 ? rect.height : logicalHeight;
    const dpr = readDpr();
    const fit = computeStageFit(cssWidth, cssHeight, logicalWidth, logicalHeight);
    const backingWidth = Math.max(1, Math.round(cssWidth * dpr));
    const backingHeight = Math.max(1, Math.round(cssHeight * dpr));

    const sizeChanged =
      canvas.width !== backingWidth || canvas.height !== backingHeight;
    if (sizeChanged) {
      canvas.width = backingWidth;
      canvas.height = backingHeight;
    }

    const canvasRect =
      typeof canvas.getBoundingClientRect === 'function'
        ? canvas.getBoundingClientRect()
        : rect;

    metrics = {
      ...fit,
      dpr,
      backingWidth,
      backingHeight,
      rectLeft: canvasRect.left,
      rectTop: canvasRect.top,
    };

    if (onResize) {
      try {
        onResize({ ...metrics });
      } catch (err) {
        log.error('onResize callback error', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { ...metrics };
  }

  /**
   * Configure a 2D canvas context to draw in exact logical 1280×720 coordinates.
   * @param {CanvasRenderingContext2D} ctx
   */
  function applyTransform(ctx) {
    if (!ctx || typeof ctx.setTransform !== 'function') return;
    const s = metrics.scale * metrics.dpr;
    ctx.setTransform(
      s,
      0,
      0,
      s,
      metrics.offsetX * metrics.dpr,
      metrics.offsetY * metrics.dpr
    );
  }

  /**
   * Convert pointer client coordinates to logical 1280×720 coordinates.
   * @param {number} clientX
   * @param {number} clientY
   * @returns {{ x: number, y: number, inside: boolean }}
   */
  function clientToLogical(clientX, clientY) {
    const rect = refreshRect();
    const left = rect && rect.width > 0 ? rect.left : metrics.rectLeft;
    const top = rect && rect.height > 0 ? rect.top : metrics.rectTop;
    const localX = clientX - left;
    const localY = clientY - top;
    const x = (localX - metrics.offsetX) / metrics.scale;
    const y = (localY - metrics.offsetY) / metrics.scale;
    const inside = x >= 0 && x <= logicalWidth && y >= 0 && y <= logicalHeight;
    return { x, y, inside };
  }

  /**
   * Convert a MouseEvent / PointerEvent / Touch-like point to logical coordinates.
   * @param {PointerEvent|MouseEvent|{clientX:number,clientY:number}} event
   */
  function pointerEventToLogical(event) {
    if (!event) return { x: 0, y: 0, inside: false };
    return clientToLogical(event.clientX, event.clientY);
  }

  /**
   * Convert logical 1280×720 coordinates back to viewport client coordinates.
   * @param {number} x
   * @param {number} y
   * @returns {{ clientX: number, clientY: number }}
   */
  function logicalToClient(x, y) {
    const rect = refreshRect();
    const left = rect && rect.width > 0 ? rect.left : metrics.rectLeft;
    const top = rect && rect.height > 0 ? rect.top : metrics.rectTop;
    return {
      clientX: left + metrics.offsetX + x * metrics.scale,
      clientY: top + metrics.offsetY + y * metrics.scale,
    };
  }

  function handleWindowResize() {
    resize();
  }

  function init() {
    resize();
    if (typeof window !== 'undefined' && !windowBound) {
      window.addEventListener('resize', handleWindowResize);
      windowBound = true;
    }
    if (typeof ResizeObserver !== 'undefined' && canvas?.parentElement && !resizeObserver) {
      resizeObserver = new ResizeObserver(() => resize());
      resizeObserver.observe(canvas.parentElement);
    }
    return { ...metrics };
  }

  function destroy() {
    if (windowBound && typeof window !== 'undefined') {
      window.removeEventListener('resize', handleWindowResize);
      windowBound = false;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
  }

  return Object.freeze({
    init,
    resize,
    applyTransform,
    clientToLogical,
    pointerEventToLogical,
    logicalToClient,
    getMetrics: () => ({ ...metrics }),
    destroy,
  });
}
