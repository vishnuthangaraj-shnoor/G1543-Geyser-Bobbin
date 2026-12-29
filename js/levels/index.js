/**
 * Geyser Bobbin (G1543) — Level Registry (auto-validates on load)
 */

import { assertValidLevel, validateAllLevels } from '../engine/validators.js';
import { level1 } from './level1.js';
import { level2 } from './level2.js';

export const LEVELS = Object.freeze([level1, level2]);

// Auto-validate every registered level on module load.
for (const level of LEVELS) {
  assertValidLevel(level);
}

/**
 * Retrieve a level definition by numeric id (1-based).
 * @param {number} id
 * @returns {object|null}
 */
export function getLevelById(id) {
  const num = Number(id);
  return LEVELS.find((lvl) => lvl.id === num) ?? null;
}

/**
 * Return total number of registered levels.
 * @returns {number}
 */
export function getLevelCount() {
  return LEVELS.length;
}

/**
 * Run validation across all registered levels and return the full report.
 */
export function getLevelValidationSummary() {
  return validateAllLevels(LEVELS);
}
