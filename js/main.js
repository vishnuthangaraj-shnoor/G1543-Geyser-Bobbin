/**
 * Geyser Bobbin (G1543) — 8-Step Application Boot Entry Point
 *   1. Install error handler & logger
 *   2. Verify Canvas 2D support
 *   3. Load validated persistent save data
 *   4. Validate all 5 levels
 *   5. Initialize viewport, renderer, and procedural Web Audio
 *   6. Initialize UI modules (screens, HUD, hints, modals, toasts, debug panel)
 *   7. Initialize input controller & application controller
 *   8. Expose read-only debug handle, transition BOOT → TITLE, and start loop
 */

import { createAmbientBed } from './audio/ambient.js';
import { createAudioEngine } from './audio/audioContext.js';
import { createSfx } from './audio/sfx.js';
import { GAME_ID, SCREENS } from './core/constants.js';
import { createController } from './core/controller.js';
import { errorHandler } from './core/errorHandler.js';
import { createInputController } from './core/input.js';
import { createLogger, logger } from './core/logger.js';
import { createGameLoop } from './core/loop.js';
import { stateStore } from './core/stateStore.js';
import { storage } from './core/storage.js';
import { createViewport } from './core/viewport.js';
import { getLevelValidationSummary } from './levels/index.js';
import { createRenderer } from './renderer/renderer.js';
import { createDebugPanel } from './ui/debugPanel.js';
import { createHints } from './ui/hints.js';
import { createHud } from './ui/hud.js';
import { createModals } from './ui/modals.js';
import { createScreenManager } from './ui/screenManager.js';
import { createToasts } from './ui/toasts.js';

function boot() {
  // Step 1: Error handler & logger
  errorHandler.install();
  const bootLog = createLogger('boot');
  bootLog.info(`Booting ${GAME_ID} (Geyser Bobbin)...`);

  // Step 2: Verify Canvas 2D support
  const canvas = document.getElementById('game-canvas');
  if (!canvas || typeof canvas.getContext !== 'function' || !canvas.getContext('2d')) {
    errorHandler.reportError(new Error('HTML5 Canvas 2D context is not supported.'), 'boot', {
      fatal: true,
    });
    return;
  }

  // Step 3: Load persistent save data
  const save = storage.load();
  stateStore.updateSettings(save.settings);
  stateStore.setProgress(save.progress);
  logger.setLevel(save.settings.logLevel);

  // Step 4: Validate all 5 levels
  const levelReport = getLevelValidationSummary();
  if (!levelReport.valid) {
    errorHandler.reportError(new Error(levelReport.errors.join('\n')), 'levels', { fatal: true });
    return;
  }
  bootLog.info(`Validated ${levelReport.results.length} levels cleanly`);

  // Step 5: Initialize viewport, renderer & audio
  const viewport = createViewport(canvas, {
    onResize: () => renderer.invalidateBackground(),
  });
  const renderer = createRenderer(canvas, viewport);
  viewport.init();

  const audio = createAudioEngine();
  audio.init();
  const sfx = createSfx(audio);
  const ambient = createAmbientBed(audio);

  // Step 6: Initialize UI modules
  const toasts = createToasts();
  const hud = createHud();
  const hints = createHints();

  let controller = null;
  const screenManager = createScreenManager({
    onSelectLevel: (levelId) => controller?.openLevelIntro(levelId),
  });
  const modals = createModals({
    onSettingChange: (partial) => {
      const next = stateStore.updateSettings(partial);
      storage.saveSettings(next);
    },
    onResetProgress: () => {
      const next = stateStore.resetProgress();
      storage.saveProgress(next);
      toasts.info('Progress reset to defaults');
    },
  });
  const debugPanel = createDebugPanel({
    onJumpLevel: (id) => controller?.jumpToLevel(id),
    onUnlockAll: () => controller?.unlockAll(),
    onForceErupt: () => controller?.forceErupt(),
    onAddPressure: (d) => controller?.addPressure(d),
    getStats: () => controller?.getDebugStats(),
  });

  // Step 7: Initialize loop, controller & unified input
  const loop = createGameLoop();
  controller = createController({
    store: stateStore,
    storage,
    loop,
    viewport,
    renderer,
    audio,
    sfx,
    ambient,
    screenManager,
    hud,
    hints,
    modals,
    toasts,
    debugPanel,
    loggerSystem: logger,
  });

  const input = createInputController({
    canvas,
    viewport,
    getSim: () => controller.getSim(),
    isPlayable: () => controller.isPlayable(),
    onMoveAttempt: (nodeId) => controller.handleMoveAttempt(nodeId),
    onSwitchSpool: (target) => controller.handleSwitchSpool(target),
    onShortcut: (action) => controller.handleShortcut(action),
    onPreviewChange: (drag) => controller.setDragState(drag),
  });

  controller.init();
  controller.attachInput(input);

  // Step 8: Expose read-only debug handle, transition BOOT → TITLE, start loop
  window.__GEYSER_BOBBIN__ = Object.freeze({
    gameId: GAME_ID,
    getScreen: () => stateStore.getScreen(),
    getStats: () => controller.getDebugStats(),
    exportLogs: () => logger.exportJSON(true),
    getLevelSummary: () => levelReport,
  });

  stateStore.transition(SCREENS.TITLE);
  errorHandler.markBootComplete();
  loop.start();
  bootLog.info('Boot complete');
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}
