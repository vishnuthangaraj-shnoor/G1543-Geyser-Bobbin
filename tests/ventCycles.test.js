/**
 * Geyser Bobbin (G1543) — Deterministic Geyser Cycle & Linked Pair Sync Tests
 */

import { GEYSER_PHASES } from '../js/core/constants.js';
import {
  createVentState,
  forceEruptVent,
  isEdgeBlocked,
  stepVents,
} from '../js/engine/ventCycles.js';

export function runVentCycleTests(t) {
  t.test('cycles deterministically CALM → WARNING → ERUPTING → COOLING', () => {
    const vs = createVentState([
      { id: 'G1', x: 300, y: 200, blockedEdges: ['A--B'], calm: 4, warn: 2, erupt: 3, cool: 3, phaseOffset: 0 },
    ]);
    stepVents(vs, 1);
    t.equal(vs.byId.get('G1').phase, GEYSER_PHASES.CALM);
    t.equal(isEdgeBlocked(vs, 'A--B'), false);

    stepVents(vs, 5);
    t.equal(vs.byId.get('G1').phase, GEYSER_PHASES.WARNING);
    t.ok(vs.byId.get('G1').warnProgress > 0 && vs.byId.get('G1').warnProgress < 1);
    t.equal(isEdgeBlocked(vs, 'A--B'), false);

    stepVents(vs, 7);
    t.equal(vs.byId.get('G1').phase, GEYSER_PHASES.ERUPTING);
    t.equal(isEdgeBlocked(vs, 'A--B'), true);

    stepVents(vs, 10);
    t.equal(vs.byId.get('G1').phase, GEYSER_PHASES.COOLING);
    t.equal(isEdgeBlocked(vs, 'A--B'), false);
  });

  t.test('linked inverse pairs stay permanently alternating across 1000 cycles', () => {
    const vs = createVentState([
      { id: 'G1', x: 300, y: 200, blockedEdges: ['A--B'], calm: 4, warn: 2, erupt: 3, cool: 3, phaseOffset: 0, linkedPair: 'G2' },
      { id: 'G2', x: 700, y: 200, blockedEdges: ['C--D'], calm: 4, warn: 2, erupt: 3, cool: 3, phaseOffset: 6, linkedPair: 'G1' },
    ]);
    for (let time = 0; time < 12000; time += 1.73) {
      stepVents(vs, time);
      t.ok(!(vs.byId.get('G1').erupting && vs.byId.get('G2').erupting), `Mutual eruption at t=${time}`);
    }
  });

  t.test('forceEruptVent forces immediate blocking eruption', () => {
    const vs = createVentState([
      { id: 'G1', x: 300, y: 200, blockedEdges: ['A--B'], calm: 4, warn: 2, erupt: 3, cool: 3, phaseOffset: 0 },
    ]);
    stepVents(vs, 1);
    t.equal(isEdgeBlocked(vs, 'A--B'), false);
    forceEruptVent(vs, 'G1');
    t.equal(isEdgeBlocked(vs, 'A--B'), true);
  });
}
