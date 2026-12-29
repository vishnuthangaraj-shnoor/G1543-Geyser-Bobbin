/**
 * Geyser Bobbin (G1543) — Safe Pub/Sub Event Bus
 * Pure ES module with unsubscribe support and per-listener error isolation.
 */

import { createLogger } from './logger.js';

/**
 * Create a standalone event bus instance.
 * @param {object} [options]
 * @param {object} [options.logger]
 */
export function createEventBus(options = {}) {
  const log = options.logger ?? createLogger('eventBus');
  /** @type {Map<string, Set<Function>>} */
  const channels = new Map();

  function on(event, listener) {
    if (typeof event !== 'string' || !event || typeof listener !== 'function') {
      return () => {};
    }
    let set = channels.get(event);
    if (!set) {
      set = new Set();
      channels.set(event, set);
    }
    set.add(listener);
    return () => off(event, listener);
  }

  function once(event, listener) {
    if (typeof event !== 'string' || !event || typeof listener !== 'function') {
      return () => {};
    }
    const wrapper = (payload) => {
      off(event, wrapper);
      listener(payload);
    };
    return on(event, wrapper);
  }

  function off(event, listener) {
    const set = channels.get(event);
    if (!set) return;
    set.delete(listener);
    if (set.size === 0) {
      channels.delete(event);
    }
  }

  function emit(event, payload) {
    const set = channels.get(event);
    if (!set || set.size === 0) return 0;

    // Snapshot listeners so subscribe/unsubscribe during emit is safe.
    const snapshot = Array.from(set);
    let invoked = 0;
    for (const listener of snapshot) {
      if (!set.has(listener)) continue;
      invoked += 1;
      try {
        listener(payload);
      } catch (err) {
        log.error(`Listener error on "${event}"`, {
          event,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return invoked;
  }

  function clear(event) {
    if (event === undefined) {
      channels.clear();
      return;
    }
    channels.delete(event);
  }

  function listenerCount(event) {
    if (event === undefined) {
      let total = 0;
      for (const set of channels.values()) total += set.size;
      return total;
    }
    const set = channels.get(event);
    return set ? set.size : 0;
  }

  return Object.freeze({
    on,
    once,
    off,
    emit,
    clear,
    listenerCount,
  });
}

/** Shared application event bus singleton. */
export const eventBus = createEventBus();
