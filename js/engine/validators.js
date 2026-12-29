/**
 * Geyser Bobbin (G1543) — DOM-Free Level Validator & Reachability Proof
 * Validates bounds, spacing, references, duplicates, 15% thread surplus,
 * node-to-edge clearance, geyser geometry/linking, stages, and BFS reachability.
 */

import { RADII, STAGE, THREAD } from '../core/constants.js';
import {
  distance,
  edgeBaseCost,
  edgeKey,
  pointToSegmentDistance,
  segmentsIntersect,
} from './geometry.js';

const DEFAULT_GEYSER_BLOCK_DIST = 48;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Compute normalized canonical ID for a level edge definition.
 * @param {object} edge
 * @returns {string}
 */
export function resolveEdgeId(edge) {
  if (typeof edge.id === 'string' && edge.id.length > 0) return edge.id;
  return edgeKey(edge.from, edge.to, Boolean(edge.directed));
}

/**
 * Compute effective base thread cost for a single wrap of an edge.
 * @param {object} edge
 * @param {Map<string, object>} nodeMap
 * @returns {number}
 */
export function resolveEdgeCost(edge, nodeMap) {
  if (isFiniteNumber(edge.cost) && edge.cost >= THREAD.MIN_EDGE_COST) {
    return Math.round(edge.cost);
  }
  const a = nodeMap.get(edge.from);
  const b = nodeMap.get(edge.to);
  if (!a || !b) return THREAD.MIN_EDGE_COST;
  return edgeBaseCost(a, b);
}

/**
 * Compute BFS reachable node set from a starting node ID, respecting one-way edges.
 * @param {string} startId
 * @param {Array<object>} edges
 * @param {Set<string>} [allowedStages]
 * @returns {Set<string>}
 */
