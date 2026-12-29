/**
 * Geyser Bobbin (G1543) — Pure Pressure Gauge, Grace Window & Purge Valve Engine
 * DOM-free ES module tracking central boiler pressure (0–100), warning zones,
 * limit grace countdown (with close-call saves), and manual Purge Valve.
 */

import { PRESSURE, PRESSURE_ZONES, TIMING } from '../core/constants.js';
import { clamp } from './geometry.js';

export const PURGE_REASONS = Object.freeze({
  OK: 'OK',
  COOLDOWN: 'COOLDOWN',
  SPOOL_LOCKED: 'SPOOL_LOCKED',
  NO_SPOOL: 'NO_SPOOL',
  INSUFFICIENT_THREAD: 'INSUFFICIENT_THREAD',
});

/**
 * Determine warning zone for a boiler pressure value (0–100).
 * @param {number} value
 * @returns {string}
 */
export function getPressureZone(value) {
  if (value >= PRESSURE.MAX) return PRESSURE_ZONES.LIMIT;
  if (value >= PRESSURE.CRITICAL_AT) return PRESSURE_ZONES.CRITICAL;
  if (value >= PRESSURE.ELEVATED_AT) return PRESSURE_ZONES.ELEVATED;
  return PRESSURE_ZONES.NOMINAL;
}

/**
 * Create a fresh boiler pressure state from a level's pressure configuration.
 * @param {object} [config]
 */
export function createPressureState(config = {}) {
  const start = clamp(Number(config.start) || 0, PRESSURE.MIN, PRESSURE.MAX);
  return {
    value: start,
    peak: start,
    riseRate: Math.max(0, Number(config.riseRate) || 0.7),
    eruptBonusRate: Math.max(0, Number(config.eruptBonusRate) || 0.5),
    wrapRelief: Math.max(0, Number(config.wrapRelief) || 5),
    trapHeat: Math.max(0, Number(config.trapHeat) || 14),
    headwindHeat: Math.max(0, Number(config.headwindHeat) || 0),
    purgeRelief: Math.max(0, Number(config.purgeRelief) || 28),
    purgeCooldown: Math.max(0, Number(config.purgeCooldown) || 8),
    purgeCooldownRemaining: 0,
    purgeThreadCost: Math.max(0, Number(config.purgeThreadCost) || 0),
    graceDuration: Math.max(0.25, Number(config.graceSec) || TIMING.PRESSURE_GRACE_SEC),
    graceRemaining: 0,
    inGrace: false,
    expired: false,
    zone: getPressureZone(start),
    closeCallSaves: 0,
    purgeCount: 0,
  };
}

/**
 * Apply an immediate delta to pressure and detect grace-window saves.
 * @param {object} state
 * @param {number} delta
 */
export function applyPressureDelta(state, delta) {
  const prevZone = state.zone;
  const prevValue = state.value;
  state.value = clamp(state.value + (Number(delta) || 0), PRESSURE.MIN, PRESSURE.MAX);
  if (state.value > state.peak) state.peak = state.value;
  state.zone = getPressureZone(state.value);

  let closeCallSave = false;
  let enteredGrace = false;

  if (state.value < PRESSURE.MAX && state.inGrace) {
    state.inGrace = false;
    state.graceRemaining = 0;
    state.expired = false;
    state.closeCallSaves += 1;
    closeCallSave = true;
  } else if (state.value >= PRESSURE.MAX && !state.inGrace && !state.expired) {
    state.inGrace = true;
    state.graceRemaining = state.graceDuration;
    enteredGrace = true;
  }

  return {
    delta: state.value - prevValue,
    prevZone,
    zone: state.zone,
    zoneChanged: prevZone !== state.zone,
    enteredGrace,
    closeCallSave,
  };
}

/**
 * Advance pressure simulation by dt seconds.
 * @param {object} state
 * @param {number} dt
 * @param {number} [activeEruptingCount=0]
 */
