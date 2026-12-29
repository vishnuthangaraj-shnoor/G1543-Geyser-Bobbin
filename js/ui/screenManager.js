/**
 * Geyser Bobbin (G1543) — Screen Manager & Dynamic Level Select Cards
 */

import { SCREENS } from '../core/constants.js';
import { LEVELS } from '../levels/index.js';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--';
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function renderStarsText(stars, total = 3) {
  const filled = Math.max(0, Math.min(total, Math.round(Number(stars) || 0)));
  return '★'.repeat(filled) + '☆'.repeat(total - filled);
}

/**
 * Create the screen visibility & Level Select / Intro card controller.
 */
export function createScreenManager({ onSelectLevel } = {}) {
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  const screens = {
    [SCREENS.TITLE]: el('screen-title'),
    [SCREENS.LEVEL_SELECT]: el('screen-level-select'),
    [SCREENS.LEVEL_INTRO]: el('screen-level-intro'),
    [SCREENS.ERROR]: el('screen-error'),
  };

  const modals = {
    [SCREENS.PAUSED]: el('modal-pause'),
    [SCREENS.LEVEL_COMPLETE]: el('modal-level-complete'),
    [SCREENS.GAME_OVER]: el('modal-game-over'),
    [SCREENS.CAMPAIGN_COMPLETE]: el('modal-campaign-complete'),
  };

  const levelGrid = el('level-select-grid');
  const introNum = el('intro-level-num');
  const introTitle = el('intro-level-title');
  const introDesc = el('intro-level-desc');
  const introStats = el('intro-level-stats');

  function makeStatRow(label, value) {
    const row = document.createElement('div');
    row.className = 'stat-row';
    const span = document.createElement('span');
    span.textContent = label;
    const strong = document.createElement('strong');
    strong.textContent = value;
    row.appendChild(span);
    row.appendChild(strong);
    return row;
  }

  function renderLevelSelect(progress) {
    if (!levelGrid) return;
    levelGrid.replaceChildren();
    const unlocked = progress?.unlockedLevel ?? 1;

    for (const lvl of LEVELS) {
      const rec = progress?.levels?.[lvl.id] ?? {};
      const isLocked = lvl.id > unlocked;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'level-card';
      card.disabled = isLocked;
      card.setAttribute('role', 'listitem');
      card.dataset.levelId = String(lvl.id);

      const top = document.createElement('div');
      const num = document.createElement('div');
      num.className = 'level-card__num';
      num.textContent = isLocked ? `Level ${lvl.id} • Locked` : `Level ${lvl.id}`;
      const title = document.createElement('div');
      title.className = 'level-card__title';
      title.textContent = lvl.name;
      top.appendChild(num);
      top.appendChild(title);

      const stars = document.createElement('div');
      stars.className = 'level-card__stars';
      stars.textContent = isLocked ? '🔒' : renderStarsText(rec.bestStars || 0);

      const meta = document.createElement('div');
      meta.className = 'level-card__meta';
      if (isLocked) {
        meta.textContent = `Clear L${lvl.id - 1} to unlock`;
      } else {
        const bestScore = rec.bestScore ? rec.bestScore.toLocaleString() : '—';
        const bestTime = formatTime(rec.bestTime);
        meta.textContent = `Best: ${bestScore}\nTime: ${bestTime}`;
      }

      card.appendChild(top);
      card.appendChild(stars);
      card.appendChild(meta);

      if (!isLocked && typeof onSelectLevel === 'function') {
        card.addEventListener('click', () => onSelectLevel(lvl.id));
      }

      levelGrid.appendChild(card);
    }
  }

  function renderLevelIntro(level) {
    if (!level) return;
    if (introNum) introNum.textContent = `Level ${level.id} • ${level.subtitle || ''}`;
    if (introTitle) introTitle.textContent = level.name;
    if (introDesc) introDesc.textContent = level.description || '';
    if (introStats) {
      introStats.replaceChildren();
      const targetEdges = level.edges.filter((e) => !e.optional && e.required !== false).length;
      const totalWraps = level.edges
        .filter((e) => !e.optional && e.required !== false)
        .reduce((acc, e) => acc + Math.max(1, Number(e.targetWraps) || 1), 0);

      introStats.appendChild(makeStatRow('Target Seams', `${targetEdges} (${totalWraps} wraps)`));
      introStats.appendChild(makeStatRow('Spools', String(level.spools.length)));
      introStats.appendChild(makeStatRow('Geysers', String(level.geysers.length)));
      introStats.appendChild(
        makeStatRow('Purge Cost', level.pressure?.purgeThreadCost ? `${level.pressure.purgeThreadCost} thread` : 'Free')
      );
      introStats.appendChild(makeStatRow('Wind Gusts', level.wind?.enabled ? 'Active' : 'Calm'));
      introStats.appendChild(makeStatRow('Par Time', formatTime(level.parTime)));
    }
  }

  function sync(screen, { progress, activeLevel } = {}) {
    for (const [key, node] of Object.entries(screens)) {
      if (node) node.hidden = key !== screen;
    }
    for (const [key, node] of Object.entries(modals)) {
      if (node) node.hidden = key !== screen;
    }

    if (screen === SCREENS.LEVEL_SELECT) {
      renderLevelSelect(progress);
    } else if (screen === SCREENS.LEVEL_INTRO) {
      renderLevelIntro(activeLevel);
    }
  }

  return Object.freeze({
    sync,
    renderLevelSelect,
    renderLevelIntro,
  });
}
