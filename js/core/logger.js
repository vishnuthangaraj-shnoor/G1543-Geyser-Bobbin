/**
 * Geyser Bobbin (G1543) — Ring-Buffer Logger
 * Pure ES module with zero DOM requirement (works in browser and Node).
 */

import { GAME_ID, LIMITS, LOG_LEVELS } from './constants.js';

const LEVEL_NAMES = Object.freeze({
  [LOG_LEVELS.DEBUG]: 'DEBUG',
  [LOG_LEVELS.INFO]: 'INFO',
  [LOG_LEVELS.WARN]: 'WARN',
  [LOG_LEVELS.ERROR]: 'ERROR',
  [LOG_LEVELS.OFF]: 'OFF',
});

const NAME_TO_LEVEL = Object.freeze({
  DEBUG: LOG_LEVELS.DEBUG,
  INFO: LOG_LEVELS.INFO,
  WARN: LOG_LEVELS.WARN,
  WARNING: LOG_LEVELS.WARN,
  ERROR: LOG_LEVELS.ERROR,
  OFF: LOG_LEVELS.OFF,
});

const MAX_DEPTH = 6;

/**
 * Normalize a log level number or string into a valid LOG_LEVELS integer.
 * @param {number|string} level
 * @param {number} [fallback=LOG_LEVELS.INFO]
 * @returns {number}
 */
export function normalizeLogLevel(level, fallback = LOG_LEVELS.INFO) {
  if (typeof level === 'number' && Number.isFinite(level)) {
    if (level <= LOG_LEVELS.DEBUG) return LOG_LEVELS.DEBUG;
    if (level >= LOG_LEVELS.OFF) return LOG_LEVELS.OFF;
    return Math.round(level);
  }
  if (typeof level === 'string') {
    const mapped = NAME_TO_LEVEL[level.trim().toUpperCase()];
    if (mapped !== undefined) return mapped;
  }
  return fallback;
}

/**
 * Return the uppercase label for a numeric log level.
 * @param {number} level
 * @returns {string}
 */
export function getLogLevelName(level) {
  return LEVEL_NAMES[normalizeLogLevel(level)] || 'INFO';
}

/**
 * Prepare any value for safe JSON serialization (handles cycles, Errors, BigInts, Maps, Sets).
 * @param {unknown} value
 * @param {WeakSet<object>} [seen]
 * @param {number} [depth=0]
 * @returns {unknown}
 */
function toSafeValue(value, seen = new WeakSet(), depth = 0) {
  if (value === null || value === undefined) return value;
  const type = typeof value;
  if (type === 'string' || type === 'boolean') return value;
  if (type === 'number') return Number.isFinite(value) ? value : String(value);
  if (type === 'bigint') return `${value.toString()}n`;
  if (type === 'symbol') return value.toString();
  if (type === 'function') return `[Function ${value.name || 'anonymous'}]`;

  if (depth >= MAX_DEPTH) return '[MaxDepth]';

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: typeof value.stack === 'string' ? value.stack : undefined,
    };
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  }

  if (typeof value === 'object') {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);

    if (Array.isArray(value)) {
      return value.map((item) => toSafeValue(item, seen, depth + 1));
    }

    if (value instanceof Map) {
      const obj = {};
      for (const [k, v] of value.entries()) {
        obj[String(k)] = toSafeValue(v, seen, depth + 1);
      }
      return { __type: 'Map', entries: obj };
    }

    if (value instanceof Set) {
      return {
        __type: 'Set',
        values: Array.from(value.values(), (item) => toSafeValue(item, seen, depth + 1)),
      };
    }

    // Avoid walking DOM nodes deeply.
    if (typeof value.nodeType === 'number' && typeof value.nodeName === 'string') {
      return `[DOM ${value.nodeName}]`;
    }

    const out = {};
    for (const key of Object.keys(value)) {
      out[key] = toSafeValue(value[key], seen, depth + 1);
    }
    return out;
  }

  return String(value);
}

/**
 * Safely serialize any value into JSON without throwing.
 * @param {unknown} value
 * @param {number} [space=0]
 * @returns {string}
 */
export function safeStringify(value, space = 0) {
  try {
    return JSON.stringify(toSafeValue(value), null, space);
  } catch {
    return '"[Unserializable]"';
  }
}

/**
 * Create a standalone ring-buffer logger instance.
 * @param {object} [options]
 * @param {number} [options.capacity=LIMITS.LOG_BUFFER_SIZE]
 * @param {number|string} [options.level=LOG_LEVELS.INFO]
 * @param {boolean} [options.consoleMirror=false]
 */
