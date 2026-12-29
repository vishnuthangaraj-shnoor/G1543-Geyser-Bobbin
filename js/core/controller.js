/**
 * Geyser Bobbin (G1543) — Application Controller
 * Wires simulation, loop, input, renderer, audio, storage, and UI with zero circular imports
 * and zero page-reload restarts.
 */

import { GEYSER_PHASES, SCREENS, TOTAL_LEVELS } from './constants.js';
import {
  createSimulation,
  debugAddPressure,
  debugForceErupt,
  executePurge,
  executeSimMove,
  executeSwitchSpool,
  executeUndo,
  stepSimulation,
} from '../engine/simulation.js';
import { getLevelById } from '../levels/index.js';
import { createLogger } from './logger.js';

export function createController(deps) {
  const log = deps.logger ?? createLogger('controller');
  const {
    store,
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
  } = deps;

  let input = null;
  let sim = null;
  let dragState = null;
  let hintAdvanceCounter = 0;

  function applyReducedMotionDom(reduced) {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false';
    }
  }

  function applySettings(settings) {
    audio.setVolume(settings.volume);
    audio.setMuted(settings.muted);
    applyReducedMotionDom(settings.reducedMotion);
    if (deps.loggerSystem) deps.loggerSystem.setLevel(settings.logLevel);
    modals.syncSettings(settings, store.isSettingsOpen());
  }

  function loadLevelSim(levelId) {
    const level = getLevelById(levelId);
    if (!level) {
      log.error(`Level ${levelId} not found`);
      return null;
    }
    sim = createSimulation(level);
    store.setActiveLevel(level.id);
    renderer.resetEffects();
    renderer.invalidateBackground();
    hud.resetCache();
    hints.loadLevel(level);
    hintAdvanceCounter = 0;
    if (input) input.resetCursor(sim.graph);
    hud.update(sim, store.getSettings(), handleSwitchSpool);
    return level;
  }

  function syncScreenUi() {
    const screen = store.getScreen();
    const activeLevel = getLevelById(store.getActiveLevelId());
    screenManager.sync(screen, {
      progress: store.getProgress(),
      activeLevel,
    });
    modals.syncSettings(store.getSettings(), store.isSettingsOpen());

    const isPlaying = screen === SCREENS.PLAYING;
    if (isPlaying) {
      loop.resume();
      hints.showIfActive();
      audio.setSuspended(false);
    } else {
      loop.pause();
      if (screen !== SCREENS.PAUSED) hints.hide();
      ambient.silence();
      if (screen === SCREENS.PAUSED) audio.setSuspended(true);
    }
  }

  function handleSimEvents(events) {
    if (!events || events.length === 0 || !sim) return;
    const settings = store.getSettings();

    for (const evt of events) {
      switch (evt.type) {
        case 'wind': {
          const toNode = sim.graph.nodes.get(evt.toNode);
          const color = evt.completedEdge ? '#4cd495' : '#6fd3e8';
          if (toNode) {
            renderer.emitSeamBurst(toNode.x, toNode.y, color, settings.reducedMotion);
            const bonusText = evt.tailwindSaved > 0 ? ' -1 WIND' : '';
            renderer.addPopup({
              x: toNode.x,
              y: toNode.y - 26,
              text: `+${evt.scoreDelta}${bonusText}`,
              color: evt.tailwindSaved > 0 ? '#4cd495' : '#e2b25c',
            });
          }
          if (evt.isRelay) {
            sfx.relayChime(evt.combo);
          } else {
            sfx.seamSnap(evt.combo);
          }
          hintAdvanceCounter += 1;
          if (hintAdvanceCounter === 1 || hintAdvanceCounter === 3 || hintAdvanceCounter === 5) {
            hints.advance();
          }
          break;
        }
        case 'trap': {
          const toNode = sim.graph.nodes.get(evt.toNode);
          if (toNode) {
            renderer.addPopup({
              x: toNode.x,
              y: toNode.y - 26,
              text: `TRAP +${Math.round(evt.heatDelta)}%`,
              color: '#f06d4f',
            });
          }
          renderer.triggerShake(5, 0.2, settings.reducedMotion);
          sfx.trapBuzz();
          toasts.warn('Optional trap hit — pressure spiked and combo reset!');
          break;
        }
        case 'reanchor': {
          sfx.windClick();
          break;
        }
        case 'moveRejected': {
          if (evt.reason === 'BLOCKED_GEYSER') {
            sfx.blockedHiss();
            toasts.warn('Blocked by erupting geyser! Wait for it to cool.');
          } else if (evt.reason === 'WRONG_DIRECTION') {
            sfx.wrongDirectionClank();
            toasts.warn('One-way seam — follow the arrow direction.');
          } else if (evt.reason === 'STAGE_LOCKED') {
            sfx.wrongDirectionClank();
            toasts.warn('Complete Stage A outer wings to unlock the core.');
          } else if (evt.reason === 'INSUFFICIENT_THREAD') {
            sfx.wrongDirectionClank();
            toasts.warn(`Not enough thread (need ${evt.cost}). Press Z to undo.`);
          }
          renderer.triggerShake(3.5, 0.14, settings.reducedMotion);
          break;
        }
        case 'undo': {
          sfx.undoTick();
          toasts.info(`Undid move (+${evt.refunded} thread refunded)`);
          break;
        }
        case 'spoolSwitch': {
          sfx.spoolSwitch();
          break;
        }
        case 'purge': {
          renderer.emitPurgeCloud(640, 360, settings.reducedMotion);
          renderer.triggerShake(6, 0.25, settings.reducedMotion);
          sfx.purgeRoar();
          toasts.success(`Purged -${Math.round(evt.relief)}% pressure!`);
          break;
        }
        case 'purgeRejected': {
          if (evt.reason === 'COOLDOWN') {
            toasts.info(`Purge cooling down (${evt.cooldownRemaining.toFixed(1)}s)`);
          } else if (evt.reason === 'INSUFFICIENT_THREAD') {
            toasts.warn(`Need ${evt.cost} thread to purge.`);
          }
          break;
        }
        case 'geyserPhase': {
          if (evt.to === GEYSER_PHASES.WARNING && !evt.vent?.indicator) {
            sfx.geyserWarn();
          } else if (evt.to === GEYSER_PHASES.ERUPTING) {
            if (!evt.vent?.indicator) sfx.geyserErupt();
            if (input) input.notifyBlockedEdgesChanged(sim.vents.blockedEdges);
          }
          break;
        }
        case 'closeCall': {
          toasts.success(`Close-call save! +${evt.bonus} pts`);
          renderer.addPopup({ x: 640, y: 120, text: 'CLOSE CALL!', color: '#4cd495' });
          break;
        }
        case 'stageUnlock': {
          sfx.stageUnlock();
          renderer.emitPurgeCloud(640, 360, settings.reducedMotion);
          renderer.addPopup({ x: 640, y: 200, text: `${evt.label} UNLOCKED!`, color: '#d982f0' });
          toasts.success(`${evt.label} unlocked (-${evt.relief}% pressure)`);
          if (input) input.resetCursor(sim.graph);
          break;
        }
        case 'win': {
          sfx.victory();
          ambient.silence();
          const record = store.recordLevelResult(sim.level.id, {
            score: evt.breakdown.score,
            time: evt.time,
            stars: evt.breakdown.stars,
            pressure: evt.peakPressure,
          });
          storage.saveProgress(store.getProgress());
          modals.populateLevelComplete(sim.level, evt.breakdown, {
            elapsedTime: evt.time,
            peakPressure: evt.peakPressure,
            hasNextLevel: sim.level.id < TOTAL_LEVELS,
          });
          store.transition(SCREENS.LEVEL_COMPLETE);
          log.info(`Level ${sim.level.id} complete`, { score: evt.breakdown.score, stars: evt.breakdown.stars, best: record?.bestScore });
          break;
        }
        case 'loss': {
          sfx.failShutdown();
          ambient.silence();
          renderer.triggerShake(8, 0.35, settings.reducedMotion);
          modals.populateGameOver(sim);
          store.transition(SCREENS.GAME_OVER);
          log.info(`Level ${sim.level.id} failed`, { reason: evt.reason, spool: sim.culpritSpoolId });
          break;
        }
        default:
          break;
      }
    }
  }

  function openLevelIntro(levelId) {
    const level = loadLevelSim(levelId);
    if (!level) return;
    if (store.getScreen() !== SCREENS.LEVEL_INTRO) {
      store.transition(SCREENS.LEVEL_INTRO, { force: store.getScreen() === SCREENS.ERROR });
    }
    syncScreenUi();
  }

  function beginActiveLevel() {
    if (!sim) loadLevelSim(store.getActiveLevelId());
    audio.unlock();
    if (store.getScreen() !== SCREENS.PLAYING) {
      store.transition(SCREENS.PLAYING);
    }
  }

  function restartLevel() {
    loadLevelSim(store.getActiveLevelId());
    audio.unlock();
    if (store.getScreen() !== SCREENS.PLAYING) {
      store.transition(SCREENS.PLAYING);
    } else {
      syncScreenUi();
    }
  }

  function handleMoveAttempt(targetNodeId) {
    if (!sim || store.getScreen() !== SCREENS.PLAYING) return;
    audio.unlock();
    const res = executeSimMove(sim, targetNodeId);
    handleSimEvents(res.events);
    if (input && res.ok) input.resetCursor(sim.graph);
    hud.update(sim, store.getSettings(), handleSwitchSpool);
  }

  function handleSwitchSpool(target) {
    if (!sim || store.getScreen() !== SCREENS.PLAYING) return;
    audio.unlock();
    const res = executeSwitchSpool(sim, target);
    handleSimEvents(res.events);
    if (input) input.resetCursor(sim.graph);
    hud.update(sim, store.getSettings(), handleSwitchSpool);
  }

  function handleUndo() {
    if (!sim || store.getScreen() !== SCREENS.PLAYING) return;
    const res = executeUndo(sim);
    handleSimEvents(res.events);
    if (input) input.resetCursor(sim.graph);
    hud.update(sim, store.getSettings(), handleSwitchSpool);
  }

  function handlePurge() {
    if (!sim || store.getScreen() !== SCREENS.PLAYING) return;
    audio.unlock();
    const res = executePurge(sim);
    handleSimEvents(res.events);
    hud.update(sim, store.getSettings(), handleSwitchSpool);
  }

  function togglePause() {
    const screen = store.getScreen();
    if (screen === SCREENS.PLAYING) {
      if (input) input.cancelDrag('pause');
      store.transition(SCREENS.PAUSED);
    } else if (screen === SCREENS.PAUSED) {
      store.transition(SCREENS.PLAYING);
    }
  }

  function toggleMute() {
    const cur = store.getSettings();
    const next = store.updateSettings({ muted: !cur.muted });
    storage.saveSettings(next);
    toasts.info(next.muted ? 'Audio muted' : 'Audio enabled');
  }

  function toggleDebug() {
    const next = !store.isDebugOpen();
    store.setDebugOpen(next);
    debugPanel.setOpen(next);
  }

  function handleShortcut(action) {
    switch (action) {
      case 'UNDO':
        handleUndo();
        break;
      case 'PURGE':
        handlePurge();
        break;
      case 'RESTART':
        restartLevel();
        break;
      case 'PAUSE':
        if (store.isSettingsOpen()) {
          store.setSettingsOpen(false);
        } else {
          togglePause();
        }
        break;
      case 'MUTE':
        toggleMute();
        break;
      case 'DEBUG':
        toggleDebug();
        break;
      default:
        break;
    }
  }

  function handleUiAction(action) {
    audio.unlock();
    switch (action) {
      case 'start-play': {
        const unlocked = store.getProgress().unlockedLevel || 1;
        openLevelIntro(unlocked);
        break;
      }
      case 'open-level-select':
        store.transition(SCREENS.LEVEL_SELECT);
        break;
      case 'back-title':
        store.transition(SCREENS.TITLE);
        break;
      case 'begin-level':
        beginActiveLevel();
        break;
      case 'resume':
        if (store.getScreen() === SCREENS.PAUSED) store.transition(SCREENS.PLAYING);
        break;
      case 'pause':
        togglePause();
        break;
      case 'restart':
        restartLevel();
        break;
      case 'next-level': {
        const nextId = store.getActiveLevelId() + 1;
        if (nextId <= TOTAL_LEVELS) {
          openLevelIntro(nextId);
        } else {
          modals.populateCampaignComplete(store.getProgress());
          store.transition(SCREENS.CAMPAIGN_COMPLETE);
        }
        break;
      }
      case 'switch-spool':
        handleSwitchSpool();
        break;
      case 'undo':
        handleUndo();
        break;
      case 'purge':
        handlePurge();
        break;
      case 'mute':
        toggleMute();
        break;
      case 'open-settings':
        store.setSettingsOpen(true);
        break;
      case 'close-settings':
        store.setSettingsOpen(false);
        break;
      case 'toggle-debug':
        toggleDebug();
        break;
      case 'dismiss-hint':
        hints.dismiss();
        break;
      case 'export-logs':
        if (deps.loggerSystem) deps.loggerSystem.downloadJSON();
        break;
      case 'reload-page':
        if (typeof window !== 'undefined') window.location.reload();
        break;
      default:
        break;
    }
  }

  function onUpdate(dt) {
    if (!sim || store.getScreen() !== SCREENS.PLAYING) return;
    const events = stepSimulation(sim, dt);
    handleSimEvents(events);
  }

  function onRender(_alpha, frameDt, metrics) {
    const settings = store.getSettings();
    const isPlaying = store.getScreen() === SCREENS.PLAYING;
    renderer.updateVisuals(isPlaying ? frameDt : 0, sim, settings);
    renderer.render(sim, dragState, settings);
    if (sim && isPlaying) {
      hud.update(sim, settings, handleSwitchSpool);
      ambient.update(sim.pressure.value, true);
    } else {
      ambient.update(0, false);
    }
    if (debugPanel.isOpen()) {
      debugPanel.updateStats();
    }
    void metrics;
  }

  function onAutoPause(reason) {
    if (store.getScreen() === SCREENS.PLAYING) {
      if (input) input.cancelDrag(`auto-pause:${reason}`);
      store.transition(SCREENS.PAUSED);
      toasts.info('Paused automatically');
    }
  }

  function bindStageDelegation() {
    if (typeof document === 'undefined') return;
    const root = document.getElementById('stage-frame');
    if (!root) return;
    root.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action]');
      if (!btn || btn.disabled) return;
      handleUiAction(btn.dataset.action);
    });
  }

  function bindStoreSubscriptions() {
    store.subscribe((_snap, changeType) => {
      if (changeType === 'screen' || changeType === 'settingsOpen') {
        syncScreenUi();
      } else if (changeType === 'settings') {
        applySettings(store.getSettings());
      } else if (changeType === 'progress') {
        if (store.getScreen() === SCREENS.LEVEL_SELECT) {
          screenManager.renderLevelSelect(store.getProgress());
        }
      }
    });
  }

  function attachInput(inputCtrl) {
    input = inputCtrl;
    dragState = input.getDragState();
    input.attach();
  }

  function init() {
    applySettings(store.getSettings());
    bindStageDelegation();
    bindStoreSubscriptions();
    loop.setCallbacks({ onUpdate, onRender, onAutoPause });
    loadLevelSim(store.getActiveLevelId());
    syncScreenUi();
  }

  return Object.freeze({
    init,
    attachInput,
    handleMoveAttempt,
    handleSwitchSpool,
    handleShortcut,
    setDragState: (next) => {
      dragState = next;
    },
    openLevelIntro,
    jumpToLevel: (levelId) => {
      const lvl = loadLevelSim(levelId);
      if (lvl) {
        store.transition(SCREENS.PLAYING, { force: true });
        syncScreenUi();
        toasts.info(`Debug jump → L${lvl.id}: ${lvl.name}`);
      }
    },
    unlockAll: () => {
      const next = store.unlockAllLevels();
      storage.saveProgress(next);
      toasts.success('All 5 levels unlocked');
    },
    forceErupt: () => {
      if (sim && debugForceErupt(sim)) {
        sfx.geyserErupt();
        if (input) input.notifyBlockedEdgesChanged(sim.vents.blockedEdges);
        toasts.warn('Forced geyser eruption');
      }
    },
    addPressure: (delta = 20) => {
      if (sim) {
        debugAddPressure(sim, delta);
        hud.update(sim, store.getSettings(), handleSwitchSpool);
        toasts.warn(`+${delta}% pressure`);
      }
    },
    getDebugStats: () => ({
      screen: store.getScreen(),
      fps: loop.getMetrics().fps,
      levelId: sim?.level?.id ?? null,
      pressure: sim?.pressure?.value ?? 0,
      seams: sim ? `${sim.graph.requiredWrapsDone}/${sim.graph.requiredWrapsTotal}` : '-',
      particles: renderer.getParticleCount(),
      erupting: sim?.vents?.eruptingCount ?? 0,
    }),
    getSim: () => sim,
    isPlayable: () => store.getScreen() === SCREENS.PLAYING,
  });
}
