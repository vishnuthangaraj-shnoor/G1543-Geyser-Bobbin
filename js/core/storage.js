/**
 * Geyser Bobbin (G1543) — Versioned Persistent Storage
 * Persists progress (levels 1–5) and user settings under localStorage key `geyser_bobbin_v1`.
 * Strictly validates every loaded field and falls back cleanly when unavailable or corrupted.
 */

import { LIMITS, LOG_LEVELS, PRESSURE, STORAGE_KEY, TOTAL_LEVELS } from './constants.js';
import { createLogger, normalizeLogLevel } from './logger.js';
import {
  createDefaultLevelRecord,
  createDefaultProgress,
  createDefaultSettings,
} from './stateStore.js';

export const SAVE_VERSION = 1;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toFiniteNonNegativeInt(value, fallback = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function toOptionalNonNegativeNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return value;
}

function toOptionalPressure(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(PRESSURE.MIN, Math.min(PRESSURE.MAX, value));
}

/**
 * Validate user settings object field-by-field.
 * @param {unknown} raw
 */
export function validateSettings(raw) {
  const defaults = createDefaultSettings();
  if (!isPlainObject(raw)) return defaults;

  const volume =
    typeof raw.volume === 'number' && Number.isFinite(raw.volume)
      ? Math.max(0, Math.min(1, raw.volume))
      : defaults.volume;

  const muted = typeof raw.muted === 'boolean' ? raw.muted : defaults.muted;
  const reducedMotion =
    typeof raw.reducedMotion === 'boolean' ? raw.reducedMotion : defaults.reducedMotion;
  const symbolGlyphs =
    typeof raw.symbolGlyphs === 'boolean' ? raw.symbolGlyphs : defaults.symbolGlyphs;

  const validLogLevel =
    (typeof raw.logLevel === 'number' && Number.isFinite(raw.logLevel)) ||
    typeof raw.logLevel === 'string'
      ? normalizeLogLevel(raw.logLevel, defaults.logLevel)
      : defaults.logLevel;

  const logLevel =
    validLogLevel >= LOG_LEVELS.DEBUG && validLogLevel <= LOG_LEVELS.OFF
      ? validLogLevel
      : defaults.logLevel;

  return { volume, muted, reducedMotion, symbolGlyphs, logLevel };
}

/**
 * Validate a single level record field-by-field.
 * @param {unknown} raw
 */
export function validateLevelRecord(raw) {
  const defaults = createDefaultLevelRecord();
  if (!isPlainObject(raw)) return defaults;

  const bestScore = toFiniteNonNegativeInt(raw.bestScore, defaults.bestScore);
  const bestTime = toOptionalNonNegativeNumber(raw.bestTime);
  const bestStars = Math.min(
    LIMITS.STARS_PER_LEVEL,
    toFiniteNonNegativeInt(raw.bestStars, defaults.bestStars)
  );
  const completions = toFiniteNonNegativeInt(raw.completions, defaults.completions);
  const bestPressure = toOptionalPressure(raw.bestPressure);

  return { bestScore, bestTime, bestStars, completions, bestPressure };
}

/**
 * Validate campaign progress object across levels 1–5.
 * @param {unknown} raw
 */
export function validateProgress(raw) {
  const defaults = createDefaultProgress();
  if (!isPlainObject(raw)) return defaults;

  const rawUnlocked =
    typeof raw.unlockedLevel === 'number' && Number.isFinite(raw.unlockedLevel)
      ? Math.floor(raw.unlockedLevel)
      : defaults.unlockedLevel;
  const unlockedLevel = Math.max(1, Math.min(TOTAL_LEVELS, rawUnlocked));

  const rawLevels = isPlainObject(raw.levels) ? raw.levels : {};
  const levels = {};
  for (let id = 1; id <= TOTAL_LEVELS; id += 1) {
    levels[id] = validateLevelRecord(rawLevels[id] ?? rawLevels[String(id)]);
  }

  return { unlockedLevel, levels };
}

/**
 * Build a fresh default save payload.
 */
export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    updatedAt: null,
    progress: createDefaultProgress(),
    settings: createDefaultSettings(),
  };
}

/**
 * Validate an entire parsed save payload. Falls back cleanly on version mismatch or corruption.
 * @param {unknown} raw
 */
export function validateSaveData(raw) {
  if (!isPlainObject(raw) || raw.version !== SAVE_VERSION) {
    return createDefaultSave();
  }

  const updatedAt =
    typeof raw.updatedAt === 'string' && raw.updatedAt.length <= 64 ? raw.updatedAt : null;

  return {
    version: SAVE_VERSION,
    updatedAt,
    progress: validateProgress(raw.progress),
    settings: validateSettings(raw.settings),
  };
}

function getDefaultBackend() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Safely test whether a Storage-like backend can be read/written.
 * @param {Storage|null} backend
 * @returns {boolean}
 */
export function isStorageAvailable(backend) {
  if (!backend) return false;
  const probeKey = `${STORAGE_KEY}__probe`;
  try {
    backend.setItem(probeKey, '1');
    const ok = backend.getItem(probeKey) === '1';
    backend.removeItem(probeKey);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Create a versioned storage wrapper.
 * @param {object} [options]
 * @param {Storage|null} [options.backend]
 * @param {string} [options.key=STORAGE_KEY]
 * @param {object} [options.logger]
 */
export function createStorage(options = {}) {
  const key = typeof options.key === 'string' && options.key ? options.key : STORAGE_KEY;
  const log = options.logger ?? createLogger('storage');
  const backend = options.backend !== undefined ? options.backend : getDefaultBackend();
  const available = isStorageAvailable(backend);

  function load() {
    if (!available) {
      log.warn('Storage unavailable; using defaults');
      return createDefaultSave();
    }

    let rawText = null;
    try {
      rawText = backend.getItem(key);
    } catch (err) {
      log.warn('Storage read failed; using defaults', {
        error: err instanceof Error ? err.message : String(err),
      });
      return createDefaultSave();
    }

    if (!rawText) {
      return createDefaultSave();
    }

    try {
      const parsed = JSON.parse(rawText);
      if (!isPlainObject(parsed) || parsed.version !== SAVE_VERSION) {
        log.warn('Save data invalid or version mismatch; using defaults');
        return createDefaultSave();
      }
      return validateSaveData(parsed);
    } catch (err) {
      log.warn('Corrupted save JSON; falling back to defaults', {
        error: err instanceof Error ? err.message : String(err),
      });
      return createDefaultSave();
    }
  }

  function save({ progress, settings } = {}) {
    if (!available) return false;

    const existing = load();
    const payload = {
      version: SAVE_VERSION,
      updatedAt: new Date().toISOString(),
      progress: progress !== undefined ? validateProgress(progress) : existing.progress,
      settings: settings !== undefined ? validateSettings(settings) : existing.settings,
    };

    try {
      backend.setItem(key, JSON.stringify(payload));
      return true;
    } catch (err) {
      log.warn('Storage write failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }

  function saveProgress(progress) {
    return save({ progress });
  }

  function saveSettings(settings) {
    return save({ settings });
  }

  function clear() {
    if (!available) return false;
    try {
      backend.removeItem(key);
      return true;
    } catch (err) {
      log.warn('Storage clear failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }

  return Object.freeze({
    key,
    version: SAVE_VERSION,
    isAvailable: () => available,
    load,
    save,
    saveProgress,
    saveSettings,
    clear,
  });
}

/** Shared application storage singleton. */
export const storage = createStorage();
