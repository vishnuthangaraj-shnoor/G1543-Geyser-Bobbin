/**
 * Geyser Bobbin (G1543) — Shared Constants & Frozen Enums
 * Pure ES module with zero DOM dependencies (safe in browser and Node).
 */

export const GAME_ID = 'G1543';
export const GAME_TITLE = 'Geyser Bobbin';
export const STORAGE_KEY = 'geyser_bobbin_v1';
export const TOTAL_LEVELS = 5;

/** Logical stage dimensions (16:9). */
export const STAGE = Object.freeze({
  WIDTH: 1280,
  HEIGHT: 720,
  ASPECT_RATIO: 16 / 9,
  BOARD_PADDING: 36,
});

/** Fixed-timestep simulation timing. */
export const TIMING = Object.freeze({
  FIXED_DT: 1 / 60,
  MAX_FRAME_DT: 0.05,
  MAX_SUBSTEPS: 5,
  SPOOL_EMPTY_GRACE_SEC: 1.2,
  PRESSURE_GRACE_SEC: 2.0,
  STAGE_UNLOCK_RELIEF: 12,
});

/** Pixel-to-thread cost ratio (12px = 1 unit). */
export const THREAD = Object.freeze({
  PIXELS_PER_UNIT: 12,
  MIN_EDGE_COST: 1,
  MIN_SURPLUS_RATIO: 0.15,
  TAILWIND_SAVINGS: 1,
});

/** Hit-testing and spatial clearance radii (in logical stage pixels). */
export const RADII = Object.freeze({
  NODE_VISUAL: 18,
  NODE_HIT: 32,
  SPOOL_VISUAL: 24,
  SPOOL_HIT: 36,
  EDGE_HIT: 16,
  GEYSER_CRATER: 22,
  MIN_NODE_SPACING: 80,
  NODE_EDGE_CLEARANCE: 28,
  GEYSER_NODE_CLEARANCE: 40,
});

/** Central boiler pressure thresholds (0–100). */
export const PRESSURE = Object.freeze({
  MIN: 0,
  MAX: 100,
  ELEVATED_AT: 50,
  CRITICAL_AT: 75,
});

/** Ring-buffer, pool, and UI caps. */
export const LIMITS = Object.freeze({
  LOG_BUFFER_SIZE: 500,
  PARTICLE_POOL_SIZE: 260,
  MAX_TOASTS: 3,
  MAX_COMBO: 4,
  STARS_PER_LEVEL: 3,
});

/** Keyboard bindings using KeyboardEvent.code values. */
export const KEY_BINDINGS = Object.freeze({
  UP: Object.freeze(['KeyW', 'ArrowUp']),
  DOWN: Object.freeze(['KeyS', 'ArrowDown']),
  LEFT: Object.freeze(['KeyA', 'ArrowLeft']),
  RIGHT: Object.freeze(['KeyD', 'ArrowRight']),
  CONFIRM: Object.freeze(['Space', 'Enter']),
  SWITCH_SPOOL: Object.freeze(['Tab']),
  UNDO: Object.freeze(['KeyZ']),
  PURGE: Object.freeze(['KeyV']),
  RESTART: Object.freeze(['KeyR']),
  PAUSE: Object.freeze(['KeyP', 'Escape']),
  MUTE: Object.freeze(['KeyM']),
  DEBUG: Object.freeze(['F2', 'Backquote']),
});

/** Top-level screen flow states. */
export const SCREENS = Object.freeze({
  BOOT: 'BOOT',
  TITLE: 'TITLE',
  LEVEL_SELECT: 'LEVEL_SELECT',
  LEVEL_INTRO: 'LEVEL_INTRO',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  CAMPAIGN_COMPLETE: 'CAMPAIGN_COMPLETE',
  ERROR: 'ERROR',
});

/** Deterministic geyser eruption cycle phases. */
export const GEYSER_PHASES = Object.freeze({
  CALM: 'CALM',
  WARNING: 'WARNING',
  ERUPTING: 'ERUPTING',
  COOLING: 'COOLING',
});

/** Steam-wind gust cycle states (Levels 3–5). */
export const WIND_STATES = Object.freeze({
  CALM: 'CALM',
  WARN: 'WARN',
  GUST: 'GUST',
});

/** Wind alignment classifications relative to a wound edge. */
export const WIND_ALIGNMENT = Object.freeze({
  TAILWIND: 'TAILWIND',
  CROSSWIND: 'CROSSWIND',
  HEADWIND: 'HEADWIND',
});

/** Boiler pressure warning zones. */
export const PRESSURE_ZONES = Object.freeze({
  NOMINAL: 'NOMINAL',
  ELEVATED: 'ELEVATED',
  CRITICAL: 'CRITICAL',
  LIMIT: 'LIMIT',
});

/** Logger severity levels (ordered low → high). */
export const LOG_LEVELS = Object.freeze({
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
  OFF: 4,
});

/** Game-over loss reason identifiers. */
export const LOSS_REASONS = Object.freeze({
  PRESSURE_LIMIT: 'PRESSURE_LIMIT',
  SPOOL_EMPTY: 'SPOOL_EMPTY',
});
