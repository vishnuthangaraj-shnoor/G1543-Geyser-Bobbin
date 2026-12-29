/**
 * Geyser Bobbin (G1543) — Pure Deterministic Steam-Wind Gust System
 * Used on Levels 3–5. Cycles deterministically from simulation time through:
 * CALM → WARN (telegraph next direction) → GUST
 * Tailwind saves 1 thread (min 1), crosswind is neutral, headwind adds pressure heat
 * without ever increasing thread cost.
 */

import { THREAD, WIND_ALIGNMENT, WIND_STATES } from '../core/constants.js';
import { classifyWindAlignment, normalize } from './geometry.js';

const DEFAULT_CALM = 4.5;
const DEFAULT_WARN = 2.0;
const DEFAULT_GUST = 4.5;

const DEFAULT_DIRECTIONS = Object.freeze([
  Object.freeze({ x: 1, y: 0, label: 'East' }),
  Object.freeze({ x: 0, y: 1, label: 'South' }),
  Object.freeze({ x: -1, y: 0, label: 'West' }),
  Object.freeze({ x: 0, y: -1, label: 'North' }),
]);

function normalizeDirectionList(directions) {
  const source =
    Array.isArray(directions) && directions.length > 0 ? directions : DEFAULT_DIRECTIONS;
  return source.map((dir) => {
    const unit = normalize({ x: Number(dir?.x) || 0, y: Number(dir?.y) || 0 });
    const safeUnit = unit.x === 0 && unit.y === 0 ? { x: 1, y: 0 } : unit;
    return {
      x: safeUnit.x,
      y: safeUnit.y,
      angle: Math.atan2(safeUnit.y, safeUnit.x),
      label: typeof dir?.label === 'string' && dir.label ? dir.label : 'Wind',
    };
  });
}

/**
 * Create a fresh deterministic wind state from a level's wind config.
 * @param {object} [config]
 */
export function createWindState(config = {}) {
  const enabled = Boolean(config && config.enabled);
  const calm = Math.max(0.5, Number(config?.calm) || DEFAULT_CALM);
  const warn = Math.max(0.5, Number(config?.warn) || DEFAULT_WARN);
  const gust = Math.max(0.5, Number(config?.gust) || DEFAULT_GUST);
  const directions = normalizeDirectionList(config?.directions);
  const period = calm + warn + gust;

  const state = {
    enabled,
    calm,
    warn,
    gust,
    period,
    directions,
    state: WIND_STATES.CALM,
    prevState: WIND_STATES.CALM,
    cycleIndex: 0,
    activeDirection: { x: 0, y: 0, angle: 0, label: 'Calm' },
    nextDirection: directions[0],
    strength: 0,
    phaseProgress: 0,
    timeRemaining: calm,
    warnProgress: 0,
  };

  if (enabled) {
    stepWind(state, 0);
  }
  return state;
}

/**
 * Advance wind deterministically from simulation time.
 * @param {object} windState
 * @param {number} simTime
 */
export function stepWind(windState, simTime) {
  if (!windState || !windState.enabled) {
    return { changed: false, state: WIND_STATES.CALM, strength: 0 };
  }

  const t = Math.max(0, Number(simTime) || 0);
  const { calm, warn, gust, period, directions } = windState;
  const cycleIndex = Math.floor(t / period);
  const local = t % period;
  const targetDir = directions[cycleIndex % directions.length];
  const prevState = windState.state;

  windState.prevState = prevState;
  windState.cycleIndex = cycleIndex;
  windState.nextDirection = targetDir;

  if (local < calm) {
    windState.state = WIND_STATES.CALM;
    windState.activeDirection = { x: 0, y: 0, angle: targetDir.angle, label: 'Calm' };
    windState.strength = 0;
    windState.phaseProgress = local / calm;
    windState.timeRemaining = calm - local;
    windState.warnProgress = 0;
  } else if (local < calm + warn) {
    const inW = local - calm;
    windState.state = WIND_STATES.WARN;
    windState.activeDirection = { ...targetDir };
    windState.strength = 0;
    windState.phaseProgress = inW / warn;
    windState.timeRemaining = warn - inW;
    windState.warnProgress = inW / warn;
  } else {
    const inG = local - calm - warn;
    windState.state = WIND_STATES.GUST;
    windState.activeDirection = { ...targetDir };
    windState.strength = 1;
    windState.phaseProgress = Math.min(1, inG / gust);
    windState.timeRemaining = Math.max(0, gust - inG);
    windState.warnProgress = 0;
  }

  return {
    changed: prevState !== windState.state,
    prevState,
    state: windState.state,
    direction: windState.activeDirection,
    nextDirection: windState.nextDirection,
    strength: windState.strength,
    timeRemaining: windState.timeRemaining,
  };
}

/**
 * Evaluate wind alignment and thread-cost delta for winding from `fromNode` to `toNode`.
 * Tailwind saves 1 thread (min 1 enforced by winding engine); headwind never adds thread cost.
 */
export function evaluateWindForEdge(windState, fromNode, toNode) {
  if (
    !windState ||
    !windState.enabled ||
    windState.state !== WIND_STATES.GUST ||
    !fromNode ||
    !toNode
  ) {
    return {
      alignment: WIND_ALIGNMENT.CROSSWIND,
      dot: 0,
      costDelta: 0,
      tailwind: false,
      headwind: false,
    };
  }

  const moveVec = { x: toNode.x - fromNode.x, y: toNode.y - fromNode.y };
  const { alignment, dot } = classifyWindAlignment(moveVec, windState.activeDirection);

  if (alignment === WIND_ALIGNMENT.TAILWIND) {
    return {
      alignment,
      dot,
      costDelta: -THREAD.TAILWIND_SAVINGS,
      tailwind: true,
      headwind: false,
    };
  }

  if (alignment === WIND_ALIGNMENT.HEADWIND) {
    return {
      alignment,
      dot,
      costDelta: 0,
      tailwind: false,
      headwind: true,
    };
  }

  return {
    alignment: WIND_ALIGNMENT.CROSSWIND,
    dot,
    costDelta: 0,
    tailwind: false,
    headwind: false,
  };
}
