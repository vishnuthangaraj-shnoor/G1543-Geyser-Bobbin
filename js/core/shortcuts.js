/**
 * Geyser Bobbin (G1543) — Keyboard Shortcut Dispatcher
 * Maps KEY_BINDINGS codes to semantic actions while ignoring held key repeats
 * and protecting text inputs.
 */

import { KEY_BINDINGS } from './constants.js';

function isEditableTarget(target) {
  if (!target || typeof target.tagName !== 'string') return false;
  const tag = target.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
}

/**
 * Create a keyboard shortcut listener.
 * @param {object} handlers
 * @param {Function} [handlers.onAction] - (actionName, event) => void
 */
export function createShortcuts(handlers = {}) {
  const onAction = typeof handlers.onAction === 'function' ? handlers.onAction : () => {};
  let attached = false;

  const lookup = new Map();
  for (const [action, codes] of Object.entries(KEY_BINDINGS)) {
    for (const code of codes) {
      lookup.set(code, action);
    }
  }

  function handleKeyDown(event) {
    if (!event) return;
    // Ignore held key repeats to prevent accidental double-actions.
    if (event.repeat) return;

    const code = event.code;
    const action = lookup.get(code);
    if (!action) return;

    // Never hijack typing inside form elements (except Escape / F2).
    if (isEditableTarget(event.target) && code !== 'Escape' && code !== 'F2') {
      return;
    }

    // Avoid hijacking browser shortcuts with Ctrl/Alt/Meta combos.
    if ((event.ctrlKey || event.metaKey || event.altKey) && code !== 'F2') {
      return;
    }

    if (
      action === 'UP' ||
      action === 'DOWN' ||
      action === 'LEFT' ||
      action === 'RIGHT' ||
      action === 'CONFIRM' ||
      action === 'SWITCH_SPOOL' ||
      action === 'DEBUG'
    ) {
      event.preventDefault();
    }

    onAction(action, event);
  }

  function attach() {
    if (attached || typeof window === 'undefined') return;
    window.addEventListener('keydown', handleKeyDown);
    attached = true;
  }

  function detach() {
    if (!attached || typeof window === 'undefined') return;
    window.removeEventListener('keydown', handleKeyDown);
    attached = false;
  }

  return Object.freeze({
    attach,
    detach,
    handleKeyDown,
  });
}
