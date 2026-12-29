/**
 * Geyser Bobbin (G1543) — Diff-Cached HUD Updater
 * Mutates DOM nodes strictly when their displayed values actually change.
 */

import { WIND_STATES } from '../core/constants.js';
import { getPurgeCooldownRatio, canPurge } from '../engine/pressure.js';
import { getActiveSpool } from '../engine/graphState.js';
import { formatTime } from './screenManager.js';

export function createHud() {
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  const refs = {
    levelName: el('hud-level-name'),
    levelStage: el('hud-level-stage'),
    progress: el('hud-progress'),
    pressure: el('hud-pressure'),
    pressureValue: el('hud-pressure-value'),
    pressureFill: el('hud-pressure-fill'),
    pressureTrack: el('hud-pressure')?.querySelector('.pressure-meter__track') ?? null,
    pressureGrace: el('hud-pressure-grace'),
    spools: el('hud-spools'),
    wind: el('hud-wind'),
    windArrow: el('hud-wind-arrow'),
    windLabel: el('hud-wind-label'),
    timer: el('hud-timer'),
    score: el('hud-score'),
    combo: el('hud-combo'),
    purgeBtn: el('btn-purge'),
    purgeLabel: el('purge-label'),
    purgeFill: el('purge-cooldown-fill'),
    undoBtn: el('btn-undo'),
    switchSpoolBtn: el('btn-switch-spool'),
    muteBtn: el('btn-mute'),
    muteLabel: el('mute-label'),
  };

  const cache = new Map();
  const spoolChips = new Map();
  let lastSpoolLayoutKey = '';

  function setText(key, node, value) {
    if (!node || cache.get(key) === value) return;
    cache.set(key, value);
    node.textContent = value;
  }

  function setAttr(key, node, attr, value) {
    if (!node || cache.get(key) === value) return;
    cache.set(key, value);
    node.setAttribute(attr, value);
  }

  function rebuildSpoolChips(sim, onSelectSpool) {
    if (!refs.spools) return;
    refs.spools.replaceChildren();
    spoolChips.clear();

    for (let i = 0; i < sim.graph.spools.length; i += 1) {
      const spool = sim.graph.spools[i];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'spool-chip';
      chip.style.setProperty('--spool-color', spool.color);
      chip.dataset.spoolId = spool.id;

      const sym = document.createElement('span');
      sym.className = 'spool-chip__symbol';
      const val = document.createElement('span');

      chip.appendChild(sym);
      chip.appendChild(val);
      if (typeof onSelectSpool === 'function') {
        chip.addEventListener('click', () => onSelectSpool(i));
      }

      refs.spools.appendChild(chip);
      spoolChips.set(spool.id, { chip, sym, val });
    }
  }

  function update(sim, settings = {}, onSelectSpool = null) {
    if (!sim) return;

    const showGlyphs = settings.symbolGlyphs !== false;
    setAttr('muted-pressed', refs.muteBtn, 'aria-pressed', settings.muted ? 'true' : 'false');
    setText('mute-label', refs.muteLabel, settings.muted ? 'MUTE' : 'SFX');

    setText('levelName', refs.levelName, `L${sim.level.id}: ${sim.level.name}`);
    const stageText = sim.activeStageLabel || `Par ${formatTime(sim.level.parTime)}`;
    setText('levelStage', refs.levelStage, stageText);

    setText('progress', refs.progress, `${sim.graph.requiredWrapsDone}/${sim.graph.requiredWrapsTotal}`);

    // Pressure meter & grace chip
    const pVal = Math.round(sim.pressure.value);
    setAttr('pressureZone', refs.pressure, 'data-zone', sim.pressure.zone);
    setText('pressureValue', refs.pressureValue, `${pVal}%`);
    if (refs.pressureFill && cache.get('pressureWidth') !== pVal) {
      cache.set('pressureWidth', pVal);
      refs.pressureFill.style.width = `${pVal}%`;
      if (refs.pressureTrack) refs.pressureTrack.setAttribute('aria-valuenow', String(pVal));
    }
    if (refs.pressureGrace) {
      const showGrace = Boolean(sim.pressure.inGrace);
      if (cache.get('graceVis') !== showGrace) {
        cache.set('graceVis', showGrace);
        refs.pressureGrace.hidden = !showGrace;
      }
      if (showGrace) {
        setText('graceText', refs.pressureGrace, `${sim.pressure.graceRemaining.toFixed(1)}s`);
      }
    }

    // Spool meters
    const layoutKey = `${sim.level.id}:${sim.graph.spools.map((s) => s.id).join(',')}`;
    if (layoutKey !== lastSpoolLayoutKey) {
      lastSpoolLayoutKey = layoutKey;
      rebuildSpoolChips(sim, onSelectSpool);
    }

    const activeSpool = getActiveSpool(sim.graph);
    for (const spool of sim.graph.spools) {
      const entry = spoolChips.get(spool.id);
      if (!entry) continue;
      const active = activeSpool && activeSpool.id === spool.id;
      const empty = spool.thread <= 0 && !spool.locked;
      setAttr(`spool-act-${spool.id}`, entry.chip, 'data-active', active ? 'true' : 'false');
      setAttr(`spool-lck-${spool.id}`, entry.chip, 'data-locked', spool.locked ? 'true' : 'false');
      setAttr(`spool-emp-${spool.id}`, entry.chip, 'data-empty', empty ? 'true' : 'false');
      setText(`spool-sym-${spool.id}`, entry.sym, showGlyphs ? (spool.locked ? '🔒' : spool.symbol) : spool.id);
      setText(`spool-val-${spool.id}`, entry.val, spool.locked ? 'LOCK' : `${Math.round(spool.thread)}`);
    }

    // Wind chip
    if (refs.wind) {
      const windEnabled = Boolean(sim.wind && sim.wind.enabled);
      if (cache.get('windVis') !== windEnabled) {
        cache.set('windVis', windEnabled);
        refs.wind.hidden = !windEnabled;
      }
      if (windEnabled) {
        setAttr('windState', refs.wind, 'data-state', sim.wind.state);
        const dir = sim.wind.state === WIND_STATES.CALM ? sim.wind.nextDirection : sim.wind.activeDirection;
        const deg = Math.round(((dir?.angle ?? 0) * 180) / Math.PI);
        if (refs.windArrow && cache.get('windDeg') !== deg) {
          cache.set('windDeg', deg);
          refs.windArrow.style.transform = `rotate(${deg}deg)`;
        }
        const label =
          sim.wind.state === WIND_STATES.GUST
            ? dir.label
            : sim.wind.state === WIND_STATES.WARN
              ? `Next ${dir.label}`
              : 'Calm';
        setText('windLabel', refs.windLabel, label);
      }
    }

    // Timer, Score, Combo
    setText('timer', refs.timer, formatTime(sim.simTime));
    setText('score', refs.score, sim.scoring.score.toLocaleString());
    setText('combo', refs.combo, `x${sim.scoring.combo}`);
    setAttr('comboAttr', refs.combo, 'data-combo', String(sim.scoring.combo));

    // Purge cooldown & cost label
    const purgeCheck = canPurge(sim.pressure, activeSpool);
    const cdRatio = getPurgeCooldownRatio(sim.pressure);
    const cdPct = Math.round(cdRatio * 100);
    if (refs.purgeFill && cache.get('purgePct') !== cdPct) {
      cache.set('purgePct', cdPct);
      refs.purgeFill.style.width = `${cdPct}%`;
    }
    setAttr('purgeReady', refs.purgeBtn, 'data-ready', purgeCheck.ok ? 'true' : 'false');
    if (refs.purgeBtn && cache.get('purgeDisabled') !== !purgeCheck.ok) {
      cache.set('purgeDisabled', !purgeCheck.ok);
      refs.purgeBtn.disabled = !purgeCheck.ok;
    }
    const costTag = sim.pressure.purgeThreadCost > 0 ? ` (-${sim.pressure.purgeThreadCost})` : '';
    const pText =
      sim.pressure.purgeCooldownRemaining > 0.05
        ? `Purge ${sim.pressure.purgeCooldownRemaining.toFixed(1)}s`
        : `Purge${costTag}`;
    setText('purgeLabel', refs.purgeLabel, pText);

    // Undo / Switch buttons
    const canUndo = sim.graph.history.length > 0;
    if (refs.undoBtn && cache.get('undoDisabled') !== !canUndo) {
      cache.set('undoDisabled', !canUndo);
      refs.undoBtn.disabled = !canUndo;
    }
    const unlockedCount = sim.graph.spools.filter((s) => !s.locked).length;
    if (refs.switchSpoolBtn && cache.get('switchDisabled') !== unlockedCount <= 1) {
      cache.set('switchDisabled', unlockedCount <= 1);
      refs.switchSpoolBtn.disabled = unlockedCount <= 1;
    }
  }

  function resetCache() {
    cache.clear();
    lastSpoolLayoutKey = '';
  }

  return Object.freeze({
    update,
    resetCache,
  });
}
