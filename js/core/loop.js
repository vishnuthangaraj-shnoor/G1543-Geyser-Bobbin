/**
 * Geyser Bobbin (G1543) — Fixed-Timestep Simulation Loop
 * Runs a deterministic 1/60s update tick with dt clamping (<= 0.05s),
 * substep capping, FPS tracking, and auto-pause on tab blur / hidden visibility.
 */

import { TIMING } from './constants.js';
import { createLogger } from './logger.js';

/**
 * Create a fixed-timestep game loop controller.
 * @param {object} [options]
 * @param {Function} [options.onUpdate]
 * @param {Function} [options.onRender]
 * @param {Function} [options.onAutoPause]
 * @param {number} [options.fixedDt=TIMING.FIXED_DT]
 * @param {number} [options.maxFrameDt=TIMING.MAX_FRAME_DT]
 * @param {number} [options.maxSubsteps=TIMING.MAX_SUBSTEPS]
 * @param {Function} [options.requestFrame]
 * @param {Function} [options.cancelFrame]
 * @param {Function} [options.now]
 * @param {boolean} [options.autoPauseOnBlur=true]
 * @param {object} [options.logger]
 */
export function createGameLoop(options = {}) {
  const log = options.logger ?? createLogger('loop');
  const fixedDt = Number(options.fixedDt) > 0 ? Number(options.fixedDt) : TIMING.FIXED_DT;
  const maxFrameDt =
    Number(options.maxFrameDt) > 0 ? Number(options.maxFrameDt) : TIMING.MAX_FRAME_DT;
  const maxSubsteps = Math.max(
    1,
    Math.floor(Number(options.maxSubsteps) || TIMING.MAX_SUBSTEPS)
  );
  const autoPauseOnBlur = options.autoPauseOnBlur !== false;

  const requestFrame =
    options.requestFrame ??
    (typeof requestAnimationFrame === 'function' ? (fn) => requestAnimationFrame(fn) : null);
  const cancelFrame =
    options.cancelFrame ??
    (typeof cancelAnimationFrame === 'function' ? (id) => cancelAnimationFrame(id) : null);
  const nowFn =
    options.now ??
    (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? () => performance.now()
      : () => Date.now());

  let onUpdate = typeof options.onUpdate === 'function' ? options.onUpdate : () => {};
  let onRender = typeof options.onRender === 'function' ? options.onRender : () => {};
  let onAutoPause = typeof options.onAutoPause === 'function' ? options.onAutoPause : null;

  let running = false;
  let paused = false;
  let rafId = null;
  let lastTimestamp = null;
  let accumulator = 0;

  let frameCount = 0;
  let tickCount = 0;
  let lastFrameDt = 0;
  let lastSubsteps = 0;
  let fpsFrames = 0;
  let fpsElapsed = 0;
  let fps = 60;

  let visibilityListenersBound = false;

  function triggerAutoPause(reason) {
    if (!running || paused) return;
    lastTimestamp = null;
    accumulator = 0;
    log.debug(`Auto-pause triggered (${reason})`);
    if (onAutoPause) {
      try {
        onAutoPause(reason);
      } catch (err) {
        log.error('onAutoPause callback error', {
          reason,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    } else {
      paused = true;
    }
  }

  function handleVisibilityChange() {
    if (typeof document !== 'undefined' && document.hidden) {
      triggerAutoPause('visibilitychange');
    } else {
      lastTimestamp = null;
      accumulator = 0;
    }
  }

  function handleWindowBlur() {
    triggerAutoPause('blur');
  }

  function handleWindowFocus() {
    lastTimestamp = null;
    accumulator = 0;
  }

  function bindAutoPauseListeners() {
    if (!autoPauseOnBlur || visibilityListenersBound) return;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', handleWindowBlur);
      window.addEventListener('focus', handleWindowFocus);
    }
    visibilityListenersBound = true;
  }

  function unbindAutoPauseListeners() {
    if (!visibilityListenersBound) return;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
    }
    visibilityListenersBound = false;
  }

  function getMetrics() {
    return {
      fps,
      frameCount,
      tickCount,
      lastFrameDt,
      lastSubsteps,
      accumulator,
      fixedDt,
      paused,
      running,
    };
  }

  /**
   * Advance the loop for a single frame timestamp (in milliseconds).
   * Exposed publicly to support deterministic unit tests.
   * @param {number} timestampMs
   */
  function tickFrame(timestampMs) {
    if (lastTimestamp === null) {
      lastTimestamp = timestampMs;
      lastFrameDt = 0;
    } else {
      const rawDt = Math.max(0, (timestampMs - lastTimestamp) / 1000);
      lastTimestamp = timestampMs;
      lastFrameDt = Math.min(rawDt, maxFrameDt);
    }

    frameCount += 1;
    fpsFrames += 1;
    fpsElapsed += lastFrameDt;
    if (fpsElapsed >= 0.5) {
      fps = Math.round((fpsFrames / fpsElapsed) * 10) / 10;
      fpsFrames = 0;
      fpsElapsed = 0;
    }

    let substeps = 0;
    if (!paused) {
      accumulator += lastFrameDt;
      while (accumulator >= fixedDt && substeps < maxSubsteps) {
        onUpdate(fixedDt);
        accumulator -= fixedDt;
        substeps += 1;
        tickCount += 1;
      }
      // Drop excess backlog if capped so the simulation stays responsive.
      if (substeps >= maxSubsteps && accumulator >= fixedDt) {
        accumulator = accumulator % fixedDt;
      }
    }

    lastSubsteps = substeps;
    const alpha = Math.max(0, Math.min(1, accumulator / fixedDt));
    onRender(alpha, lastFrameDt, getMetrics());
  }

  function scheduleNext() {
    if (!running || !requestFrame) return;
    rafId = requestFrame((ts) => {
      if (!running) return;
      tickFrame(ts);
      scheduleNext();
    });
  }

  function start() {
    if (running) return;
    running = true;
    lastTimestamp = null;
    accumulator = 0;
    bindAutoPauseListeners();
    scheduleNext();
    log.debug('Game loop started');
  }

  function stop() {
    if (!running) return;
    running = false;
    if (rafId !== null && cancelFrame) {
      cancelFrame(rafId);
    }
    rafId = null;
    lastTimestamp = null;
    accumulator = 0;
    log.debug('Game loop stopped');
  }

  function pause() {
    if (paused) return;
    paused = true;
    accumulator = 0;
    lastTimestamp = null;
  }

  function resume() {
    if (!paused) return;
    paused = false;
    accumulator = 0;
    lastTimestamp = null;
  }

  function stepOnce() {
    onUpdate(fixedDt);
    tickCount += 1;
    onRender(0, fixedDt, getMetrics());
  }

  function setCallbacks(callbacks = {}) {
    if (typeof callbacks.onUpdate === 'function') onUpdate = callbacks.onUpdate;
    if (typeof callbacks.onRender === 'function') onRender = callbacks.onRender;
    if (typeof callbacks.onAutoPause === 'function') onAutoPause = callbacks.onAutoPause;
  }

  function destroy() {
    stop();
    unbindAutoPauseListeners();
  }

  return Object.freeze({
    start,
    stop,
    pause,
    resume,
    stepOnce,
    tickFrame,
    setCallbacks,
    getMetrics,
    getTime: nowFn,
    isRunning: () => running,
    isPaused: () => paused,
    destroy,
  });
}
