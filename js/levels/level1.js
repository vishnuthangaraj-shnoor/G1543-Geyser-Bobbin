/**
 * Geyser Bobbin (G1543) — Level 1: Calm Basin
 * 7 nodes, 1 spool, 8 target edges, 2 optional shortcut traps,
 * 1 geyser on an optional edge, step-by-step hints.
 */

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

export const level1 = deepFreeze({
  id: 1,
  name: 'Calm Basin',
  subtitle: 'Foundations',
  description:
    'Trace all 8 blueprint seams using your single brass spool. Avoid dashed shortcut traps — they cost thread and spike boiler pressure.',
  parTime: 45,
  targetScore: 1800,
  nodes: [
    { id: 'N1', x: 250, y: 360, label: 'W' },
    { id: 'N2', x: 460, y: 205, label: 'NW' },
    { id: 'N3', x: 460, y: 515, label: 'SW' },
    { id: 'N4', x: 640, y: 360, label: 'HUB' },
    { id: 'N5', x: 820, y: 205, label: 'NE' },
    { id: 'N6', x: 820, y: 515, label: 'SE' },
    { id: 'N7', x: 1030, y: 360, label: 'E' },
  ],
  edges: [
    // 8 required target seams
    { from: 'N1', to: 'N2', targetWraps: 1 },
    { from: 'N1', to: 'N3', targetWraps: 1 },
    { from: 'N2', to: 'N4', targetWraps: 1 },
    { from: 'N3', to: 'N4', targetWraps: 1 },
    { from: 'N4', to: 'N5', targetWraps: 1 },
    { from: 'N4', to: 'N6', targetWraps: 1 },
    { from: 'N5', to: 'N7', targetWraps: 1 },
    { from: 'N6', to: 'N7', targetWraps: 1 },
    // 2 optional shortcut trap seams
    { from: 'N2', to: 'N5', optional: true },
    { from: 'N3', to: 'N6', optional: true },
  ],
  spools: [
    {
      id: 'A',
      name: 'Cyan Coil',
      symbol: '●',
      color: '#68d2e8',
      dash: [],
      startNode: 'N1',
      maxThread: 230,
      lane: 'Basin',
    },
  ],
  geysers: [
    {
      id: 'G1',
      x: 640,
      y: 205,
      blockedEdges: ['N2--N5'],
      calm: 4.0,
      warn: 2.0,
      erupt: 3.0,
      cool: 1.5,
      phaseOffset: 1.5,
      indicator: false,
    },
  ],
  pressure: {
    start: 8,
    riseRate: 0.65,
    eruptBonusRate: 0.45,
    wrapRelief: 6,
    trapHeat: 14,
    headwindHeat: 0,
    purgeRelief: 30,
    purgeCooldown: 8,
    purgeThreadCost: 0,
    graceSec: 2.5,
  },
  wind: { enabled: false },
  zones: [{ label: 'Calm Basin', x: 640, y: 108 }],
  hints: [
    { id: 'h1', text: 'Drag from the active Cyan Coil (●) or use WASD/Arrows + Space to wind a solid blueprint seam.' },
    { id: 'h2', text: 'Click any visited node (or move onto it and press Space) to re-anchor for free — no thread lost!' },
    { id: 'h3', text: 'Skip the dashed shortcut seams (top & bottom). They drain thread, raise pressure, and break your combo.' },
    { id: 'h4', text: 'Press Z to undo a mistake, or V to Purge boiler pressure when the valve glows ready.' },
  ],
});
