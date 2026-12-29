/**
 * Geyser Bobbin (G1543) — Pressure Gauge, Grace Window & Purge Valve Tests
 */

import { PRESSURE_ZONES } from '../js/core/constants.js';
import {
  applyWrapRelief,
  canPurge,
  createPressureState,
  PURGE_REASONS,
  stepPressure,
  triggerPurge,
} from '../js/engine/pressure.js';

export function runPressureTests(t) {
  t.test('pressure zones advance and eruption bonus rate applies', () => {
    const p = createPressureState({ start: 48, riseRate: 2, eruptBonusRate: 3 });
    t.equal(p.zone, PRESSURE_ZONES.NOMINAL);
    stepPressure(p, 1, 1);
    t.equal(p.value, 53);
    t.equal(p.zone, PRESSURE_ZONES.ELEVATED);
    stepPressure(p, 12, 0);
    t.equal(p.zone, PRESSURE_ZONES.CRITICAL);
  });

  t.test('limit triggers grace window without same-tick expiry and supports close-call save', () => {
    const p = createPressureState({
      start: 95,
      riseRate: 10,
      wrapRelief: 10,
      graceSec: 2,
      purgeRelief: 30,
      purgeCooldown: 5,
      purgeThreadCost: 12,
    });
    stepPressure(p, 5, 0);
    t.equal(p.zone, PRESSURE_ZONES.LIMIT);
    t.equal(p.inGrace, true);
    t.equal(p.expired, false);

    const lowSpool = { thread: 8, locked: false };
    t.equal(canPurge(p, lowSpool).reason, PURGE_REASONS.INSUFFICIENT_THREAD);

    const okSpool = { thread: 20, locked: false };
    const pg = triggerPurge(p, okSpool);
    t.equal(pg.ok, true);
    t.equal(pg.closeCallSave, true);
    t.equal(okSpool.thread, 8);
    t.equal(p.value, 70);
    t.equal(p.closeCallSaves, 1);
    t.equal(canPurge(p, okSpool).reason, PURGE_REASONS.COOLDOWN);
  });

  t.test('grace expires cleanly when pressure stays at 100', () => {
    const p = createPressureState({ start: 100, riseRate: 1, graceSec: 1.0 });
    stepPressure(p, 0.5, 0); // enters grace
    t.equal(p.expired, false);
    stepPressure(p, 1.1, 0); // expires
    t.equal(p.expired, true);
    applyWrapRelief(p);
    t.ok(p.value < 100);
  });
}
