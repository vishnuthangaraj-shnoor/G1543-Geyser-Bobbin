/**
 * Geyser Bobbin (G1543) — Pure Winding, Re-Anchoring & Lossless Undo Engine
 * Handles target wraps, double-wrap relays, optional shortcut traps,
 * free re-anchoring, instant spool switching, move previews, clean rejections,
 * and lossless undo (refunds thread without rewinding pressure or time).
 */

import { THREAD, WIND_ALIGNMENT } from '../core/constants.js';
import {
  findEdgeBetween,
  getActiveSpool,
  getSpoolById,
  isEdgeUnlocked,
  isNodeVisitedBySpool,
  recomputeGraphCounters,
} from './graphState.js';

export const MOVE_REASONS = Object.freeze({
  OK: 'OK',
  REANCHOR: 'REANCHOR',
  NO_ACTIVE_SPOOL: 'NO_ACTIVE_SPOOL',
  SPOOL_LOCKED: 'SPOOL_LOCKED',
  SAME_NODE: 'SAME_NODE',
  NO_NODE: 'NO_NODE',
  NO_EDGE: 'NO_EDGE',
  WRONG_DIRECTION: 'WRONG_DIRECTION',
  STAGE_LOCKED: 'STAGE_LOCKED',
  BLOCKED_GEYSER: 'BLOCKED_GEYSER',
  ALREADY_SEALED: 'ALREADY_SEALED',
  INSUFFICIENT_THREAD: 'INSUFFICIENT_THREAD',
});

function makeReject(reason, extra = {}) {
  return {
    allowed: false,
    type: 'REJECT',
    reason,
    cost: 0,
    baseCost: 0,
    tailwindSaved: 0,
    headwind: false,
    windAlignment: WIND_ALIGNMENT.CROSSWIND,
    isOptional: false,
    isRelay: false,
    ...extra,
  };
}

/**
 * Preview moving the active spool to targetNodeId without mutating state.
 * @param {object} graph
 * @param {string} targetNodeId
 * @param {object} [options]
 * @param {Set<string>} [options.blockedEdges]
 * @param {Function} [options.evaluateWind] - (fromNode, toNode, edge) => { alignment, costDelta }
 */
