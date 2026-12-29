/**
 * Geyser Bobbin (G1543) — Zero-Dependency Test Runner (Browser & Node)
 * Usage (Node): node ./tests/runTests.js
 * Usage (Browser): open ./tests/index.html via local HTTP server
 */

import { runGeometryTests } from './geometry.test.js';
import { runLevelsTests } from './levels.test.js';
import { runPressureTests } from './pressure.test.js';
import { runScoringTests } from './scoring.test.js';
import { runVentCycleTests } from './ventCycles.test.js';
import { runWindingTests } from './winding.test.js';

function createRunner() {
  const results = [];

  function assertEq(actual, expected, msg) {
    if (!Object.is(actual, expected)) {
      throw new Error(msg || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  }

  function deepEqual(actual, expected, msg) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(msg || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  }

  function assertOk(value, msg) {
    if (!value) {
      throw new Error(msg || `Expected truthy value, got ${JSON.stringify(value)}`);
    }
  }

  function test(name, fn) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (err) {
      results.push({ name, passed: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  return { test, equal: assertEq, deepEqual, ok: assertOk, results };
}

export function runAllTests() {
  const suites = [
    ['Geometry', runGeometryTests],
    ['Levels', runLevelsTests],
    ['Winding', runWindingTests],
    ['Pressure', runPressureTests],
    ['VentCycles', runVentCycleTests],
    ['Scoring', runScoringTests],
  ];

  const all = [];
  for (const [suiteName, fn] of suites) {
    const runner = createRunner();
    fn(runner);
    for (const r of runner.results) {
      all.push({ suite: suiteName, ...r });
    }
  }

  const passed = all.filter((r) => r.passed).length;
  const failed = all.length - passed;
  return { total: all.length, passed, failed, results: all };
}

// Auto-run in Node CLI or browser test page.
const isNode = typeof process !== 'undefined' && Boolean(process.versions?.node);
if (isNode) {
  const summary = runAllTests();
  for (const r of summary.results) {
    const mark = r.passed ? 'PASS' : 'FAIL';
    console.log(`[${mark}] ${r.suite} :: ${r.name}${r.error ? ` — ${r.error}` : ''}`);
  }
  console.log(`\nTotal: ${summary.total} | Passed: ${summary.passed} | Failed: ${summary.failed}`);
  if (summary.failed > 0) process.exit(1);
} else if (typeof document !== 'undefined') {
  const out = document.getElementById('test-results');
  const summaryEl = document.getElementById('test-summary');
  const summary = runAllTests();
  if (summaryEl) {
    summaryEl.textContent = `${summary.passed} / ${summary.total} passed (${summary.failed} failed)`;
  }
  if (out) {
    out.replaceChildren();
    for (const r of summary.results) {
      const li = document.createElement('li');
      li.className = r.passed ? 'pass' : 'fail';
      li.textContent = `[${r.passed ? 'PASS' : 'FAIL'}] ${r.suite} :: ${r.name}${r.error ? ` — ${r.error}` : ''}`;
      out.appendChild(li);
    }
  }
}
