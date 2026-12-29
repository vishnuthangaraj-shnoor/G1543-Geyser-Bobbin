/**
 * Geyser Bobbin (G1543) — All 5 Levels Validity & Reachability Tests
 */

import { validateAllLevels, validateLevel } from '../js/engine/validators.js';
import { LEVELS } from '../js/levels/index.js';

export function runLevelsTests(t) {
  t.test('all 5 levels are registered, frozen, and pass full validation', () => {
    t.equal(LEVELS.length, 5);
    const summary = validateAllLevels(LEVELS);
    t.equal(summary.valid, true, summary.errors.join('; '));
    for (const lvl of LEVELS) {
      t.equal(Object.isFrozen(lvl), true);
    }
  });

  t.test('each level has >= 15% thread surplus and expected structural counts', () => {
    const expected = [
      { id: 1, nodes: 7, requiredEdges: 8, requiredWraps: 8, spools: 1, geysers: 1 },
      { id: 2, nodes: 10, requiredEdges: 12, requiredWraps: 12, spools: 2, geysers: 3 },
      { id: 3, nodes: 9, requiredEdges: 12, requiredWraps: 14, spools: 2, geysers: 4 },
      { id: 4, nodes: 12, requiredEdges: 16, requiredWraps: 18, spools: 2, geysers: 4 },
      { id: 5, nodes: 13, requiredEdges: 20, requiredWraps: 24, spools: 3, geysers: 6 },
    ];

    for (const exp of expected) {
      const lvl = LEVELS.find((l) => l.id === exp.id);
      const res = validateLevel(lvl);
      t.equal(res.valid, true);
      t.equal(res.stats.nodes, exp.nodes);
      t.equal(res.stats.requiredEdges, exp.requiredEdges);
      t.equal(res.stats.requiredWraps, exp.requiredWraps);
      t.equal(res.stats.spools, exp.spools);
      t.equal(res.stats.geysers, exp.geysers);
      t.ok(res.stats.surplusRatio >= 0.15, `Level ${exp.id} surplus ${res.stats.surplusRatio} < 0.15`);
    }
  });

  t.test('validator rejects bad spacing, duplicates, low surplus, and broken pairs', () => {
    const bad = {
      id: 99,
      name: 'Invalid',
      nodes: [
        { id: 'A', x: 10, y: 10 },
        { id: 'B', x: 40, y: 10 },
      ],
      edges: [
        { from: 'A', to: 'B' },
        { from: 'B', to: 'A' },
      ],
      spools: [{ id: 's1', startNode: 'A', maxThread: 1 }],
      geysers: [{ id: 'g1', x: 300, y: 300, linkedPair: 'missing' }],
    };
    const res = validateLevel(bad);
    t.equal(res.valid, false);
    t.ok(res.errors.length >= 4);
  });
}