export function createLoggerSystem(options = {}) {
  const capacity = Math.max(1, Math.floor(options.capacity ?? LIMITS.LOG_BUFFER_SIZE));
  let minLevel = normalizeLogLevel(options.level ?? LOG_LEVELS.INFO);
  let consoleMirror = Boolean(options.consoleMirror);

  const ring = new Array(capacity);
  let writeIndex = 0;
  let count = 0;
  let nextId = 1;

  const listeners = new Set();
  const throttleMap = new Map();

  function notify(event) {
    for (const listener of listeners) {
      try {
        listener(event);
      } catch {
        // Isolate subscriber failures so logging never disrupts gameplay.
      }
    }
  }

  function mirrorToConsole(entry) {
    if (!consoleMirror || typeof console === 'undefined') return;
    const prefix = `[${entry.levelName}][${entry.tag}] ${entry.message}`;
    if (entry.level >= LOG_LEVELS.ERROR && typeof console.error === 'function') {
      entry.data !== undefined ? console.error(prefix, entry.data) : console.error(prefix);
    } else if (entry.level >= LOG_LEVELS.WARN && typeof console.warn === 'function') {
      entry.data !== undefined ? console.warn(prefix, entry.data) : console.warn(prefix);
    } else if (entry.level >= LOG_LEVELS.INFO && typeof console.info === 'function') {
      entry.data !== undefined ? console.info(prefix, entry.data) : console.info(prefix);
    } else if (typeof console.debug === 'function') {
      entry.data !== undefined ? console.debug(prefix, entry.data) : console.debug(prefix);
    }
  }

  function write(level, tag, message, data) {
    const normalized = normalizeLogLevel(level, LOG_LEVELS.INFO);
    if (normalized === LOG_LEVELS.OFF || normalized < minLevel) {
      return null;
    }

    const now = Date.now();
    const safeData = data === undefined ? undefined : toSafeValue(data);
    const entry = Object.freeze({
      id: nextId++,
      ts: now,
      iso: new Date(now).toISOString(),
      level: normalized,
      levelName: getLogLevelName(normalized),
      tag: String(tag || 'app'),
      message: String(message ?? ''),
      data: safeData,
    });

    ring[writeIndex] = entry;
    writeIndex = (writeIndex + 1) % capacity;
    if (count < capacity) count += 1;

    mirrorToConsole(entry);
    notify({ type: 'entry', entry });
    return entry;
  }

  function throttled(throttleKey, intervalMs, level, tag, message, data) {
    const key = `${tag}::${throttleKey}`;
    const now = Date.now();
    const last = throttleMap.get(key) ?? 0;
    const minInterval = Math.max(0, Number(intervalMs) || 0);
    if (now - last < minInterval) {
      return null;
    }
    throttleMap.set(key, now);
    return write(level, tag, message, data);
  }

  function getEntries() {
    const result = new Array(count);
    const start = count < capacity ? 0 : writeIndex;
    for (let i = 0; i < count; i += 1) {
      result[i] = ring[(start + i) % capacity];
    }
    return result;
  }

  function getFilteredEntries(levelFilter = LOG_LEVELS.DEBUG) {
    const threshold = normalizeLogLevel(levelFilter, LOG_LEVELS.DEBUG);
    if (threshold <= LOG_LEVELS.DEBUG) return getEntries();
    return getEntries().filter((entry) => entry.level >= threshold);
  }

  function clear() {
    ring.fill(undefined);
    writeIndex = 0;
    count = 0;
    throttleMap.clear();
    notify({ type: 'clear' });
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function exportJSON(pretty = true) {
    const payload = {
      gameId: GAME_ID,
      exportedAt: new Date().toISOString(),
      capacity,
      count,
      level: getLogLevelName(minLevel),
      entries: getEntries(),
    };
    return safeStringify(payload, pretty ? 2 : 0);
  }

  function downloadJSON(filename = `geyser-bobbin-logs-${Date.now()}.json`) {
    if (
      typeof document === 'undefined' ||
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      return false;
    }
    const json = exportJSON(true);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }

  function createScopedLogger(tag) {
    const scopeTag = String(tag || 'app');
    return Object.freeze({
      debug: (message, data) => write(LOG_LEVELS.DEBUG, scopeTag, message, data),
      info: (message, data) => write(LOG_LEVELS.INFO, scopeTag, message, data),
      warn: (message, data) => write(LOG_LEVELS.WARN, scopeTag, message, data),
      error: (message, data) => write(LOG_LEVELS.ERROR, scopeTag, message, data),
      throttled: (key, intervalMs, level, message, data) =>
        throttled(key, intervalMs, level, scopeTag, message, data),
    });
  }

  return Object.freeze({
    capacity,
    getLevel: () => minLevel,
    setLevel: (level) => {
      minLevel = normalizeLogLevel(level, minLevel);
      notify({ type: 'level', level: minLevel, levelName: getLogLevelName(minLevel) });
    },
    setConsoleMirror: (enabled) => {
      consoleMirror = Boolean(enabled);
    },
    log: write,
    debug: (tag, message, data) => write(LOG_LEVELS.DEBUG, tag, message, data),
    info: (tag, message, data) => write(LOG_LEVELS.INFO, tag, message, data),
    warn: (tag, message, data) => write(LOG_LEVELS.WARN, tag, message, data),
    error: (tag, message, data) => write(LOG_LEVELS.ERROR, tag, message, data),
    throttled,
    createLogger: createScopedLogger,
    subscribe,
    getEntries,
    getFilteredEntries,
    getCount: () => count,
    clear,
    exportJSON,
    downloadJSON,
  });
}

/** Shared application logger singleton. */
export const logger = createLoggerSystem({
  capacity: LIMITS.LOG_BUFFER_SIZE,
  level: LOG_LEVELS.INFO,
  consoleMirror: false,
});

/** Convenience helper to obtain a module-tagged logger. */
export function createLogger(tag) {
  return logger.createLogger(tag);
}
