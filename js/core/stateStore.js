/**
 * Geyser Bobbin (G1543) — Application State Store & Screen State Machine
 * Manages settings, progress, active level, and strictly guarded screen transitions:
 * BOOT → TITLE → LEVEL_SELECT → LEVEL_INTRO → PLAYING ↔ PAUSED
 * → LEVEL_COMPLETE / GAME_OVER → CAMPAIGN_COMPLETE
 */

import { LOG_LEVELS, SCREENS, TOTAL_LEVELS } from './constants.js';
import { eventBus as defaultBus } from './eventBus.js';
import { createLogger, normalizeLogLevel } from './logger.js';

const VALID_SCREENS = new Set(Object.values(SCREENS));

/** Strict allowed-transition adjacency map. */
export const SCREEN_TRANSITIONS = Object.freeze({
  [SCREENS.BOOT]: Object.freeze([SCREENS.TITLE, SCREENS.ERROR]),
  [SCREENS.TITLE]: Object.freeze([SCREENS.LEVEL_SELECT, SCREENS.LEVEL_INTRO, SCREENS.ERROR]),
  [SCREENS.LEVEL_SELECT]: Object.freeze([SCREENS.TITLE, SCREENS.LEVEL_INTRO, SCREENS.ERROR]),
  [SCREENS.LEVEL_INTRO]: Object.freeze([
    SCREENS.PLAYING,
    SCREENS.LEVEL_SELECT,
    SCREENS.TITLE,
    SCREENS.ERROR,
  ]),
  [SCREENS.PLAYING]: Object.freeze([
    SCREENS.PAUSED,
    SCREENS.LEVEL_COMPLETE,
    SCREENS.GAME_OVER,
    SCREENS.CAMPAIGN_COMPLETE,
    SCREENS.LEVEL_INTRO,
    SCREENS.LEVEL_SELECT,
    SCREENS.TITLE,
    SCREENS.ERROR,
  ]),
  [SCREENS.PAUSED]: Object.freeze([
    SCREENS.PLAYING,
    SCREENS.LEVEL_INTRO,
    SCREENS.LEVEL_SELECT,
    SCREENS.TITLE,
    SCREENS.ERROR,
  ]),
  [SCREENS.LEVEL_COMPLETE]: Object.freeze([
    SCREENS.LEVEL_INTRO,
    SCREENS.PLAYING,
    SCREENS.LEVEL_SELECT,
    SCREENS.CAMPAIGN_COMPLETE,
    SCREENS.TITLE,
    SCREENS.ERROR,
  ]),
  [SCREENS.GAME_OVER]: Object.freeze([
    SCREENS.LEVEL_INTRO,
    SCREENS.PLAYING,
    SCREENS.LEVEL_SELECT,
    SCREENS.TITLE,
    SCREENS.ERROR,
  ]),
  [SCREENS.CAMPAIGN_COMPLETE]: Object.freeze([
    SCREENS.LEVEL_SELECT,
    SCREENS.LEVEL_INTRO,
    SCREENS.TITLE,
    SCREENS.ERROR,
  ]),
  [SCREENS.ERROR]: Object.freeze([SCREENS.BOOT, SCREENS.TITLE]),
});

export function createDefaultSettings() {
  return {
    volume: 0.7,
    muted: false,
    reducedMotion: false,
    symbolGlyphs: true,
    logLevel: LOG_LEVELS.INFO,
  };
}

export function createDefaultLevelRecord() {
  return {
    bestScore: 0,
    bestTime: null,
    bestStars: 0,
    completions: 0,
    bestPressure: null,
  };
}

export function createDefaultProgress() {
  const levels = {};
  for (let id = 1; id <= TOTAL_LEVELS; id += 1) {
    levels[id] = createDefaultLevelRecord();
  }
  return {
    unlockedLevel: 1,
    levels,
  };
}