export function previewMove(graph, targetNodeId, options = {}) {
  const spool = getActiveSpool(graph);
  if (!spool) return makeReject(MOVE_REASONS.NO_ACTIVE_SPOOL);
  if (spool.locked) return makeReject(MOVE_REASONS.SPOOL_LOCKED, { spoolId: spool.id });

  const toNode = graph.nodes.get(targetNodeId);
  if (!toNode) return makeReject(MOVE_REASONS.NO_NODE, { spoolId: spool.id });

  const fromId = spool.currentNode;
  if (fromId === targetNodeId) {
    return makeReject(MOVE_REASONS.SAME_NODE, { spoolId: spool.id, fromNode: fromId, toNode: targetNodeId });
  }

  const fromNode = graph.nodes.get(fromId);
  const visitedTarget = isNodeVisitedBySpool(spool, targetNodeId);
  const link = findEdgeBetween(graph, fromId, targetNodeId);
  const blockedEdges = options.blockedEdges instanceof Set ? options.blockedEdges : null;

  // Non-adjacent target: allow free re-anchoring if previously visited by this spool.
  if (!link) {
    if (visitedTarget) {
      return {
        allowed: true,
        type: 'REANCHOR',
        reason: MOVE_REASONS.REANCHOR,
        spoolId: spool.id,
        fromNode: fromId,
        toNode: targetNodeId,
        edgeId: null,
        edge: null,
        cost: 0,
        baseCost: 0,
        tailwindSaved: 0,
        headwind: false,
        windAlignment: WIND_ALIGNMENT.CROSSWIND,
        isOptional: false,
        isRelay: false,
      };
    }
    return makeReject(MOVE_REASONS.NO_EDGE, {
      spoolId: spool.id,
      fromNode: fromId,
      toNode: targetNodeId,
    });
  }

  const { edge, forward } = link;
  const isAlreadySealed = !edge.optional && edge.currentWraps >= edge.targetWraps;

  // Stage lock check (zero thread lost).
  if (!isEdgeUnlocked(graph, edge)) {
    return makeReject(MOVE_REASONS.STAGE_LOCKED, {
      spoolId: spool.id,
      edgeId: edge.id,
      edge,
      fromNode: fromId,
      toNode: targetNodeId,
    });
  }

  // Already sealed required edge: allow free re-anchor if target was already visited.
  if (isAlreadySealed) {
    if (visitedTarget) {
      return {
        allowed: true,
        type: 'REANCHOR',
        reason: MOVE_REASONS.REANCHOR,
        spoolId: spool.id,
        fromNode: fromId,
        toNode: targetNodeId,
        edgeId: edge.id,
        edge,
        cost: 0,
        baseCost: 0,
        tailwindSaved: 0,
        headwind: false,
        windAlignment: WIND_ALIGNMENT.CROSSWIND,
        isOptional: false,
        isRelay: edge.targetWraps > 1,
        wasSealed: true,
      };
    }
    return makeReject(MOVE_REASONS.ALREADY_SEALED, {
      spoolId: spool.id,
      edgeId: edge.id,
      edge,
      fromNode: fromId,
      toNode: targetNodeId,
    });
  }

  // One-way direction check (zero thread lost).
  if (edge.directed && !forward) {
    return makeReject(MOVE_REASONS.WRONG_DIRECTION, {
      spoolId: spool.id,
      edgeId: edge.id,
      edge,
      fromNode: fromId,
      toNode: targetNodeId,
    });
  }

  // Geyser eruption block check (zero thread lost).
  if (blockedEdges && blockedEdges.has(edge.id)) {
    return makeReject(MOVE_REASONS.BLOCKED_GEYSER, {
      spoolId: spool.id,
      edgeId: edge.id,
      edge,
      fromNode: fromId,
      toNode: targetNodeId,
    });
  }

  // Wind cost adjustment (tailwind saves 1 thread, minimum 1; headwind never raises cost).
  let costDelta = 0;
  let alignment = WIND_ALIGNMENT.CROSSWIND;
  if (typeof options.evaluateWind === 'function' && fromNode) {
    const evalRes = options.evaluateWind(fromNode, toNode, edge);
    if (evalRes) {
      alignment = evalRes.alignment || WIND_ALIGNMENT.CROSSWIND;
      costDelta = Number(evalRes.costDelta) || 0;
    }
  }

  const baseCost = edge.baseCost;
  const cost = Math.max(THREAD.MIN_EDGE_COST, baseCost + Math.min(0, costDelta));
  const tailwindSaved = Math.max(0, baseCost - cost);
  const headwind = alignment === WIND_ALIGNMENT.HEADWIND;

  if (spool.thread < cost) {
    return makeReject(MOVE_REASONS.INSUFFICIENT_THREAD, {
      spoolId: spool.id,
      edgeId: edge.id,
      edge,
      fromNode: fromId,
      toNode: targetNodeId,
      baseCost,
      cost,
      tailwindSaved,
      headwind,
      windAlignment: alignment,
      isOptional: edge.optional,
      isRelay: edge.targetWraps > 1,
    });
  }

  return {
    allowed: true,
    type: 'WIND',
    reason: MOVE_REASONS.OK,
    spoolId: spool.id,
    edgeId: edge.id,
    edge,
    fromNode: fromId,
    toNode: targetNodeId,
    baseCost,
    cost,
    tailwindSaved,
    headwind,
    windAlignment: alignment,
    isOptional: edge.optional,
    isRelay: edge.targetWraps > 1,
    wrapsAfter: edge.currentWraps + 1,
    targetWraps: edge.targetWraps,
  };
}

/**
 * Execute a move (wind or free re-anchor) using the active spool.
 * Rejected moves mutate nothing and lose zero thread.
 */
export function applyMove(graph, targetNodeId, options = {}) {
  const preview = previewMove(graph, targetNodeId, options);
  if (!preview.allowed) {
    return { ok: false, ...preview };
  }

  const spool = getActiveSpool(graph);

  if (preview.type === 'REANCHOR') {
    graph.history.push({
      type: 'REANCHOR',
      spoolId: spool.id,
      fromNode: preview.fromNode,
      toNode: preview.toNode,
      cost: 0,
    });
    spool.currentNode = preview.toNode;
    return {
      ok: true,
      ...preview,
      breaksCombo: false,
      completedEdge: false,
    };
  }

  const edge = preview.edge;
  const prevVisitedTarget = spool.visitedNodes.has(preview.toNode);
  const prevWraps = edge.currentWraps;

  spool.thread -= preview.cost;
  spool.currentNode = preview.toNode;
  spool.visitedNodes.add(preview.toNode);
  spool.wrapsDone += 1;

  edge.currentWraps += 1;
  edge.woundBy.push(spool.id);

  if (edge.optional) {
    graph.optionalTrapsHit += 1;
  } else {
    recomputeGraphCounters(graph);
  }

  graph.history.push({
    type: 'WIND',
    spoolId: spool.id,
    edgeId: edge.id,
    fromNode: preview.fromNode,
    toNode: preview.toNode,
    cost: preview.cost,
    isOptional: edge.optional,
    prevWraps,
    prevVisitedTarget,
  });

  const completedEdge = !edge.optional && edge.currentWraps >= edge.targetWraps;

  return {
    ok: true,
    ...preview,
    completedEdge,
    breaksCombo: edge.optional,
    remainingThread: spool.thread,
  };
}

