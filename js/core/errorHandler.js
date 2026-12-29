/**
 * Geyser Bobbin (G1543) — Global Error Handler & Safe Boot Fallback
 * Captures uncaught errors and rejected promises, deduplicates repeats,
 * logs them through the shared logger, and shows a safe UI fallback.
 */

import { createLogger } from './logger.js';

const DEFAULT_DEDUPE_WINDOW_MS = 5000;
const MAX_DEDUPE_ENTRIES = 128;

/**
 * Normalize an unknown thrown value into a structured summary.
 * @param {unknown} err
 * @returns {{ name: string, message: string, stack: string }}
 */
export function normalizeError(err) {
  if (err instanceof Error) {
    return {
      name: err.name || 'Error',
      message: err.message || 'Unknown error',
      stack: typeof err.stack === 'string' ? err.stack : '',
    };
  }
  if (typeof err === 'string') {
    return { name: 'Error', message: err, stack: '' };
  }
  if (err && typeof err === 'object') {
    const message = typeof err.message === 'string' ? err.message : String(err);
    const name = typeof err.name === 'string' ? err.name : 'Error';
    const stack = typeof err.stack === 'string' ? err.stack : '';
    return { name, message, stack };
  }
  return { name: 'Error', message: String(err ?? 'Unknown error'), stack: '' };
}

/**
 * Populate and reveal the built-in error fallback overlay using textContent only.
 * @param {object} info
 * @param {string} [info.title]
 * @param {string} info.message
 * @param {string} [info.stack]
 * @param {string} [info.source]
 */
export function showDomErrorFallback(info) {
  if (typeof document === 'undefined') return false;
  const screen = document.getElementById('screen-error');
  const titleEl = document.getElementById('error-title');
  const detailsEl = document.getElementById('error-details');
  if (!screen) return false;

  if (titleEl && info.title) {
    titleEl.textContent = info.title;
  }

  if (detailsEl) {
    const lines = [];
    if (info.source) lines.push(`Source: ${info.source}`);
    lines.push(info.message || 'An unexpected error occurred.');
    if (info.stack) {
      lines.push('');
      lines.push(info.stack);
    }
    detailsEl.textContent = lines.join('\n');
  }

  screen.hidden = false;
  return true;
}

/**
 * Create a global crash-safety controller.
 * @param {object} [options]
 * @param {number} [options.dedupeWindowMs=5000]
 * @param {Function} [options.onFallback]
 * @param {Function} [options.onError]
 * @param {object} [options.logger]
 */
export function createErrorHandler(options = {}) {
  const log = options.logger ?? createLogger('errorHandler');
  const dedupeWindowMs = Math.max(0, Number(options.dedupeWindowMs ?? DEFAULT_DEDUPE_WINDOW_MS));
  const onFallback = typeof options.onFallback === 'function' ? options.onFallback : showDomErrorFallback;
  const onError = typeof options.onError === 'function' ? options.onError : null;

  const recent = new Map();
  let installed = false;
  let bootComplete = false;
  let fallbackShown = false;
  let totalErrors = 0;
  let dedupedCount = 0;

  function makeKey(normalized, source) {
    const stackTop = normalized.stack ? normalized.stack.split('\n')[0] : '';
    return `${source}|${normalized.name}|${normalized.message}|${stackTop}`;
  }

  function pruneDedupeMap(now) {
    if (recent.size < MAX_DEDUPE_ENTRIES) return;
    for (const [key, entry] of recent.entries()) {
      if (now - entry.lastSeen > dedupeWindowMs) {
        recent.delete(key);
      }
    }
    if (recent.size >= MAX_DEDUPE_ENTRIES) {
      const oldestKey = recent.keys().next().value;
      if (oldestKey !== undefined) recent.delete(oldestKey);
    }
  }

  function showFallback(info) {
    if (fallbackShown) return;
    fallbackShown = true;
    try {
      onFallback(info);
    } catch {
      // Never throw from inside the fallback path.
    }
  }

  function reportError(err, source = 'runtime', { fatal = false } = {}) {
    const normalized = normalizeError(err);
    const now = Date.now();
    const key = makeKey(normalized, source);
    const existing = recent.get(key);

    if (existing && now - existing.lastSeen <= dedupeWindowMs) {
      existing.count += 1;
      existing.lastSeen = now;
      dedupedCount += 1;
      return { deduplicated: true, count: existing.count, error: normalized };
    }

    pruneDedupeMap(now);
    recent.set(key, { count: 1, lastSeen: now });
    totalErrors += 1;

    log.error(`${source}: ${normalized.message}`, {
      name: normalized.name,
      stack: normalized.stack || undefined,
      fatal: Boolean(fatal),
      bootComplete,
    });

    if (onError) {
      try {
        onError({ source, error: normalized, fatal: Boolean(fatal), bootComplete });
      } catch {
        // Isolate observer errors.
      }
    }

    if (fatal || !bootComplete) {
      showFallback({
        title: !bootComplete ? 'Boot Failed' : 'Something went wrong',
        source,
        message: `${normalized.name}: ${normalized.message}`,
        stack: normalized.stack,
      });
    }

    return { deduplicated: false, count: 1, error: normalized };
  }

  function handleWindowError(event) {
    if (!event) return;
    const isResourceError = !event.error && event.target && event.target !== window;
    if (isResourceError) {
      const targetName = event.target.tagName || 'resource';
      const src = event.target.src || event.target.href || '';
      reportError(new Error(`Failed to load ${targetName}${src ? `: ${src}` : ''}`), 'resource');
      return;
    }

    const source = event.filename
      ? `${event.filename}:${event.lineno || 0}:${event.colno || 0}`
      : 'window.error';
    reportError(event.error || event.message || 'Uncaught error', source);
  }

  function handleUnhandledRejection(event) {
    const reason = event && 'reason' in event ? event.reason : 'Unhandled promise rejection';
    reportError(reason, 'unhandledrejection');
  }

  function install() {
    if (installed || typeof window === 'undefined') return;
    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    installed = true;
    log.debug('Global error handlers installed');
  }

  function uninstall() {
    if (!installed || typeof window === 'undefined') return;
    window.removeEventListener('error', handleWindowError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    installed = false;
  }

  return Object.freeze({
    install,
    uninstall,
    markBootComplete: () => {
      bootComplete = true;
      log.debug('Boot marked complete');
    },
    isBootComplete: () => bootComplete,
    hasShownFallback: () => fallbackShown,
    reportError,
    showFallback,
    getStats: () => ({ totalErrors, dedupedCount, uniqueTracked: recent.size }),
    resetStats: () => {
      recent.clear();
      totalErrors = 0;
      dedupedCount = 0;
      fallbackShown = false;
    },
  });
}

/** Shared global error handler singleton. */
export const errorHandler = createErrorHandler();
