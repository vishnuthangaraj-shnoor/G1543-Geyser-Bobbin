/**
 * Geyser Bobbin (G1543) — Keyboard Neighbor Cursor Navigation
 * Pure ES module for picking neighbor/visited nodes with WASD / Arrow keys.
 */

import { dot, normalize } from '../engine/geometry.js';
import { getActiveSpool } from '../engine/graphState.js';

const DIR_VECTORS = Object.freeze({
  UP: Object.freeze({ x: 0, y: -1 }),
  DOWN: Object.freeze({ x: 0, y: 1 }),
  LEFT: Object.freeze({ x: -1, y: 0 }),
  RIGHT: Object.freeze({ x: 1, y: 0 }),
});

/**
 * Create a keyboard focus-cursor controller.
 */
export function createCursorNav() {
  let focusedNodeId = null;

  function syncWithActiveSpool(graph) {
    const spool = getActiveSpool(graph);
    if (!spool) {
      focusedNodeId = null;
      return null;
    }
    if (!focusedNodeId || !graph.nodes.has(focusedNodeId)) {
      focusedNodeId = spool.currentNode;
    }
    return focusedNodeId;
  }

  function resetToSpool(graph) {
    const spool = getActiveSpool(graph);
    focusedNodeId = spool ? spool.currentNode : null;
    return focusedNodeId;
  }

  /**
   * Pick the best candidate node in the requested cardinal direction from the active spool or focus node.
   * Prefers direct graph neighbors first, then visited nodes (for free re-anchoring).
   */
  function moveDirection(graph, directionName) {
    const dir = DIR_VECTORS[String(directionName || '').toUpperCase()];
    const spool = getActiveSpool(graph);
    if (!dir || !spool) return null;

    const originNode = graph.nodes.get(spool.currentNode);
    if (!originNode) return null;

    const candidateMap = new Map();
    const adj = graph.adjacency.get(spool.currentNode) ?? [];
    for (const item of adj) {
      const node = graph.nodes.get(item.neighborId);
      if (node) candidateMap.set(node.id, { node, isNeighbor: true });
    }
    for (const visitedId of spool.visitedNodes) {
      if (visitedId === spool.currentNode || candidateMap.has(visitedId)) continue;
      const node = graph.nodes.get(visitedId);
      if (node) candidateMap.set(node.id, { node, isNeighbor: false });
    }

    let bestId = null;
    let bestScore = -Infinity;

    for (const { node, isNeighbor } of candidateMap.values()) {
      const vx = node.x - originNode.x;
      const vy = node.y - originNode.y;
      const dist = Math.hypot(vx, vy);
      if (dist <= 1e-6) continue;
      const unit = normalize({ x: vx, y: vy });
      const alignment = dot(unit, dir);
      if (alignment <= 0.25) continue;

      const bonus = isNeighbor ? 0.35 : 0;
      const tieBreak = node.id === focusedNodeId ? -0.15 : 0;
      const score = alignment + bonus + tieBreak - dist * 0.0005;
      if (score > bestScore) {
        bestScore = score;
        bestId = node.id;
      }
    }

    if (bestId) {
      focusedNodeId = bestId;
      return bestId;
    }

    // Fallback: cycle forward among adjacent nodes if none lay sharply in that direction.
    if (adj.length > 0) {
      const ids = adj.map((a) => a.neighborId);
      const curIdx = ids.indexOf(focusedNodeId);
      const next = ids[(curIdx + 1) % ids.length];
      focusedNodeId = next;
      return next;
    }

    return focusedNodeId;
  }

  return Object.freeze({
    getFocusedNodeId: () => focusedNodeId,
    setFocusedNodeId: (id) => {
      focusedNodeId = id || null;
    },
    syncWithActiveSpool,
    resetToSpool,
    moveDirection,
  });
}