export function bfsReachableNodes(startId, edges, allowedStages = null) {
  const adj = new Map();
  const addLink = (u, v) => {
    if (!adj.has(u)) adj.set(u, []);
    adj.get(u).push(v);
  };

  for (const edge of edges) {
    if (!edge) continue;
    if (allowedStages && edge.stage && !allowedStages.has(edge.stage)) continue;
    addLink(edge.from, edge.to);
    if (!edge.directed) {
      addLink(edge.to, edge.from);
    }
  }

  const visited = new Set();
  if (!startId) return visited;
  const queue = [startId];
  visited.add(startId);

  while (queue.length > 0) {
    const cur = queue.shift();
    const neighbors = adj.get(cur);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited;
}

/**
 * Validate a single level definition.
 * @param {object} level
 * @returns {{ valid: boolean, errors: string[], warnings: string[], stats: object }}
 */
export function validateLevel(level) {
  const errors = [];
  const warnings = [];

  if (!level || typeof level !== 'object') {
    return {
      valid: false,
      errors: ['Level must be a non-null object'],
      warnings,
      stats: {},
    };
  }

  const label = `Level ${level.id ?? '?'} (${level.name ?? 'unnamed'})`;
  const minX = STAGE.BOARD_PADDING;
  const minY = STAGE.BOARD_PADDING;
  const maxX = STAGE.WIDTH - STAGE.BOARD_PADDING;
  const maxY = STAGE.HEIGHT - STAGE.BOARD_PADDING;

  if (!isFiniteNumber(level.id) || level.id < 1) {
    errors.push(`${label}: invalid level id`);
  }
  if (typeof level.name !== 'string' || !level.name.trim()) {
    errors.push(`${label}: missing level name`);
  }

  const nodes = Array.isArray(level.nodes) ? level.nodes : [];
  const edges = Array.isArray(level.edges) ? level.edges : [];
  const spools = Array.isArray(level.spools) ? level.spools : [];
  const geysers = Array.isArray(level.geysers) ? level.geysers : [];
  const stages = Array.isArray(level.stages) ? level.stages : [];

  if (nodes.length < 2) errors.push(`${label}: needs at least 2 nodes`);
  if (edges.length < 1) errors.push(`${label}: needs at least 1 edge`);
  if (spools.length < 1) errors.push(`${label}: needs at least 1 spool`);

  // 1. Validate nodes & bounds & duplicate IDs
  const nodeMap = new Map();
  for (const node of nodes) {
    if (!node || typeof node.id !== 'string' || !node.id) {
      errors.push(`${label}: node missing valid string id`);
      continue;
    }
    if (nodeMap.has(node.id)) {
      errors.push(`${label}: duplicate node id "${node.id}"`);
      continue;
    }
    if (!isFiniteNumber(node.x) || !isFiniteNumber(node.y)) {
      errors.push(`${label}: node "${node.id}" has non-finite coordinates`);
      continue;
    }
    if (node.x < minX || node.x > maxX || node.y < minY || node.y > maxY) {
      errors.push(
        `${label}: node "${node.id}" (${node.x}, ${node.y}) out of board bounds [${minX}..${maxX}, ${minY}..${maxY}]`
      );
    }
    nodeMap.set(node.id, node);
  }

  // 2. Minimum node spacing
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      if (!a || !b || !isFiniteNumber(a.x) || !isFiniteNumber(b.x)) continue;
      const d = distance(a, b);
      if (d < RADII.MIN_NODE_SPACING) {
        errors.push(
          `${label}: nodes "${a.id}" and "${b.id}" too close (${d.toFixed(1)}px < ${RADII.MIN_NODE_SPACING}px)`
        );
      }
    }
  }

  // 3. Validate stages (if provided)
  const stageIds = new Set();
  for (const stage of stages) {
    if (!stage || typeof stage.id !== 'string' || !stage.id) {
      errors.push(`${label}: stage missing valid id`);
      continue;
    }
    if (stageIds.has(stage.id)) {
      errors.push(`${label}: duplicate stage id "${stage.id}"`);
      continue;
    }
    stageIds.add(stage.id);
  }

  // 4. Validate edges, duplicates, node refs, node-to-edge clearance
  const edgeById = new Map();
  const seenCanonicalKeys = new Set();
  let requiredWrapsTotal = 0;
  let requiredEdgeCount = 0;
  let requiredThreadCost = 0;

  for (const edge of edges) {
    if (!edge || typeof edge.from !== 'string' || typeof edge.to !== 'string') {
      errors.push(`${label}: edge missing valid from/to node ids`);
      continue;
    }
    if (edge.from === edge.to) {
      errors.push(`${label}: self-loop edge on node "${edge.from}"`);
      continue;
    }
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) {
      errors.push(`${label}: edge references unknown node (${edge.from} -> ${edge.to})`);
      continue;
    }

    const canon = edgeKey(edge.from, edge.to, Boolean(edge.directed));
    const undirectedDup = edgeKey(edge.from, edge.to, false);
    if (seenCanonicalKeys.has(canon)) {
      errors.push(`${label}: duplicate edge "${canon}"`);
      continue;
    }
    if (!edge.directed && seenCanonicalKeys.has(undirectedDup)) {
      errors.push(`${label}: duplicate undirected edge "${undirectedDup}"`);
      continue;
    }
    seenCanonicalKeys.add(canon);

    const id = resolveEdgeId(edge);
    if (edgeById.has(id)) {
      errors.push(`${label}: duplicate edge id "${id}"`);
      continue;
    }
    edgeById.set(id, edge);

    if (edge.stage && stageIds.size > 0 && !stageIds.has(edge.stage)) {
      errors.push(`${label}: edge "${id}" references unknown stage "${edge.stage}"`);
    }

    const isOptional = Boolean(edge.optional) || edge.required === false;
    const wraps = isOptional ? 0 : Math.max(1, Math.floor(Number(edge.targetWraps) || 1));
    if (!isOptional) {
      requiredEdgeCount += 1;
      requiredWrapsTotal += wraps;
      requiredThreadCost += resolveEdgeCost(edge, nodeMap) * wraps;
    }

    // Node-to-edge clearance against non-incident nodes
    for (const node of nodes) {
      if (!node || node.id === edge.from || node.id === edge.to) continue;
      if (!isFiniteNumber(node.x) || !isFiniteNumber(node.y)) continue;
      const d = pointToSegmentDistance(node, a, b);
      if (d < RADII.NODE_EDGE_CLEARANCE) {
        errors.push(
          `${label}: node "${node.id}" too close to edge "${id}" (${d.toFixed(1)}px < ${RADII.NODE_EDGE_CLEARANCE}px)`
        );
      }
    }
  }

  // Validate stage edge references
  for (const stage of stages) {
    if (!stage || !Array.isArray(stage.requiredEdges)) continue;
    for (const eid of stage.requiredEdges) {
      if (!edgeById.has(eid)) {
        errors.push(`${label}: stage "${stage.id}" references unknown edge "${eid}"`);
      }
    }
    if (stage.unlockOnComplete && !stageIds.has(stage.unlockOnComplete)) {
      errors.push(`${label}: stage "${stage.id}" unlockOnComplete "${stage.unlockOnComplete}" unknown`);
    }
  }

  // 5. Validate spools & >= 15% thread surplus
  const spoolIds = new Set();
  let totalThread = 0;
  for (const spool of spools) {
    if (!spool || typeof spool.id !== 'string' || !spool.id) {
      errors.push(`${label}: spool missing valid id`);
      continue;
    }
    if (spoolIds.has(spool.id)) {
      errors.push(`${label}: duplicate spool id "${spool.id}"`);
      continue;
    }
    spoolIds.add(spool.id);

    if (!nodeMap.has(spool.startNode)) {
      errors.push(`${label}: spool "${spool.id}" references unknown startNode "${spool.startNode}"`);
    }
    if (!isFiniteNumber(spool.maxThread) || spool.maxThread <= 0) {
      errors.push(`${label}: spool "${spool.id}" has invalid maxThread (${spool.maxThread})`);
    } else {
      totalThread += spool.maxThread;
    }
    if (spool.lockedUntilStage && stageIds.size > 0 && !stageIds.has(spool.lockedUntilStage)) {
      errors.push(
        `${label}: spool "${spool.id}" lockedUntilStage "${spool.lockedUntilStage}" unknown`
      );
    }
  }

  const minRequiredBudget = Math.ceil(requiredThreadCost * (1 + THREAD.MIN_SURPLUS_RATIO));
  const surplusRatio =
    requiredThreadCost > 0 ? (totalThread - requiredThreadCost) / requiredThreadCost : 0;
  if (requiredThreadCost > 0 && totalThread < minRequiredBudget) {
    errors.push(
      `${label}: insufficient spool thread surplus (${totalThread} < ${minRequiredBudget}, need >=15% over ${requiredThreadCost})`
    );
  }

  // 6. Validate geysers, clearance, intersection, linked pairs
  const geyserMap = new Map();
  for (const geyser of geysers) {
    if (!geyser || typeof geyser.id !== 'string' || !geyser.id) {
      errors.push(`${label}: geyser missing valid id`);
      continue;
    }
    if (geyserMap.has(geyser.id)) {
      errors.push(`${label}: duplicate geyser id "${geyser.id}"`);
      continue;
    }
    if (!isFiniteNumber(geyser.x) || !isFiniteNumber(geyser.y)) {
      errors.push(`${label}: geyser "${geyser.id}" has non-finite coordinates`);
      continue;
    }
    if (geyser.x < minX || geyser.x > maxX || geyser.y < minY || geyser.y > maxY) {
      errors.push(`${label}: geyser "${geyser.id}" out of board bounds`);
    }
    geyserMap.set(geyser.id, geyser);

    for (const node of nodes) {
      if (!node || !isFiniteNumber(node.x) || !isFiniteNumber(node.y)) continue;
      const d = distance(geyser, node);
      if (d < RADII.GEYSER_NODE_CLEARANCE) {
        errors.push(
          `${label}: geyser "${geyser.id}" too close to node "${node.id}" (${d.toFixed(1)}px < ${RADII.GEYSER_NODE_CLEARANCE}px)`
        );
      }
    }

    const blockedEdges = Array.isArray(geyser.blockedEdges) ? geyser.blockedEdges : [];
    for (const eid of blockedEdges) {
      const edge = edgeById.get(eid);
      if (!edge) {
        errors.push(`${label}: geyser "${geyser.id}" references unknown blockedEdge "${eid}"`);
        continue;
      }
      const a = nodeMap.get(edge.from);
      const b = nodeMap.get(edge.to);
      if (a && b) {
        const d = pointToSegmentDistance(geyser, a, b);
        const plumeEnd = { x: geyser.x, y: geyser.y - 90 };
        const hitsPlume = segmentsIntersect(geyser, plumeEnd, a, b);
        if (d > DEFAULT_GEYSER_BLOCK_DIST && !hitsPlume) {
          errors.push(
            `${label}: geyser "${geyser.id}" does not intersect/reach blockedEdge "${eid}" (dist=${d.toFixed(1)}px)`
          );
        }
      }
    }

    if (!geyser.indicator && blockedEdges.length === 0) {
      warnings.push(`${label}: non-indicator geyser "${geyser.id}" has no blockedEdges`);
    }
  }

  // Linked inverse geyser pairs
  for (const geyser of geyserMap.values()) {
    if (!geyser.linkedPair) continue;
    if (geyser.linkedPair === geyser.id) {
      errors.push(`${label}: geyser "${geyser.id}" cannot link to itself`);
      continue;
    }
    const partner = geyserMap.get(geyser.linkedPair);
    if (!partner) {
      errors.push(`${label}: geyser "${geyser.id}" links to unknown geyser "${geyser.linkedPair}"`);
      continue;
    }
    if (partner.linkedPair !== geyser.id) {
      errors.push(
        `${label}: linked geyser pair "${geyser.id}" <-> "${partner.id}" is not symmetric`
      );
    }
  }

  // 7. BFS reachability from each spool's starting node
  const reachableAny = new Set();
  for (const spool of spools) {
    if (!nodeMap.has(spool.startNode)) continue;
    const reach = bfsReachableNodes(spool.startNode, edges);
    for (const id of reach) reachableAny.add(id);
  }

  for (const [id, edge] of edgeById.entries()) {
    const isOptional = Boolean(edge.optional) || edge.required === false;
    if (isOptional) continue;
    if (!reachableAny.has(edge.from)) {
      errors.push(`${label}: required edge "${id}" start node "${edge.from}" is unreachable`);
    }
    if (!reachableAny.has(edge.to)) {
      errors.push(`${label}: required edge "${id}" end node "${edge.to}" is unreachable`);
    }
  }

  // 8. Validate wind config if enabled
  if (level.wind && level.wind.enabled) {
    if (!Array.isArray(level.wind.directions) || level.wind.directions.length === 0) {
      errors.push(`${label}: wind enabled without directions`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      nodes: nodes.length,
      edges: edges.length,
      requiredEdges: requiredEdgeCount,
      requiredWraps: requiredWrapsTotal,
      spools: spools.length,
      geysers: geysers.length,
      stages: stages.length,
      requiredThreadCost,
      totalThread,
      surplusRatio: Math.round(surplusRatio * 1000) / 1000,
    },
  };
}

/**
 * Validate an array of levels and aggregate results.
 * @param {Array<object>} levels
 */
export function validateAllLevels(levels) {
  const results = [];
  const errors = [];
  const warnings = [];
  for (const level of levels) {
    const res = validateLevel(level);
    results.push({ id: level?.id, name: level?.name, ...res });
    errors.push(...res.errors);
    warnings.push(...res.warnings);
  }
  return {
    valid: errors.length === 0,
    results,
    errors,
    warnings,
  };
}

/**
 * Throw a descriptive Error if a level fails validation.
 * @param {object} level
 */
export function assertValidLevel(level) {
  const res = validateLevel(level);
  if (!res.valid) {
    throw new Error(`Invalid level data:\n- ${res.errors.join('\n- ')}`);
  }
  return res;
}
