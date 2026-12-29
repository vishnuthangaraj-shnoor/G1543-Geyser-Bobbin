/**
 * Geyser Bobbin (G1543) — Pure Scoring & Star Rating Engine
 * Tracks combo multiplier (×1–×4), wrap/edge/tailwind/close-call/time/thread/pressure
 * bonuses, optional-trap/headwind penalties, and 1–3 star calculation.
 */

import { LIMITS } from '../core/constants.js';
import { clamp } from './geometry.js';

export const SCORE_VALUES = Object.freeze({
  WRAP: 100,
  RELAY_WRAP_BONUS: 60,
  EDGE_SEAL: 150,
  TAILWIND_BONUS: 75,
  CLOSE_CALL_SAVE: 300,
  STAGE_UNLOCK: 400,
  TRAP_PENALTY: 120,
  HEADWIND_PENALTY: 40,
  TIME_BONUS_PER_SEC: 15,
  THREAD_BONUS_PER_UNIT: 3,
  PRESSURE_BONUS_MAX: 500,
});

/**
 * Create a fresh scoring state for a level run.
 * @param {object} level
 */
export function createScoreState(level = {}) {
  return {
    parTime: Math.max(15, Number(level.parTime) || 60),
    targetScore: Math.max(500, Number(level.targetScore) || 2000),
    score: 0,
    combo: 1,
    maxCombo: 1,
    streak: 0,
    wrapPoints: 0,
    edgeBonus: 0,
    tailwindBonus: 0,
    closeCallBonus: 0,
    stageBonus: 0,
    penalties: 0,
    timeBonus: 0,
    threadBonus: 0,
    pressureBonus: 0,
    stars: 0,
    finalized: false,
  };
}

function addScore(state, amount) {
  state.score = Math.max(0, Math.round(state.score + amount));
}

/**
 * Record a completed wrap move (required or optional trap).
 */
export function scoreMove(state, moveResult) {
  if (!moveResult || moveResult.type !== 'WIND') return { delta: 0, combo: state.combo };

  if (moveResult.isOptional) {
    state.combo = 1;
    state.streak = 0;
    const penalty = SCORE_VALUES.TRAP_PENALTY;
    state.penalties += penalty;
    addScore(state, -penalty);
    return { delta: -penalty, combo: state.combo, penalty: true };
  }

  state.streak += 1;
  state.combo = clamp(1 + Math.floor(state.streak / 2), 1, LIMITS.MAX_COMBO);
  if (state.combo > state.maxCombo) state.maxCombo = state.combo;

  let gained = SCORE_VALUES.WRAP * state.combo;
  if (moveResult.isRelay) {
    gained += SCORE_VALUES.RELAY_WRAP_BONUS * state.combo;
  }
  state.wrapPoints += gained;

  if (moveResult.completedEdge) {
    const edgePts = SCORE_VALUES.EDGE_SEAL * state.combo;
    state.edgeBonus += edgePts;
    gained += edgePts;
  }

  if (moveResult.tailwindSaved > 0) {
    state.tailwindBonus += SCORE_VALUES.TAILWIND_BONUS;
    gained += SCORE_VALUES.TAILWIND_BONUS;
  }

  let headwindPenalty = 0;
  if (moveResult.headwind) {
    headwindPenalty = SCORE_VALUES.HEADWIND_PENALTY;
    state.penalties += headwindPenalty;
    gained -= headwindPenalty;
  }

  addScore(state, gained);
  return { delta: gained, combo: state.combo, penalty: headwindPenalty > 0 };
}

export function scoreCloseCallSave(state) {
  const pts = SCORE_VALUES.CLOSE_CALL_SAVE;
  state.closeCallBonus += pts;
  addScore(state, pts);
  return pts;
}

export function scoreStageUnlock(state) {
  const pts = SCORE_VALUES.STAGE_UNLOCK;
  state.stageBonus += pts;
  addScore(state, pts);
  return pts;
}

/**
 * Finalize end-of-level bonuses and compute 1–3 star rating.
 */
export function finalizeScore(state, { elapsedTime = 0, remainingThread = 0, peakPressure = 0, trapsHit = 0 } = {}) {
  if (state.finalized) return getScoreBreakdown(state);

  const timeUnderPar = Math.max(0, state.parTime - Math.max(0, elapsedTime));
  state.timeBonus = Math.round(timeUnderPar * SCORE_VALUES.TIME_BONUS_PER_SEC);
  state.threadBonus = Math.round(Math.max(0, remainingThread) * SCORE_VALUES.THREAD_BONUS_PER_UNIT);
  state.pressureBonus = Math.round(
    clamp((100 - Math.max(0, peakPressure)) / 100, 0, 1) * SCORE_VALUES.PRESSURE_BONUS_MAX
  );

  addScore(state, state.timeBonus + state.threadBonus + state.pressureBonus);

  let stars = 1;
  if (state.score >= state.targetScore * 0.85 || elapsedTime <= state.parTime * 1.15) {
    stars = 2;
  }
  if (
    state.score >= state.targetScore &&
    trapsHit === 0 &&
    elapsedTime <= state.parTime * 1.25
  ) {
    stars = 3;
  }

  state.stars = clamp(stars, 1, LIMITS.STARS_PER_LEVEL);
  state.finalized = true;
  return getScoreBreakdown(state);
}

/**
 * Return a clean snapshot for the Level Complete modal and storage.
 */
export function getScoreBreakdown(state) {
  return {
    score: state.score,
    targetScore: state.targetScore,
    stars: state.stars,
    combo: state.combo,
    maxCombo: state.maxCombo,
    wrapPoints: state.wrapPoints,
    edgeBonus: state.edgeBonus,
    tailwindBonus: state.tailwindBonus,
    closeCallBonus: state.closeCallBonus,
    stageBonus: state.stageBonus,
    timeBonus: state.timeBonus,
    threadBonus: state.threadBonus,
    pressureBonus: state.pressureBonus,
    penalties: state.penalties,
  };
}
