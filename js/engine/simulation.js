/**
 * Geyser Bobbin (G1543) — Simulation Arbiter
 * Combines graph/winding, pressure, geysers, wind, and scoring into one pure
 * stepSimulation(sim, dt) tick.
 *
 * Strict outcome check order:
 *   1. Win (all required wraps complete)
 *   2. Stage A → B unlock (Level 5 grants -12 relief and switches to Spool C)
 *   3. Pressure limit expiry
 *   4. Spool-Empty loss after 1.2s grace timer (allows undo recovery)
 */

import { LOSS_REASONS, TIMING } from '../core/constants.js';
import {
  areAllRequiredEdgesComplete,
  createGraphState,
  getActiveSpool,
  isStageComplete,
} from './graphState.js';
import {
  applyHeadwindHeat,
  applyPressureDelta,
  applyTrapHeat,
  applyWrapRelief,
  createPressureState,
  stepPressure,
  triggerPurge,
} from './pressure.js';
import {
  createScoreState,
  finalizeScore,
  scoreCloseCallSave,
  scoreMove,
  scoreStageUnlock,
} from './scoring.js';
import { createVentState, forceEruptVent, getBlockedEdgeSet, stepVents } from './ventCycles.js';
import { applyMove, previewMove, switchSpool, undoLastMove, unlockStage } from './winding.js';
import { createWindState, evaluateWindForEdge, stepWind } from './windSystem.js';

export const SIM_OUTCOMES = Object.freeze({
  RUNNING: 'RUNNING',
  WIN: 'WIN',
  LOSS: 'LOSS',
});

/**
 * Compute remaining thread summed across unlocked spools.
 */
export function getTotalRemainingThread(graph) {
  let sum = 0;
  for (const spool of graph.spools) {
    if (!spool.locked) sum += Math.max(0, spool.thread);
  }
  return sum;
}

/**
 * Detect whether any unlocked spool has run out of thread with zero valid moves left.
 */
function findEmptyStrandedSpool(sim) {
  const { graph, vents, wind } = sim;
  const blockedEdges = getBlockedEdgeSet(vents);
  for (const spool of graph.spools) {
    if (spool.locked) continue;
    if (spool.thread > 0) continue;
    // Check if this spool still has any affordable move (free re-anchor doesn't seal seams).
    const neighbors = graph.adjacency.get(spool.currentNode) ?? [];
    let hasRequiredPending = false;
    let canAffordAny = false;
    for (const item of neighbors) {
      const edge = graph.edges.get(item.edgeId);
      if (!edge || edge.optional || edge.currentWraps >= edge.targetWraps) continue;
      if (edge.directed && !item.forward) continue;
      if (edge.stage && graph.stages.length > 0 && !graph.unlockedStages.has(edge.stage)) continue;
      hasRequiredPending = true;
      const fromNode = graph.nodes.get(spool.currentNode);
      const toNode = graph.nodes.get(item.neighborId);
      const w = evaluateWindForEdge(wind, fromNode, toNode);
      const cost = Math.max(1, edge.baseCost + Math.min(0, w.costDelta));
      if (!blockedEdges.has(edge.id) && spool.thread >= cost) {
        canAffordAny = true;
        break;
      }
    }
    if (hasRequiredPending || !canAffordAny) {
      return spool;
    }
  }
  return null;
}

/**
 * Build a fresh simulation instance from a validated level definition.
 * @param {object} level
 */
export function createSimulation(level) {
  const graph = createGraphState(level);
  const pressure = createPressureState(level.pressure);
  const vents = createVentState(level.geysers);
  const wind = createWindState(level.wind);
  const scoring = createScoreState(level);

  return {
    level,
    graph,
    pressure,
    vents,
    wind,
    scoring,
    simTime: 0,
    outcome: SIM_OUTCOMES.RUNNING,
    lossReason: null,
    culpritSpoolId: null,
    spoolEmptyGrace: 0,
    spoolEmptySpoolId: null,
    activeStageLabel: graph.stages.length > 0 ? graph.stages[0].label || `Stage ${graph.stages[0].id}` : '',
    events: [],
    popups: [],
  };
}

function pushEvent(sim, type, payload = {}) {
  sim.events.push({ type, ...payload });
}

function drainEvents(sim) {
  if (sim.events.length === 0) return [];
  const list = sim.events;
  sim.events = [];
  return list;
}

/**
 * Check strict outcome priority: Win → Stage A→B unlock → Pressure expiry → Spool-Empty grace.
 */
