/**
 * Geyser Bobbin (G1543) — Pure Runtime Graph & Spool State
 * DOM-free ES module tracking nodes, edges, wraps, spools, visited sets,
 * stage unlock flags, and undo history.
 */

import { THREAD } from '../core/constants.js';
import { resolveEdgeCost, resolveEdgeId } from './validators.js';

/**
 * Create a fresh mutable graph state from a validated level definition.
 * @param {object} level
 */
export function createGraphState(level) {
  const nodes = new Map();
  for (const node of level.nodes) {
    nodes.set(node.id, { ...node });
  }

  const edges = new Map();
  const adjacency = new Map();
  for (const nodeId of nodes.keys()) {
    adjacency.set(nodeId, []);
  }

  let requiredWrapsTotal = 0;
  let requiredEdgesTotal = 0;

  for (const rawEdge of level.edges) {
    const id = resolveEdgeId(rawEdge);
    const isOptional = Boolean(rawEdge.optional) || rawEdge.required === false;
    const targetWraps = isOptional
      ? 0
      : Math.max(1, Math.floor(Number(rawEdge.targetWraps) || 1));
    const baseCost = resolveEdgeCost(rawEdge, nodes);
    const edge = {
      id,
      from: rawEdge.from,
      to: rawEdge.to,
      directed: Boolean(rawEdge.directed),
      optional: isOptional,
      required: !isOptional,
      targetWraps,
      currentWraps: 0,
      baseCost: Math.max(THREAD.MIN_EDGE_COST, baseCost),
      stage: rawEdge.stage || null,
      woundBy: [],
    };

    edges.set(id, edge);
    adjacency.get(edge.from).push({ edgeId: id, neighborId: edge.to, forward: true });
    adjacency.get(edge.to).push({ edgeId: id, neighborId: edge.from, forward: false });

    if (!isOptional) {
      requiredEdgesTotal += 1;
      requiredWrapsTotal += targetWraps;
    }
  }

  const stages = Array.isArray(level.stages) ? level.stages.map((s) => ({ ...s })) : [];
  const unlockedStages = new Set();
  const completedStages = new Set();
  if (stages.length > 0) {
    unlockedStages.add(stages[0].id);
  }

  const spools = level.spools.map((raw) => {
    const locked = Boolean(raw.lockedUntilStage && !unlockedStages.has(raw.lockedUntilStage));
    return {
      id: raw.id,
      name: raw.name || raw.id,
      symbol: raw.symbol || '●',
      color: raw.color || '#68d2e8',
      dash: Array.isArray(raw.dash) ? [...raw.dash] : [],
      lane: raw.lane || '',
      stage: raw.stage || null,
      lockedUntilStage: raw.lockedUntilStage || null,
      locked,
      startNode: raw.startNode,
      currentNode: raw.startNode,
      maxThread: raw.maxThread,
      thread: raw.maxThread,
      visitedNodes: new Set([raw.startNode]),
      wrapsDone: 0,
    };
  });

  const firstUnlocked = spools.findIndex((s) => !s.locked);

  return {
    levelId: level.id,
    nodes,
    edges,
    adjacency,
    spools,
    activeSpoolIndex: firstUnlocked >= 0 ? firstUnlocked : 0,
    stages,
    unlockedStages,
    completedStages,
    history: [],
    requiredEdgesTotal,
    requiredEdgesDone: 0,
    requiredWrapsTotal,
    requiredWrapsDone: 0,
    optionalTrapsHit: 0,
  };
}

export function getActiveSpool(graph) {
  if (!graph || !Array.isArray(graph.spools) || graph.spools.length === 0) return null;
  return graph.spools[graph.activeSpoolIndex] ?? null;
}

export function getSpoolById(graph, spoolId) {
  return graph.spools.find((s) => s.id === spoolId) ?? null;
}

export function isEdgeUnlocked(graph, edge) {
  if (!edge) return false;
  if (!edge.stage || graph.stages.length === 0) return true;
  return graph.unlockedStages.has(edge.stage);
}

export function isSpoolUnlocked(graph, spool) {
  if (!spool) return false;
  return !spool.locked;
}

/**
 * Find an edge connecting fromId and toId (returns direction flag for one-way checks).
 * @returns {{ edge: object, forward: boolean } | null}
 */
export function findEdgeBetween(graph, fromId, toId) {
  const list = graph.adjacency.get(fromId);
  if (!list) return null;
  for (const item of list) {
    if (item.neighborId === toId) {
      return { edge: graph.edges.get(item.edgeId), forward: item.forward };
    }
  }
  return null;
}

/**
 * List neighbor nodes connected to nodeId along with edge references.
 */
export function getNeighbors(graph, nodeId) {
  const list = graph.adjacency.get(nodeId) ?? [];
  return list.map((item) => ({
    node: graph.nodes.get(item.neighborId),
    edge: graph.edges.get(item.edgeId),
    forward: item.forward,
  }));
}

/**
 * Check whether every required edge belonging to a stage is sealed.
 */
export function isStageComplete(graph, stageId) {
  const stage = graph.stages.find((s) => s.id === stageId);
  if (!stage) return false;
  const reqIds = Array.isArray(stage.requiredEdges) ? stage.requiredEdges : [];
  if (reqIds.length > 0) {
    return reqIds.every((id) => {
      const edge = graph.edges.get(id);
      return !edge || edge.optional || edge.currentWraps >= edge.targetWraps;
    });
  }
  for (const edge of graph.edges.values()) {
    if (edge.stage === stageId && !edge.optional && edge.currentWraps < edge.targetWraps) {
      return false;
    }
  }
  return true;
}

/**
 * Check whether all required edges across the entire level are complete.
 */
export function areAllRequiredEdgesComplete(graph) {
  return graph.requiredWrapsDone >= graph.requiredWrapsTotal && graph.requiredWrapsTotal > 0;
}

/**
 * Count how many remaining required wraps are left.
 */
export function countRemainingWraps(graph) {
  return Math.max(0, graph.requiredWrapsTotal - graph.requiredWrapsDone);
}

/**
 * Return true if the node has been visited by any unlocked spool.
 */
export function isNodeVisitedBySpool(spool, nodeId) {
  return Boolean(spool && spool.visitedNodes && spool.visitedNodes.has(nodeId));
}

/**
 * Recompute edge/wrap aggregate counters from scratch (useful after undo or validation).
 */
export function recomputeGraphCounters(graph) {
  let reqEdgesDone = 0;
  let reqWrapsDone = 0;
  for (const edge of graph.edges.values()) {
    if (edge.optional) continue;
    const clamped = Math.min(edge.targetWraps, edge.currentWraps);
    reqWrapsDone += clamped;
    if (edge.currentWraps >= edge.targetWraps) reqEdgesDone += 1;
  }
  graph.requiredEdgesDone = reqEdgesDone;
  graph.requiredWrapsDone = reqWrapsDone;
}
