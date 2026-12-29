/**
 * Geyser Bobbin (G1543) — Max-3 Non-Blocking Toast Notification Queue
 */

import { LIMITS } from '../core/constants.js';

export function createToasts({ maxVisible = LIMITS.MAX_TOASTS } = {}) {
  const container = typeof document !== 'undefined' ? document.getElementById('toast-stack') : null;
  const active = [];

  function removeToast(entry) {
    const idx = active.indexOf(entry);
    if (idx >= 0) active.splice(idx, 1);
    if (entry.timer) clearTimeout(entry.timer);
    if (entry.node && entry.node.parentNode) {
      entry.node.remove();
    }
  }

  function show(message, type = 'info', durationMs = 2800) {
    if (!container || !message) return;

    while (active.length >= maxVisible) {
      removeToast(active[0]);
    }

    const node = document.createElement('div');
    node.className = 'toast';
    node.dataset.type = type;
    node.textContent = String(message);

    const entry = { node, timer: null };
    entry.timer = setTimeout(() => removeToast(entry), Math.max(800, durationMs));
    node.addEventListener('click', () => removeToast(entry));

    container.appendChild(node);
    active.push(entry);
  }

  function clear() {
    while (active.length > 0) {
      removeToast(active[0]);
    }
  }

  return Object.freeze({
    show,
    info: (msg, ms) => show(msg, 'info', ms),
    success: (msg, ms) => show(msg, 'success', ms),
    warn: (msg, ms) => show(msg, 'warn', ms),
    error: (msg, ms) => show(msg, 'error', ms),
    clear,
  });
}