function evaluateOutcomes(sim, dt = 0) {
  if (sim.outcome !== SIM_OUTCOMES.RUNNING) return sim.outcome;

  // 1. WIN FIRST
  if (areAllRequiredEdgesComplete(sim.graph)) {
    const breakdown = finalizeScore(sim.scoring, {
      elapsedTime: sim.simTime,
      remainingThread: getTotalRemainingThread(sim.graph),
      peakPressure: sim.pressure.peak,
      trapsHit: sim.graph.optionalTrapsHit,
    });
    sim.outcome = SIM_OUTCOMES.WIN;
    sim.spoolEmptyGrace = 0;
    sim.spoolEmptySpoolId = null;
    pushEvent(sim, 'win', { breakdown, time: sim.simTime, peakPressure: sim.pressure.peak });
    return sim.outcome;
  }

  // 2. STAGE A → B UNLOCK
  for (const stage of sim.graph.stages) {
    if (!sim.graph.unlockedStages.has(stage.id)) continue;
    if (sim.graph.completedStages.has(stage.id)) continue;
    if (isStageComplete(sim.graph, stage.id)) {
      sim.graph.completedStages.add(stage.id);
      const nextId = stage.unlockOnComplete;
      if (nextId && !sim.graph.unlockedStages.has(nextId)) {
        const unlockedSpools = unlockStage(sim.graph, nextId);
        const relief = Number.isFinite(stage.relief) ? stage.relief : TIMING.STAGE_UNLOCK_RELIEF;
        const deltaRes = applyPressureDelta(sim.pressure, -relief);
        if (deltaRes.closeCallSave) {
          scoreCloseCallSave(sim.scoring);
          pushEvent(sim, 'closeCall', { pressure: sim.pressure.value });
        }
        const bonus = scoreStageUnlock(sim.scoring);

        // Shift automatically to the newly unlocked core spool (Spool C on Level 5).
        if (unlockedSpools.length > 0) {
          switchSpool(sim.graph, unlockedSpools[0]);
        }
        const nextStage = sim.graph.stages.find((s) => s.id === nextId);
        sim.activeStageLabel = nextStage ? nextStage.label || `Stage ${nextId}` : `Stage ${nextId}`;

        pushEvent(sim, 'stageUnlock', {
          completedStage: stage.id,
          unlockedStage: nextId,
          unlockedSpools,
          relief,
          bonus,
          label: sim.activeStageLabel,
        });
      }
    }
  }

  // 3. PRESSURE LIMIT EXPIRY
  if (sim.pressure.expired) {
    sim.outcome = SIM_OUTCOMES.LOSS;
    sim.lossReason = LOSS_REASONS.PRESSURE_LIMIT;
    sim.culpritSpoolId = null;
    pushEvent(sim, 'loss', { reason: LOSS_REASONS.PRESSURE_LIMIT, pressure: sim.pressure.value });
    return sim.outcome;
  }

  // 4. SPOOL-EMPTY LOSS (after 1.2s grace timer for undo recovery)
  const emptySpool = findEmptyStrandedSpool(sim);
  if (emptySpool) {
    sim.spoolEmptySpoolId = emptySpool.id;
    sim.spoolEmptyGrace += Math.max(0, dt);
    if (sim.spoolEmptyGrace >= TIMING.SPOOL_EMPTY_GRACE_SEC) {
      sim.outcome = SIM_OUTCOMES.LOSS;
      sim.lossReason = LOSS_REASONS.SPOOL_EMPTY;
      sim.culpritSpoolId = emptySpool.id;
      pushEvent(sim, 'loss', {
        reason: LOSS_REASONS.SPOOL_EMPTY,
        spoolId: emptySpool.id,
        spoolName: emptySpool.name,
      });
    }
  } else {
    sim.spoolEmptyGrace = 0;
    sim.spoolEmptySpoolId = null;
  }

  return sim.outcome;
}

/**
 * Advance the complete simulation by fixed dt seconds.
 */