function clampVolume(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

function sanitizeSettings(partial, base) {
  const next = { ...base };
  if (!partial || typeof partial !== 'object') return next;
  if ('volume' in partial) next.volume = clampVolume(partial.volume, base.volume);
  if ('muted' in partial) next.muted = Boolean(partial.muted);
  if ('reducedMotion' in partial) next.reducedMotion = Boolean(partial.reducedMotion);
  if ('symbolGlyphs' in partial) next.symbolGlyphs = Boolean(partial.symbolGlyphs);
  if ('logLevel' in partial) next.logLevel = normalizeLogLevel(partial.logLevel, base.logLevel);
  return next;
}

function cloneProgress(progress) {
  const levels = {};
  for (let id = 1; id <= TOTAL_LEVELS; id += 1) {
    const rec = progress?.levels?.[id];
    levels[id] = {
      ...createDefaultLevelRecord(),
      ...(rec && typeof rec === 'object' ? rec : {}),
    };
  }
  const rawUnlocked = Number(progress?.unlockedLevel);
  const unlockedLevel = Number.isFinite(rawUnlocked)
    ? Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(rawUnlocked)))
    : 1;
  return { unlockedLevel, levels };
}

/**
 * Create a standalone state store instance.
 * @param {object} [options]
 * @param {object} [options.bus]
 * @param {object} [options.logger]
 * @param {object} [options.initialSettings]
 * @param {object} [options.initialProgress]
 */
