/**
 * Geyser Bobbin (G1543) — Toggleable Debug Drawer
 * Displays filtered live logs, state stats, jump to Levels 1–5,
 * unlock all, force erupt, +20 pressure, clear logs, and JSON export.
 */

import { LOG_LEVELS } from '../core/constants.js';
import { logger } from '../core/logger.js';

export function createDebugPanel({
  onJumpLevel,
  onUnlockAll,
  onForceErupt,
  onAddPressure,
  getStats,
} = {}) {
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  const panel = el('debug-panel');
  const toggleBtn = el('btn-debug');
  const statsEl = el('debug-stats');
  const logsEl = el('debug-logs');

  let open = false;
  let filter = 'ALL';
  let unsubscribe = null;

  function matchesFilter(entry) {
    if (filter === 'ALL') return true;
    if (filter === 'DEBUG') return entry.level >= LOG_LEVELS.DEBUG;
    if (filter === 'INFO') return entry.level >= LOG_LEVELS.INFO;
    if (filter === 'WARN') return entry.level >= LOG_LEVELS.WARN;
    if (filter === 'ERROR') return entry.level >= LOG_LEVELS.ERROR;
    return true;
  }

  function appendLogRow(entry) {
    if (!logsEl || !matchesFilter(entry)) return;
    const row = document.createElement('div');
    row.className = 'debug-log-row';
    row.dataset.level = entry.levelName;
    const timePart = entry.iso.slice(11, 19);
    row.textContent = `[${timePart}][${entry.levelName}][${entry.tag}] ${entry.message}`;
    logsEl.appendChild(row);
    while (logsEl.childElementCount > 150) {
      logsEl.firstElementChild?.remove();
    }
    logsEl.scrollTop = logsEl.scrollHeight;
  }

  function rebuildLogs() {
    if (!logsEl) return;
    logsEl.replaceChildren();
    for (const entry of logger.getEntries()) {
      appendLogRow(entry);
    }
  }

  function updateStats() {
    if (!open || !statsEl || typeof getStats !== 'function') return;
    const s = getStats() || {};
    statsEl.replaceChildren();
    const pairs = [
      ['Screen', s.screen ?? '-'],
      ['FPS', s.fps !== undefined ? String(s.fps) : '-'],
      ['Level', s.levelId ? `L${s.levelId}` : '-'],
      ['Pressure', s.pressure !== undefined ? `${Math.round(s.pressure)}%` : '-'],
      ['Seams', s.seams ?? '-'],
      ['Particles', s.particles !== undefined ? String(s.particles) : '0'],
      ['Logs', String(logger.getCount())],
      ['Erupting', s.erupting !== undefined ? String(s.erupting) : '0'],
    ];
    for (const [k, v] of pairs) {
      const cell = document.createElement('div');
      cell.textContent = `${k}: ${v}`;
      statsEl.appendChild(cell);
    }
  }

  function setOpen(nextOpen) {
    open = Boolean(nextOpen);
    if (panel) panel.hidden = !open;
    if (toggleBtn) toggleBtn.setAttribute('aria-pressed', open ? 'true' : 'false');
    if (open) {
      rebuildLogs();
      updateStats();
    }
  }

  function bindEvents() {
    if (!panel) return;
    panel.addEventListener('click', (event) => {
      const btn = event.target.closest('button');
      if (!btn) return;

      const filterVal = btn.dataset.debugFilter;
      if (filterVal) {
        filter = filterVal;
        panel.querySelectorAll('[data-debug-filter]').forEach((node) => {
          node.dataset.active = node.dataset.debugFilter === filter ? 'true' : 'false';
        });
        rebuildLogs();
        return;
      }

      const action = btn.dataset.debugAction;
      if (action === 'jump-level') {
        onJumpLevel?.(Number(btn.dataset.level));
      } else if (action === 'unlock-all') {
        onUnlockAll?.();
      } else if (action === 'force-erupt') {
        onForceErupt?.();
      } else if (action === 'add-pressure') {
        onAddPressure?.(20);
      } else if (action === 'clear-logs') {
        logger.clear();
        rebuildLogs();
      } else if (action === 'export-logs') {
        logger.downloadJSON();
      }
    });

    unsubscribe = logger.subscribe((evt) => {
      if (!open) return;
      if (evt.type === 'clear') {
        rebuildLogs();
      } else if (evt.type === 'entry') {
        appendLogRow(evt.entry);
      }
    });
  }

  bindEvents();

  return Object.freeze({
    setOpen,
    isOpen: () => open,
    updateStats,
    destroy: () => {
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    },
  });
}