export function stepSimulation(sim, dt) {
  if (!sim || sim.outcome !== SIM_OUTCOMES.RUNNING) return drainEvents(sim);
  const safeDt = Math.max(0, Number(dt) || 0);
  sim.simTime += safeDt;

  const ventRes = stepVents(sim.vents, sim.simTime);
  for (const tr of ventRes.transitions) {
    pushEvent(sim, 'geyserPhase', { ventId: tr.vent.id, from: tr.from, to: tr.to, vent: tr.vent });
  }

  const windRes = stepWind(sim.wind, sim.simTime);
  if (windRes.changed) {
    pushEvent(sim, 'windChange', windRes);
  }

  const pressRes = stepPressure(sim.pressure, safeDt, ventRes.eruptingCount);
  if (pressRes.zoneChanged) {
    pushEvent(sim, 'pressureZone', { from: pressRes.prevZone, to: pressRes.zone });
  }
  if (pressRes.enteredGrace) {
    pushEvent(sim, 'pressureGrace', { graceRemaining: pressRes.graceRemaining });
  }
  if (pressRes.closeCallSave) {
    const bonus = scoreCloseCallSave(sim.scoring);
    pushEvent(sim, 'closeCall', { bonus });
  }

  evaluateOutcomes(sim, safeDt);
  return drainEvents(sim);
}

/**
 * Build move options binding live blocked edges and wind alignment evaluator.
 */
export function getMoveOptions(sim) {
  return {
    blockedEdges: getBlockedEdgeSet(sim.vents),
    evaluateWind: (fromNode, toNode) => evaluateWindForEdge(sim.wind, fromNode, toNode),
  };
}

export function previewSimMove(sim, targetNodeId) {
  return previewMove(sim.graph, targetNodeId, getMoveOptions(sim));
}

export function executeSimMove(sim, targetNodeId) {
  if (!sim || sim.outcome !== SIM_OUTCOMES.RUNNING) return { ok: false, reason: 'NOT_RUNNING' };

  const res = applyMove(sim.graph, targetNodeId, getMoveOptions(sim));
  if (!res.ok) {
    pushEvent(sim, 'moveRejected', res);
    return { ...res, events: drainEvents(sim) };
  }

  if (res.type === 'REANCHOR') {
    pushEvent(sim, 'reanchor', res);
    return { ...res, events: drainEvents(sim) };
  }

  // Apply scoring and pressure side-effects.
  const scoreRes = scoreMove(sim.scoring, res);
  if (res.isOptional) {
    const heat = applyTrapHeat(sim.pressure);
    pushEvent(sim, 'trap', { ...res, heatDelta: heat.delta, scoreDelta: scoreRes.delta });
  } else {
    const relief = applyWrapRelief(sim.pressure);
    if (relief.closeCallSave) {
      const bonus = scoreCloseCallSave(sim.scoring);
      pushEvent(sim, 'closeCall', { bonus });
    }
    if (res.headwind) {
      applyHeadwindHeat(sim.pressure);
    }
    pushEvent(sim, 'wind', {
      ...res,
      combo: scoreRes.combo,
      scoreDelta: scoreRes.delta,
      reliefDelta: relief.delta,
    });
  }

  // Check Win and Stage unlock immediately after the move (before waiting a tick).
  evaluateOutcomes(sim, 0);
  return { ...res, scoreDelta: scoreRes.delta, combo: scoreRes.combo, events: drainEvents(sim) };
}

export function executeUndo(sim) {
  if (!sim || sim.outcome !== SIM_OUTCOMES.RUNNING) return { ok: false };
  const res = undoLastMove(sim.graph);
  if (res.ok) {
    sim.spoolEmptyGrace = 0;
    sim.spoolEmptySpoolId = null;
    pushEvent(sim, 'undo', res);
  }
  return { ...res, events: drainEvents(sim) };
}

export function executePurge(sim) {
  if (!sim || sim.outcome !== SIM_OUTCOMES.RUNNING) return { ok: false };
  const spool = getActiveSpool(sim.graph);
  const res = triggerPurge(sim.pressure, spool);
  if (res.ok) {
    if (res.closeCallSave) {
      const bonus = scoreCloseCallSave(sim.scoring);
      pushEvent(sim, 'closeCall', { bonus });
    }
    pushEvent(sim, 'purge', res);
  } else {
    pushEvent(sim, 'purgeRejected', res);
  }
  return { ...res, events: drainEvents(sim) };
}

export function executeSwitchSpool(sim, target) {
  if (!sim || sim.outcome !== SIM_OUTCOMES.RUNNING) return { ok: false };
  const res = switchSpool(sim.graph, target);
  if (res.ok && res.changed) {
    pushEvent(sim, 'spoolSwitch', { spoolId: res.spool.id, index: res.index, spool: res.spool });
  }
  return { ...res, events: drainEvents(sim) };
}

export function debugForceErupt(sim, ventId = null) {
  if (!sim) return false;
  return forceEruptVent(sim.vents, ventId);
}

export function debugAddPressure(sim, delta = 20) {
  if (!sim) return null;
  return applyPressureDelta(sim.pressure, delta);
}
