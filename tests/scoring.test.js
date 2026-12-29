/**
 * Geyser Bobbin (G1543) — Scoring, Stars & Simulation End-to-End Tests
 */

import { LOSS_REASONS } from '../js/core/constants.js';
import { getActiveSpool } from '../js/engine/graphState.js';
import { createScoreState, finalizeScore, scoreMove } from '../js/engine/scoring.js';
import {
  createSimulation,
  executeSimMove,
  executeSwitchSpool,
  executeUndo,
  SIM_OUTCOMES,
  stepSimulation,
} from '../js/engine/simulation.js';
import { getLevelById } from '../js/levels/index.js';

export function runScoringTests(t) {
  t.test('combo scales up to x4 and traps reset combo with penalty', () => {
    const s = createScoreState({ parTime: 60, targetScore: 1000 });
    for (let i = 0; i < 8; i += 1) {
      scoreMove(s, { type: 'WIND', isOptional: false, isRelay: false, completedEdge: true, tailwindSaved: 0, headwind: false });
    }
    t.equal(s.maxCombo, 4);
    const trap = scoreMove(s, { type: 'WIND', isOptional: true });
    t.equal(trap.combo, 1);
    t.equal(trap.penalty, true);
    const breakdown = finalizeScore(s, { elapsedTime: 30, remainingThread: 50, peakPressure: 40, trapsHit: 1 });
    t.ok(breakdown.score > 0);
    t.ok(breakdown.stars >= 1 && breakdown.stars <= 2); // trap prevents 3 stars
  });

  t.test('Level 1 completes cleanly via simulation arbiter', () => {
    const sim = createSimulation(getLevelById(1));
    for (const target of ['N2', 'N4', 'N5', 'N7', 'N6', 'N4', 'N3', 'N1']) {
      const r = executeSimMove(sim, target);
      t.equal(r.ok, true);
    }
    t.equal(sim.outcome, SIM_OUTCOMES.WIN);
    t.equal(sim.scoring.stars, 3);
  });

  t.test('Level 5 Stage A unlock grants relief and shifts to Spool C', () => {
    const sim = createSimulation(getLevelById(5));
    sim.pressure.value = 50;
    for (const m of ['OW2', 'CL', 'OW4', 'OW1', 'OW3', 'OW4']) {
      t.equal(executeSimMove(sim, m).ok, true);
    }
    stepSimulation(sim, 6.0);
    executeSwitchSpool(sim, 'B');
    for (const m of ['OE2', 'CR', 'OE4', 'OE1', 'OE3', 'OE4']) {
      t.equal(executeSimMove(sim, m).ok, true);
    }
    t.equal(sim.graph.unlockedStages.has('B'), true);
    t.equal(getActiveSpool(sim.graph).id, 'C');
  });

  t.test('spool-empty waits 1.2s grace timer and allows undo recovery', () => {
    const sim = createSimulation(getLevelById(1));
    executeSimMove(sim, 'N2');
    getActiveSpool(sim.graph).thread = 0;
    stepSimulation(sim, 0.5);
    t.equal(sim.outcome, SIM_OUTCOMES.RUNNING);
    t.equal(executeUndo(sim).ok, true);
    stepSimulation(sim, 1.5);
    t.equal(sim.outcome, SIM_OUTCOMES.RUNNING);
    getActiveSpool(sim.graph).thread = 0;
    stepSimulation(sim, 1.3);
    t.equal(sim.outcome, SIM_OUTCOMES.LOSS);
    t.equal(sim.lossReason, LOSS_REASONS.SPOOL_EMPTY);
  });
}