export function stepPressure(state, dt, activeEruptingCount = 0) {
  const safeDt = Math.max(0, Number(dt) || 0);
  if (state.purgeCooldownRemaining > 0) {
    state.purgeCooldownRemaining = Math.max(0, state.purgeCooldownRemaining - safeDt);
  }

  const rate = state.riseRate + state.eruptBonusRate * Math.max(0, activeEruptingCount);
  const deltaRes = applyPressureDelta(state, rate * safeDt);

  let expiredNow = false;
  if (state.inGrace && state.value >= PRESSURE.MAX && !deltaRes.enteredGrace) {
    state.graceRemaining = Math.max(0, state.graceRemaining - safeDt);
    if (state.graceRemaining <= 0 && !state.expired) {
      state.expired = true;
      expiredNow = true;
    }
  }

  return {
    ...deltaRes,
    rate,
    expired: state.expired,
    expiredNow,
    graceRemaining: state.graceRemaining,
  };
}

export function applyWrapRelief(state) {
  return applyPressureDelta(state, -state.wrapRelief);
}

export function applyTrapHeat(state) {
  return applyPressureDelta(state, state.trapHeat);
}

export function applyHeadwindHeat(state) {
  if (state.headwindHeat <= 0) {
    return {
      delta: 0,
      prevZone: state.zone,
      zone: state.zone,
      zoneChanged: false,
      enteredGrace: false,
      closeCallSave: false,
    };
  }
  return applyPressureDelta(state, state.headwindHeat);
}

/**
 * Validate whether the manual Purge Valve can fire right now.
 * @param {object} state
 * @param {object|null} activeSpool
 */
export function canPurge(state, activeSpool = null) {
  if (state.purgeCooldownRemaining > 0.001) {
    return {
      ok: false,
      reason: PURGE_REASONS.COOLDOWN,
      cooldownRemaining: state.purgeCooldownRemaining,
      cost: state.purgeThreadCost,
      relief: state.purgeRelief,
    };
  }

  if (state.purgeThreadCost > 0) {
    if (!activeSpool) {
      return {
        ok: false,
        reason: PURGE_REASONS.NO_SPOOL,
        cost: state.purgeThreadCost,
        relief: state.purgeRelief,
      };
    }
    if (activeSpool.locked) {
      return {
        ok: false,
        reason: PURGE_REASONS.SPOOL_LOCKED,
        cost: state.purgeThreadCost,
        relief: state.purgeRelief,
      };
    }
    if (activeSpool.thread < state.purgeThreadCost) {
      return {
        ok: false,
        reason: PURGE_REASONS.INSUFFICIENT_THREAD,
        cost: state.purgeThreadCost,
        relief: state.purgeRelief,
      };
    }
  }

  return {
    ok: true,
    reason: PURGE_REASONS.OK,
    cost: state.purgeThreadCost,
    relief: state.purgeRelief,
  };
}

/**
 * Fire the manual Purge Valve if cooldown and spool thread requirements pass.
 * @param {object} state
 * @param {object|null} activeSpool
 */
export function triggerPurge(state, activeSpool = null) {
  const check = canPurge(state, activeSpool);
  if (!check.ok) {
    return check;
  }

  if (state.purgeThreadCost > 0 && activeSpool) {
    activeSpool.thread = Math.max(0, activeSpool.thread - state.purgeThreadCost);
  }

  state.purgeCooldownRemaining = state.purgeCooldown;
  state.purgeCount += 1;
  const deltaRes = applyPressureDelta(state, -state.purgeRelief);

  return {
    ok: true,
    reason: PURGE_REASONS.OK,
    cost: state.purgeThreadCost,
    relief: Math.abs(deltaRes.delta),
    value: state.value,
    zone: state.zone,
    closeCallSave: deltaRes.closeCallSave,
  };
}

/**
 * Normalized cooldown progress for HUD fill (0 = ready, 1 = just triggered).
 */
export function getPurgeCooldownRatio(state) {
  if (!state || state.purgeCooldown <= 0) return 0;
  return clamp(state.purgeCooldownRemaining / state.purgeCooldown, 0, 1);
}
