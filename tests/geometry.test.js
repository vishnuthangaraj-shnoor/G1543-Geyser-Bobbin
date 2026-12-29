/**
 * Geyser Bobbin (G1543) — Geometry & Math Tests (zero-dependency, browser & Node)
 */

import { WIND_ALIGNMENT } from '../js/core/constants.js';
import * as g from '../js/engine/geometry.js';

export function runGeometryTests(t) {
  t.test('clamp bounds values', () => {
    t.equal(g.clamp(-5, 0, 10), 0);
    t.equal(g.clamp(5, 0, 10), 5);
    t.equal(g.clamp(15, 0, 10), 10);
  });

  t.test('lerp interpolates linearly', () => {
    t.equal(g.lerp(10, 20, 0), 10);
    t.equal(g.lerp(10, 20, 0.25), 12.5);
    t.equal(g.lerp(10, 20, 1), 20);
  });

  t.test('distance, normalize, and dot product', () => {
    t.equal(g.distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
    t.deepEqual(g.normalize({ x: 0, y: 0 }), { x: 0, y: 0 });
    t.ok(Math.abs(g.normalize({ x: 3, y: 4 }).x - 0.6) < 1e-9);
    t.equal(g.dot({ x: 2, y: 3 }, { x: 4, y: -1 }), 5);
  });

  t.test('computeBaseThreadCost rounds distance / 12 with minimum 1', () => {
    t.equal(g.computeBaseThreadCost(0), 1);
    t.equal(g.computeBaseThreadCost(5), 1);
    t.equal(g.computeBaseThreadCost(120), 10);
    t.equal(g.computeBaseThreadCost(126), 11);
  });

  t.test('pointToSegmentDistance and findNearestNode', () => {
    t.ok(Math.abs(g.pointToSegmentDistance({ x: 5, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 }) - 4) < 1e-9);
    const hit = g.findNearestNode({ x: 12, y: 12 }, [{ id: 'A', x: 10, y: 10 }, { id: 'B', x: 90, y: 90 }], 32);
    t.equal(hit.node.id, 'A');
  });

  t.test('edge midpoint, normal, sag curve, wind alignment, edge keys', () => {
    t.deepEqual(g.edgeMidpoint({ x: 0, y: 0 }, { x: 10, y: 20 }), { x: 5, y: 10 });
    t.ok(Math.abs(g.edgeNormal({ x: 0, y: 0 }, { x: 10, y: 0 }).y - 1) < 1e-9);
    const ctrl = g.computeSagControlPoint({ x: 0, y: 0 }, { x: 100, y: 0 }, 12);
    t.equal(ctrl.x, 50);
    t.equal(g.classifyWindAlignment({ x: 1, y: 0 }, { x: 1, y: 0 }).alignment, WIND_ALIGNMENT.TAILWIND);
    t.equal(g.classifyWindAlignment({ x: 0, y: 1 }, { x: 1, y: 0 }).alignment, WIND_ALIGNMENT.CROSSWIND);
    t.equal(g.classifyWindAlignment({ x: -1, y: 0 }, { x: 1, y: 0 }).alignment, WIND_ALIGNMENT.HEADWIND);
    t.equal(g.edgeKey('B', 'A', false), 'A--B');
    t.equal(g.edgeKey('B', 'A', true), 'B->A');
    t.equal(g.segmentsIntersect({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }), true);
    t.equal(g.segmentsIntersect({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 }), false);
  });
}