/**
 * Switch active spool instantly by index, spool id, or cycle next unlocked when omitted.
 * @param {object} graph
 * @param {number|string} [target]
 */
export function switchSpool(graph, target) {
  if (!graph || !Array.isArray(graph.spools) || graph.spools.length === 0) {
    return { ok: false, reason: MOVE_REASONS.NO_ACTIVE_SPOOL };
  }

  let nextIdx = -1;
  if (typeof target === 'number') {
    if (target >= 0 && target < graph.spools.length) nextIdx = target;
  } else if (typeof target === 'string') {
    nextIdx = graph.spools.findIndex((s) => s.id === target);
  } else {
    // Cycle to next unlocked spool.
    for (let step = 1; step <= graph.spools.length; step += 1) {
      const idx = (graph.activeSpoolIndex + step) % graph.spools.length;
      if (!graph.spools[idx].locked) {
        nextIdx = idx;
        break;
      }
    }
  }

  if (nextIdx < 0) return { ok: false, reason: MOVE_REASONS.NO_ACTIVE_SPOOL };
  const spool = graph.spools[nextIdx];
  if (spool.locked) return { ok: false, reason: MOVE_REASONS.SPOOL_LOCKED, spoolId: spool.id };

  const changed = nextIdx !== graph.activeSpoolIndex;
  graph.activeSpoolIndex = nextIdx;
  return { ok: true, changed, index: nextIdx, spool };
}

/**
 * Lossless undo: refunds exact thread spent on the last move without rewinding pressure or time.
 */
export function undoLastMove(graph) {
  if (!graph || !Array.isArray(graph.history) || graph.history.length === 0) {
    return { ok: false, reason: 'EMPTY_HISTORY' };
  }

  const entry = graph.history.pop();
  const spool = getSpoolById(graph, entry.spoolId);
  if (!spool) return { ok: false, reason: MOVE_REASONS.NO_ACTIVE_SPOOL };

  spool.currentNode = entry.fromNode;

  if (entry.type === 'REANCHOR') {
    return { ok: true, type: 'REANCHOR', spoolId: spool.id, refunded: 0 };
  }

  const edge = graph.edges.get(entry.edgeId);
  spool.thread = Math.min(spool.maxThread, spool.thread + entry.cost);
  spool.wrapsDone = Math.max(0, spool.wrapsDone - 1);

  if (!entry.prevVisitedTarget && entry.toNode !== spool.startNode) {
    // Only unvisit if no other edge still connects this spool to that node in history.
    const stillVisited = graph.history.some(
      (h) => h.spoolId === spool.id && h.type === 'WIND' && h.toNode === entry.toNode
    );
    if (!stillVisited) {
      spool.visitedNodes.delete(entry.toNode);
    }
  }

  if (edge) {
    edge.currentWraps = Math.max(0, edge.currentWraps - 1);
    if (edge.woundBy.length > 0) edge.woundBy.pop();
    if (edge.optional) {
      graph.optionalTrapsHit = Math.max(0, graph.optionalTrapsHit - 1);
    } else {
      recomputeGraphCounters(graph);
    }
  }

  return {
    ok: true,
    type: 'WIND',
    spoolId: spool.id,
    edgeId: entry.edgeId,
    refunded: entry.cost,
    restoredNode: entry.fromNode,
  };
}

/**
 * Unlock a stage and any spools gated behind it.
 * @returns {string[]} Newly unlocked spool IDs.
 */
export function unlockStage(graph, stageId) {
  if (!stageId) return [];
  graph.unlockedStages.add(stageId);
  const unlockedSpools = [];
  for (const spool of graph.spools) {
    if (spool.locked && spool.lockedUntilStage === stageId) {
      spool.locked = false;
      unlockedSpools.push(spool.id);
    }
  }
  return unlockedSpools;
}
