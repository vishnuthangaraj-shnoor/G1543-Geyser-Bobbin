/**
 * Geyser Bobbin (G1543) — Pure Math & Geometry Engine
 * DOM-free ES module used by validators, simulation, renderer, and tests.
 */

import { RADII, THREAD, WIND_ALIGNMENT } from '../core/constants.js';

/**
 * Clamp a numeric value to [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  if (value <= min) return min;
  if (value >= max) return max;
  return value;
}

/**
 * Linearly interpolate between a and b by factor t.
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Squared Euclidean distance between two points.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @returns {number}
 */
export function distSq(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return dx * dx + dy * dy;
}

/**
 * Euclidean distance between two points.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @returns {number}
 */
export function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Normalize a 2D vector into a unit vector (returns {0,0} for zero length).
 * @param {{x:number,y:number}} vec
 * @returns {{x:number,y:number}}
 */
export function normalize(vec) {
  const len = Math.hypot(vec.x, vec.y);
  if (len <= 1e-9) return { x: 0, y: 0 };
  return { x: vec.x / len, y: vec.y / len };
}

/**
 * Dot product of two 2D vectors.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @returns {number}
 */
export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

/**
 * Rounded base thread cost from pixel distance: max(1, round(distance / 12)).
 * @param {number} lengthPx
 * @param {number} [pixelsPerUnit=THREAD.PIXELS_PER_UNIT]
 * @returns {number}
 */
export function computeBaseThreadCost(lengthPx, pixelsPerUnit = THREAD.PIXELS_PER_UNIT) {
  const ratio = Number(pixelsPerUnit) > 0 ? Number(pixelsPerUnit) : THREAD.PIXELS_PER_UNIT;
  const dist = Math.max(0, Number(lengthPx) || 0);
  return Math.max(THREAD.MIN_EDGE_COST, Math.round(dist / ratio));
}

/**
 * Compute base thread cost directly between two node-like points.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @returns {number}
 */
export function edgeBaseCost(a, b) {
  return computeBaseThreadCost(distance(a, b));
}

/**
 * Closest point and distance from a point to finite segment AB.
 * @param {{x:number,y:number}} point
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @returns {{x:number,y:number,t:number,distance:number}}
 */
export function pointToSegmentClosest(point, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-9) {
    return { x: a.x, y: a.y, t: 0, distance: distance(point, a) };
  }
  const apx = point.x - a.x;
  const apy = point.y - a.y;
  const t = clamp((apx * abx + apy * aby) / lenSq, 0, 1);
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  return { x: cx, y: cy, t, distance: Math.hypot(point.x - cx, point.y - cy) };
}

/**
 * Shortest distance from a point to finite segment AB.
 * @param {{x:number,y:number}} point
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @returns {number}
 */
export function pointToSegmentDistance(point, a, b) {
  return pointToSegmentClosest(point, a, b).distance;
}

/**
 * Find the nearest node within maxRadius of point.
 * @param {{x:number,y:number}} point
 * @param {Array<{id:string,x:number,y:number}>} nodes
 * @param {number} [maxRadius=RADII.NODE_HIT]
 * @returns {{node:object,distance:number}|null}
 */
export function findNearestNode(point, nodes, maxRadius = RADII.NODE_HIT) {
  if (!point || !Array.isArray(nodes) || nodes.length === 0) return null;
  let bestNode = null;
  let bestDist = Number(maxRadius);
  if (!Number.isFinite(bestDist) || bestDist < 0) bestDist = RADII.NODE_HIT;

  for (const node of nodes) {
    if (!node) continue;
    const d = distance(point, node);
    if (d <= bestDist) {
      bestDist = d;
      bestNode = node;
    }
  }
  return bestNode ? { node: bestNode, distance: bestDist } : null;
}

/**
 * Midpoint of segment AB.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @returns {{x:number,y:number}}
 */
export function edgeMidpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Unit perpendicular normal of directed segment A→B (rotated +90° CCW in math / downward-right on screen).
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @returns {{x:number,y:number}}
 */
