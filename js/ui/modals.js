/**
 * Geyser Bobbin (G1543) — Modals Controller
 * Populates Level Complete, Game Over, Campaign Complete, and Settings dialogs.
 */

import { LIMITS, LOSS_REASONS, TOTAL_LEVELS } from '../core/constants.js';
import { LEVELS } from '../levels/index.js';
import { formatTime, renderStarsText } from './screenManager.js';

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

export function createModals({ onSettingChange, onResetProgress } = {}) {
  const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

  const refs = {
    completeTitle: el('complete-title'),
    completeStars: el('complete-stars'),
    completeBreakdown: el('complete-breakdown'),
    completeNextBtn: el('btn-complete-next'),

    gameoverReason: el('gameover-reason'),
    gameoverStats: el('gameover-stats'),

    campaignStars: el('campaign-stars'),
    campaignSummary: el('campaign-summary'),

    settingsModal: el('modal-settings'),
    settingVolume: el('setting-volume'),
    settingMute: el('setting-mute'),
    settingReducedMotion: el('setting-reduced-motion'),
    settingGlyphs: el('setting-glyphs'),
    settingLogLevel: el('setting-log-level'),
    resetBtn: el('btn-settings-reset'),
  };

  let resetConfirmTimer = null;
  let resetArmed = false;

  function populateLevelComplete(level, breakdown, { elapsedTime, peakPressure, hasNextLevel } = {}) {
    if (refs.completeTitle) {
      refs.completeTitle.textContent = `L${level?.id ?? ''} Sealed: ${level?.name ?? ''}`;
    }
    if (refs.completeStars) {
      refs.completeStars.textContent = renderStarsText(breakdown?.stars ?? 1);
    }
    if (refs.completeBreakdown && breakdown) {
      refs.completeBreakdown.replaceChildren(
        makeStatRow('Total Score', breakdown.score.toLocaleString()),
        makeStatRow('Wrap & Seal Points', `+${(breakdown.wrapPoints + breakdown.edgeBonus).toLocaleString()}`),
        makeStatRow('Tailwind Bonus', `+${breakdown.tailwindBonus}`),
        makeStatRow('Close-Call / Stage', `+${breakdown.closeCallBonus + breakdown.stageBonus}`),
        makeStatRow('Time Bonus', `+${breakdown.timeBonus} (${formatTime(elapsedTime)})`),
        makeStatRow('Thread / Pressure Bonus', `+${breakdown.threadBonus + breakdown.pressureBonus}`),
        makeStatRow('Penalties', breakdown.penalties > 0 ? `-${breakdown.penalties}` : '0'),
        makeStatRow('Peak Pressure', `${Math.round(peakPressure ?? 0)}%`)
      );
    }
    if (refs.completeNextBtn) {
      refs.completeNextBtn.textContent = hasNextLevel ? 'Next Level' : 'Campaign Summary';
    }
  }

  function populateGameOver(sim) {
    if (!sim) return;
    if (refs.gameoverReason) {
      if (sim.lossReason === LOSS_REASONS.PRESSURE_LIMIT) {
        refs.gameoverReason.textContent =
          'Boiler pressure held at 100% until the grace countdown expired.';
      } else if (sim.lossReason === LOSS_REASONS.SPOOL_EMPTY) {
        const spool = sim.graph.spools.find((s) => s.id === sim.culpritSpoolId);
        const name = spool ? `${spool.name} (${spool.symbol})` : sim.culpritSpoolId || 'Active spool';
        refs.gameoverReason.textContent = `${name} ran out of thread with no valid sealing move remaining.`;
      } else {
        refs.gameoverReason.textContent = 'Run ended before all seams were sealed.';
      }
    }

    if (refs.gameoverStats) {
      refs.gameoverStats.replaceChildren(
        makeStatRow('Level', `L${sim.level.id}: ${sim.level.name}`),
        makeStatRow('Seams Completed', `${sim.graph.requiredWrapsDone}/${sim.graph.requiredWrapsTotal}`),
        makeStatRow('Peak Pressure', `${Math.round(sim.pressure.peak)}%`),
        makeStatRow('Time Elapsed', formatTime(sim.simTime)),
        makeStatRow('Score', sim.scoring.score.toLocaleString())
      );
    }
  }

  function populateCampaignComplete(progress) {
    let totalScore = 0;
    let totalStars = 0;
    const maxStars = TOTAL_LEVELS * LIMITS.STARS_PER_LEVEL;
    const rows = [];

    for (const lvl of LEVELS) {
      const rec = progress?.levels?.[lvl.id] ?? {};
      totalScore += rec.bestScore || 0;
      totalStars += rec.bestStars || 0;
      rows.push(
        makeStatRow(
          `L${lvl.id}: ${lvl.name}`,
          `${renderStarsText(rec.bestStars || 0)}  ${(rec.bestScore || 0).toLocaleString()}`
        )
      );
    }

    if (refs.campaignStars) {
      refs.campaignStars.textContent = `${totalStars} / ${maxStars} ★`;
    }
    if (refs.campaignSummary) {
      refs.campaignSummary.replaceChildren(
        ...rows,
        makeStatRow('Campaign Total', totalScore.toLocaleString())
      );
    }
  }

  function syncSettings(settings, open) {
    if (refs.settingsModal) refs.settingsModal.hidden = !open;
    if (!settings) return;
    if (refs.settingVolume) refs.settingVolume.value = String(settings.volume);
    if (refs.settingMute) refs.settingMute.checked = Boolean(settings.muted);
    if (refs.settingReducedMotion) refs.settingReducedMotion.checked = Boolean(settings.reducedMotion);
    if (refs.settingGlyphs) refs.settingGlyphs.checked = settings.symbolGlyphs !== false;
    if (refs.settingLogLevel) refs.settingLogLevel.value = String(settings.logLevel);
    if (!open) disarmReset();
  }

  function disarmReset() {
    resetArmed = false;
    if (resetConfirmTimer) {
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = null;
    }
    if (refs.resetBtn) refs.resetBtn.textContent = 'Reset Progress';
  }

  function bindSettingsEvents() {
    if (refs.settingVolume) {
      refs.settingVolume.addEventListener('input', (e) => {
        onSettingChange?.({ volume: Number(e.target.value) });
      });
    }
    if (refs.settingMute) {
      refs.settingMute.addEventListener('change', (e) => {
        onSettingChange?.({ muted: Boolean(e.target.checked) });
      });
    }
    if (refs.settingReducedMotion) {
      refs.settingReducedMotion.addEventListener('change', (e) => {
        onSettingChange?.({ reducedMotion: Boolean(e.target.checked) });
      });
    }
    if (refs.settingGlyphs) {
      refs.settingGlyphs.addEventListener('change', (e) => {
        onSettingChange?.({ symbolGlyphs: Boolean(e.target.checked) });
      });
    }
    if (refs.settingLogLevel) {
      refs.settingLogLevel.addEventListener('change', (e) => {
        onSettingChange?.({ logLevel: Number(e.target.value) });
      });
    }
    if (refs.resetBtn) {
      refs.resetBtn.addEventListener('click', () => {
        if (!resetArmed) {
          resetArmed = true;
          refs.resetBtn.textContent = 'Confirm Reset?';
          resetConfirmTimer = setTimeout(disarmReset, 3500);
          return;
        }
        disarmReset();
        onResetProgress?.();
      });
    }
  }

  bindSettingsEvents();

  return Object.freeze({
    populateLevelComplete,
    populateGameOver,
    populateCampaignComplete,
    syncSettings,
  });
}
