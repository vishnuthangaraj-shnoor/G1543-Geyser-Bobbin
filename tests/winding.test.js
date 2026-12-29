/**
 * Geyser Bobbin (G1543) — Winding, Re-Anchor, Undo & Stage-Lock Tests
 */

import { createGraphState, getActiveSpool } from '../js/engine/graphState.js';
import {
  applyMove,
  MOVE_REASONS,
  switchSpool,
  undoLastMove,
  unlockStage,
} from '../js/engine/winding.js';
import { getLevelById } from '../js/levels/index.js';

export function runWindingTests(t) {
  t.test('geyser-blocked moves reject with zero thread loss', () => {
    const g = createGraphState(getLevelById(1));
    const before = getActiveSpool(g).thread;
    const res = applyMove(g, 'N2', { blockedEdges: new Set(['N1--N2']) });
    t.equal(res.ok, false);
    t.equal(res.reason, MOVE_REASONS.BLOCKED_GEYSER);
    t.equal(getActiveSpool(g).thread, before);
  });

  t.test('optional traps break combo and lossless undo refunds exact thread', () => {
    const g = createGraphState(getLevelById(1));
    t.equal(applyMove(g, 'N2').ok, true);
    const trap = applyMove(g, 'N5');
    t.equal(trap.isOptional, true);
    t.equal(trap.breaksCombo, true);
    const afterTrap = getActiveSpool(g).thread;
    const u = undoLastMove(g);
    t.equal(u.ok, true);
    t.equal(u.refunded, trap.cost);
    t.equal(getActiveSpool(g).thread, afterTrap + trap.cost);
    t.equal(g.optionalTrapsHit, 0);
  });

  t.test('double-wrap relay completes on second wrap and free re-anchor works', () => {
    const g = createGraphState(getLevelById(3));
    t.equal(applyMove(g, 'A2').ok, true);
    const first = applyMove(g, 'B2');
    t.equal(first.isRelay, true);
    t.equal(first.completedEdge, false);
    const second = applyMove(g, 'A2');
    t.equal(second.type, 'WIND');
    t.equal(second.completedEdge, true);
    const re = applyMove(g, 'B2');
    t.equal(re.type, 'REANCHOR');
    t.equal(re.cost, 0);
  });

  t.test('one-way seams reject reverse winding with zero thread loss', () => {
    const g = createGraphState(getLevelById(4));
    t.equal(applyMove(g, 'L6').ok, true);
    const before = getActiveSpool(g).thread;
    const bad = applyMove(g, 'L5');
    t.equal(bad.reason, MOVE_REASONS.WRONG_DIRECTION);
    t.equal(getActiveSpool(g).thread, before);
  });

  t.test('Stage B core spool remains locked until Stage B unlocks', () => {
    const g = createGraphState(getLevelById(5));
    t.equal(switchSpool(g, 'C').reason, MOVE_REASONS.SPOOL_LOCKED);
    t.deepEqual(unlockStage(g, 'B'), ['C']);
    t.equal(switchSpool(g, 'C').ok, true);
  });
}