export function createStateStore(options = {}) {
  const bus = options.bus ?? defaultBus;
  const log = options.logger ?? createLogger('stateStore');

  let screen = SCREENS.BOOT;
  let previousScreen = null;
  let activeLevelId = 1;
  let settings = sanitizeSettings(options.initialSettings, createDefaultSettings());
  let progress = cloneProgress(options.initialProgress ?? createDefaultProgress());
  let settingsOpen = false;
  let debugOpen = false;

  const subscribers = new Set();

  function snapshot() {
    return {
      screen,
      previousScreen,
      activeLevelId,
      settings: { ...settings },
      progress: cloneProgress(progress),
      settingsOpen,
      debugOpen,
    };
  }

  function notify(changeType, detail) {
    const snap = snapshot();
    for (const listener of subscribers) {
      try {
        listener(snap, changeType, detail);
      } catch (err) {
        log.error('State subscriber error', {
          changeType,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  function canTransition(toScreen) {
    if (!VALID_SCREENS.has(toScreen)) return false;
    if (toScreen === screen) return false;
    const allowed = SCREEN_TRANSITIONS[screen];
    return Array.isArray(allowed) && allowed.includes(toScreen);
  }

  function transition(toScreen, meta = {}) {
    const force = Boolean(meta && meta.force);
    if (!VALID_SCREENS.has(toScreen)) {
      log.warn(`Blocked transition to unknown screen: ${String(toScreen)}`);
      return { ok: false, from: screen, to: toScreen, reason: 'UNKNOWN_SCREEN' };
    }
    if (toScreen === screen) {
      return { ok: false, from: screen, to: toScreen, reason: 'SAME_SCREEN' };
    }
    if (!force && !canTransition(toScreen)) {
      log.warn(`Blocked invalid screen transition: ${screen} -> ${toScreen}`);
      return { ok: false, from: screen, to: toScreen, reason: 'INVALID_TRANSITION' };
    }

    const from = screen;
    previousScreen = from;
    screen = toScreen;

    const payload = { from, to: toScreen, meta: meta || {} };
    log.info(`Screen: ${from} -> ${toScreen}`);
    bus.emit('screen:change', payload);
    notify('screen', payload);
    return { ok: true, from, to: toScreen };
  }

  function setActiveLevel(levelId) {
    const num = Math.floor(Number(levelId));
    if (!Number.isFinite(num) || num < 1 || num > TOTAL_LEVELS) {
      log.warn(`Ignored invalid level id: ${String(levelId)}`);
      return false;
    }
    activeLevelId = num;
    const payload = { levelId: activeLevelId };
    bus.emit('level:active', payload);
    notify('level', payload);
    return true;
  }

  function updateSettings(partial) {
    const prev = settings;
    settings = sanitizeSettings(partial, prev);
    const payload = { settings: { ...settings }, prev };
    bus.emit('settings:change', payload);
    notify('settings', payload);
    return { ...settings };
  }

  function setProgress(nextProgress) {
    progress = cloneProgress(nextProgress);
    const payload = { progress: cloneProgress(progress) };
    bus.emit('progress:change', payload);
    notify('progress', payload);
    return cloneProgress(progress);
  }

  function recordLevelResult(levelId, result = {}) {
    const num = Math.floor(Number(levelId));
    if (!Number.isFinite(num) || num < 1 || num > TOTAL_LEVELS) return null;

    const current = progress.levels[num] ?? createDefaultLevelRecord();
    const score = Number.isFinite(result.score) ? Math.max(0, Math.round(result.score)) : 0;
    const time = Number.isFinite(result.time) && result.time >= 0 ? result.time : null;
    const stars = Number.isFinite(result.stars)
      ? Math.max(0, Math.min(3, Math.round(result.stars)))
      : 0;
    const peakPressure = Number.isFinite(result.pressure)
      ? Math.max(0, Math.min(100, result.pressure))
      : null;

    const updated = {
      bestScore: Math.max(current.bestScore, score),
      bestTime: time === null ? current.bestTime : current.bestTime === null ? time : Math.min(current.bestTime, time),
      bestStars: Math.max(current.bestStars, stars),
      completions: current.completions + 1,
      bestPressure:
        peakPressure === null
          ? current.bestPressure
          : current.bestPressure === null
            ? peakPressure
            : Math.min(current.bestPressure, peakPressure),
    };

    progress.levels[num] = updated;
    if (num < TOTAL_LEVELS) {
      progress.unlockedLevel = Math.max(progress.unlockedLevel, num + 1);
    }

    const payload = { levelId: num, record: { ...updated }, progress: cloneProgress(progress) };
    bus.emit('progress:change', payload);
    notify('progress', payload);
    return { ...updated };
  }

  function unlockAllLevels() {
    progress.unlockedLevel = TOTAL_LEVELS;
    const payload = { progress: cloneProgress(progress) };
    bus.emit('progress:change', payload);
    notify('progress', payload);
    return cloneProgress(progress);
  }

  function resetProgress() {
    progress = createDefaultProgress();
    const payload = { progress: cloneProgress(progress) };
    bus.emit('progress:change', payload);
    notify('progress', payload);
    return cloneProgress(progress);
  }

  function setSettingsOpen(open) {
    const next = Boolean(open);
    if (settingsOpen === next) return;
    settingsOpen = next;
    bus.emit('ui:settings', { open: settingsOpen });
    notify('settingsOpen', { open: settingsOpen });
  }

  function setDebugOpen(open) {
    const next = Boolean(open);
    if (debugOpen === next) return;
    debugOpen = next;
    bus.emit('ui:debug', { open: debugOpen });
    notify('debugOpen', { open: debugOpen });
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }

  return Object.freeze({
    getState: snapshot,
    getScreen: () => screen,
    getPreviousScreen: () => previousScreen,
    getActiveLevelId: () => activeLevelId,
    getSettings: () => ({ ...settings }),
    getProgress: () => cloneProgress(progress),
    isSettingsOpen: () => settingsOpen,
    isDebugOpen: () => debugOpen,
    canTransition,
    transition,
    setActiveLevel,
    updateSettings,
    setProgress,
    recordLevelResult,
    unlockAllLevels,
    resetProgress,
    setSettingsOpen,
    setDebugOpen,
    subscribe,
  });
}

/** Shared application state store singleton. */
export const stateStore = createStateStore();