export function edgeNormal(a, b) {
  return normalize({ x: -(b.y - a.y), y: b.x - a.x });
}

/**
 * Compute quadratic Bézier control point for curved thread tension sag.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @param {number} [sagAmount=14]
 * @param {number} [gravityBias=1]
 * @returns {{x:number,y:number}}
 */
export function computeSagControlPoint(a, b, sagAmount = 14, gravityBias = 1) {
  const mid = edgeMidpoint(a, b);
  const normal = edgeNormal(a, b);
  // Keep vertical/horizontal curve visually consistent by offsetting slightly along normal + downward gravity.
  const nx = normal.x * sagAmount * 0.4;
  const ny = (Math.abs(normal.y) < 0.2 ? gravityBias : normal.y) * sagAmount;
  return { x: mid.x + nx, y: mid.y + ny };
}

/**
 * Evaluate a quadratic Bézier curve at parameter t in [0, 1].
 * @param {{x:number,y:number}} p0
 * @param {{x:number,y:number}} p1
 * @param {{x:number,y:number}} p2
 * @param {number} t
 * @returns {{x:number,y:number}}
 */
export function sampleQuadraticBezier(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/**
 * Classify how a movement direction aligns with the active wind vector.
 * @param {{x:number,y:number}} moveVec
 * @param {{x:number,y:number}} windVec
 * @param {number} [threshold=0.45]
 * @returns {{alignment:string,dot:number}}
 */
export function classifyWindAlignment(moveVec, windVec, threshold = 0.45) {
  const m = normalize(moveVec);
  const w = normalize(windVec);
  if (Math.hypot(m.x, m.y) === 0 || Math.hypot(w.x, w.y) === 0) {
    return { alignment: WIND_ALIGNMENT.CROSSWIND, dot: 0 };
  }
  const d = clamp(dot(m, w), -1, 1);
  if (d >= threshold) {
    return { alignment: WIND_ALIGNMENT.TAILWIND, dot: d };
  }
  if (d <= -threshold) {
    return { alignment: WIND_ALIGNMENT.HEADWIND, dot: d };
  }
  return { alignment: WIND_ALIGNMENT.CROSSWIND, dot: d };
}

/**
 * Canonical edge key for undirected ("A--B") or one-way directed ("A->B") seams.
 * @param {string} fromId
 * @param {string} toId
 * @param {boolean} [directed=false]
 * @returns {string}
 */
export function edgeKey(fromId, toId, directed = false) {
  const a = String(fromId);
  const b = String(toId);
  if (directed) {
    return `${a}->${b}`;
  }
  return a < b ? `${a}--${b}` : `${b}--${a}`;
}

/**
 * Test whether two line segments AB and CD intersect (including endpoints).
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @param {{x:number,y:number}} c
 * @param {{x:number,y:number}} d
 * @returns {boolean}
 */
export function segmentsIntersect(a, b, c, d) {
  const orient = (p, q, r) => (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
  const onSegment = (p, q, r) =>
    q.x <= Math.max(p.x, r.x) + 1e-9 &&
    q.x >= Math.min(p.x, r.x) - 1e-9 &&
    q.y <= Math.max(p.y, r.y) + 1e-9 &&
    q.y >= Math.min(p.y, r.y) - 1e-9;

  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);

  if ((o1 > 1e-9 && o2 < -1e-9 || o1 < -1e-9 && o2 > 1e-9) &&
      (o3 > 1e-9 && o4 < -1e-9 || o3 < -1e-9 && o4 > 1e-9)) {
    return true;
  }
  if (Math.abs(o1) <= 1e-9 && onSegment(a, c, b)) return true;
  if (Math.abs(o2) <= 1e-9 && onSegment(a, d, b)) return true;
  if (Math.abs(o3) <= 1e-9 && onSegment(c, a, d)) return true;
  if (Math.abs(o4) <= 1e-9 && onSegment(c, b, d)) return true;
  return false;
}
