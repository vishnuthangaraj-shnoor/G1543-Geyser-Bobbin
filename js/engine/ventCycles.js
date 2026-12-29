/**
 * Geyser Bobbin (G1543) — Pure Deterministic Geyser Eruption Cycles
 * Drives every geyser directly from simulation time (freezes perfectly on pause)
 * through CALM → WARNING → ERUPTING → COOLING.
 * Linked inverse pairs are derived from a shared master clock to guarantee zero drift.
 */

import { GEYSER_PHASES } from '../core/constants.js';

const DEFAULT_CALM = 4.0;
const DEFAULT_WARN = 2.0;
const DEFAULT_ERUPT = 3.0;
const DEFAULT_COOL = 2.0;

/**
 * Evaluate a single vent's phase deterministically from simulation time.
 * @param {object} vent
 * @param {number} simTime
 */
export function evaluateVentAtTime(vent, simTime) {
  const period = vent.period;
  const raw = (simTime + vent.phaseOffset) % period;
  const t = raw < 0 ? raw + period : raw;

  if (t < vent.calm) {
    return {
      phase: GEYSER_PHASES.CALM,
      timeInPhase: t,
      timeRemaining: vent.calm - t,
      phaseProgress: vent.calm > 0 ? t / vent.calm : 1,
      warnProgress: 0,
      erupting: false,
    };
  }
  const wStart = vent.calm;
  if (t < wStart + vent.warn) {
    const inW = t - wStart;
    const p = vent.warn > 0 ? inW / vent.warn : 1;
    return {
      phase: GEYSER_PHASES.WARNING,
      timeInPhase: inW,
      timeRemaining: vent.warn - inW,
      phaseProgress: p,
      warnProgress: p,
      erupting: false,
    };
  }
  const eStart = wStart + vent.warn;
  if (t < eStart + vent.erupt) {
    const inE = t - eStart;
    return {
      phase: GEYSER_PHASES.ERUPTING,
      timeInPhase: inE,
      timeRemaining: vent.erupt - inE,
      phaseProgress: vent.erupt > 0 ? inE / vent.erupt : 1,
      warnProgress: 0,
      erupting: true,
    };
  }
  const cStart = eStart + vent.erupt;
  const inC = t - cStart;
  return {
    phase: GEYSER_PHASES.COOLING,
    timeInPhase: inC,
    timeRemaining: Math.max(0, vent.cool - inC),
    phaseProgress: vent.cool > 0 ? Math.min(1, inC / vent.cool) : 1,
    warnProgress: 0,
    erupting: false,
  };
}

/**
 * Create a fresh deterministic vent cycle state from level geyser definitions.
 * @param {Array<object>} geysers
 */
export function createVentState(geysers = []) {
  const vents = geysers.map((g) => {
    const calm = Math.max(0.5, Number(g.calm) || DEFAULT_CALM);
    const warn = Math.max(0.5, Number(g.warn) || DEFAULT_WARN);
    const erupt = Math.max(0.5, Number(g.erupt) || DEFAULT_ERUPT);
    const cool = Math.max(0.5, Number(g.cool) || DEFAULT_COOL);
    const period = calm + warn + erupt + cool;
    const phaseOffset = Number(g.phaseOffset) || 0;
    return {
      id: g.id,
      x: g.x,
      y: g.y,
      blockedEdges: Array.isArray(g.blockedEdges) ? [...g.blockedEdges] : [],
      calm,
      warn,
      erupt,
      cool,
      period,
      phaseOffset,
      linkedPair: g.linkedPair || null,
      indicator: Boolean(g.indicator),
      phase: GEYSER_PHASES.CALM,
      prevPhase: GEYSER_PHASES.CALM,
      timeInPhase: 0,
      timeRemaining: calm,
      phaseProgress: 0,
      warnProgress: 0,
      erupting: false,
      masterId: null,
      inverseOffset: 0,
    };
  });

  // Lock linked inverse pairs to a single master vent so they never drift.
  const byId = new Map(vents.map((v) => [v.id, v]));
  for (const vent of vents) {
    if (!vent.linkedPair) continue;
    const partner = byId.get(vent.linkedPair);
    if (!partner) continue;
    const isFollower = vent.id > partner.id;
    if (isFollower) {
      vent.calm = partner.calm;
      vent.warn = partner.warn;
      vent.erupt = partner.erupt;
      vent.cool = partner.cool;
      vent.period = partner.period;
      vent.phaseOffset = (partner.phaseOffset + partner.period / 2) % partner.period;
      vent.masterId = partner.id;
      vent.inverseOffset = partner.period / 2;
    } else {
      vent.masterId = vent.id;
      vent.inverseOffset = 0;
    }
  }

  const state = {
    vents,
    byId,
    blockedEdges: new Set(),
    eruptingCount: 0,
    debugOffset: 0,
    lastSimTime: 0,
  };

  stepVents(state, 0);
  return state;
}

/**
 * Step every geyser deterministically to the given simulation time.
 * @param {object} state
 * @param {number} simTime
 */
export function stepVents(state, simTime) {
  const t = Math.max(0, Number(simTime) || 0) + (state.debugOffset || 0);
  state.lastSimTime = Number(simTime) || 0;

  const transitions = [];
  const blocked = new Set();
  let eruptingCount = 0;

  for (const vent of state.vents) {
    const prevPhase = vent.phase;
    // Derive linked followers directly from their master's clock to eliminate drift.
    let evalTime = t;
    if (vent.masterId && vent.masterId !== vent.id) {
      const master = state.byId.get(vent.masterId);
      if (master) {
        evalTime = t + master.phaseOffset + vent.inverseOffset - vent.phaseOffset;
      }
    }

    const res = evaluateVentAtTime(vent, evalTime);
    vent.prevPhase = prevPhase;
    vent.phase = res.phase;
    vent.timeInPhase = res.timeInPhase;
    vent.timeRemaining = res.timeRemaining;
    vent.phaseProgress = res.phaseProgress;
    vent.warnProgress = res.warnProgress;
    vent.erupting = res.erupting;

    if (prevPhase !== res.phase) {
      transitions.push({ vent, from: prevPhase, to: res.phase });
    }

    if (res.erupting && !vent.indicator) {
      eruptingCount += 1;
      for (const edgeId of vent.blockedEdges) {
        blocked.add(edgeId);
      }
    }
  }

  state.blockedEdges = blocked;
  state.eruptingCount = eruptingCount;

  return { transitions, blockedEdges: blocked, eruptingCount };
}

/**
 * Debug helper: jump phase clock so the target (or first blocking) geyser erupts immediately.
 */
export function forceEruptVent(state, ventId = null) {
  if (!state || state.vents.length === 0) return false;
  const target =
    (ventId ? state.byId.get(ventId) : null) ??
    state.vents.find((v) => !v.indicator) ??
    state.vents[0];
  if (!target) return false;

  const desiredLocal = target.calm + target.warn + 0.05;
  const curLocal = ((state.lastSimTime + state.debugOffset + target.phaseOffset) % target.period + target.period) % target.period;
  state.debugOffset += desiredLocal - curLocal;
  stepVents(state, state.lastSimTime);
  return true;
}

export function getBlockedEdgeSet(state) {
  return state ? state.blockedEdges : new Set();
}

export function isEdgeBlocked(state, edgeId) {
  return Boolean(state && state.blockedEdges && state.blockedEdges.has(edgeId));
}
