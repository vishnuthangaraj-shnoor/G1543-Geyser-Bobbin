/**
 * Geyser Bobbin (G1543) — Level 2: Split Lanes
 * 10 nodes, 2 spools across west/east split lanes, 12 target edges,
 * 2 optional traps, 2 alternating blocking geysers + 1 central indicator vent.
 */

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

export const level2 = deepFreeze({
  id: 2,
  name: 'Split Lanes',
  subtitle: 'Dual Spools',
  description:
    'Coordinate two spools across west and east lanes. Watch the central indicator vent — linked geysers alternate so one lane stays clear.',
  parTime: 60,
  targetScore: 2800,
  nodes: [
    // West lane
    { id: 'W1', x: 200, y: 215, label: 'W1', zone: 'west' },
    { id: 'W2', x: 440, y: 165, label: 'W2', zone: 'west' },
    { id: 'W3', x: 200, y: 505, label: 'W3', zone: 'west' },
    { id: 'W4', x: 440, y: 555, label: 'W4', zone: 'west' },
    { id: 'W5', x: 520, y: 360, label: 'W5', zone: 'west' },
    // East lane
    { id: 'E1', x: 1080, y: 215, label: 'E1', zone: 'east' },
    { id: 'E2', x: 840, y: 165, label: 'E2', zone: 'east' },
    { id: 'E3', x: 1080, y: 505, label: 'E3', zone: 'east' },
    { id: 'E4', x: 840, y: 555, label: 'E4', zone: 'east' },
    { id: 'E5', x: 760, y: 360, label: 'E5', zone: 'east' },
  ],
  edges: [
    // West lane (6 required edges)
    { from: 'W1', to: 'W2', targetWraps: 1 },
    { from: 'W1', to: 'W3', targetWraps: 1 },
    { from: 'W3', to: 'W4', targetWraps: 1 },
    { from: 'W2', to: 'W5', targetWraps: 1 },
    { from: 'W4', to: 'W5', targetWraps: 1 },
    { from: 'W1', to: 'W5', targetWraps: 1 },
    // East lane (6 required edges)
    { from: 'E1', to: 'E2', targetWraps: 1 },
    { from: 'E1', to: 'E3', targetWraps: 1 },
    { from: 'E3', to: 'E4', targetWraps: 1 },
    { from: 'E2', to: 'E5', targetWraps: 1 },
    { from: 'E4', to: 'E5', targetWraps: 1 },
    { from: 'E1', to: 'E5', targetWraps: 1 },
    // 2 optional cross-lane shortcut traps
    { from: 'W2', to: 'E2', optional: true },
    { from: 'W4', to: 'E4', optional: true },
  ],
  spools: [
    {
      id: 'A',
      name: 'West Coil',
      symbol: '●',
      color: '#68d2e8',
      dash: [],
      startNode: 'W1',
      maxThread: 185,
      lane: 'West',
    },
    {
      id: 'B',
      name: 'East Coil',
      symbol: '◆',
      color: '#f0b354',
      dash: [10, 6],
      startNode: 'E1',
      maxThread: 185,
      lane: 'East',
    },
  ],
  geysers: [
    {
      id: 'G1',
      x: 320,
      y: 190,
      blockedEdges: ['W1--W2'],
      calm: 4.0,
      warn: 2.0,
      erupt: 3.5,
      cool: 2.5,
      phaseOffset: 0.0,
      linkedPair: 'G2',
      indicator: false,
    },
    {
      id: 'G2',
      x: 960,
      y: 190,
      blockedEdges: ['E1--E2'],
      calm: 4.0,
      warn: 2.0,
      erupt: 3.5,
      cool: 2.5,
      phaseOffset: 6.0,
      linkedPair: 'G1',
      indicator: false,
    },
    {
      id: 'G3',
      x: 640,
      y: 360,
      blockedEdges: [],
      calm: 4.0,
      warn: 2.0,
      erupt: 3.5,
      cool: 2.5,
      phaseOffset: 0.0,
      indicator: true,
    },
  ],
  pressure: {
    start: 10,
    riseRate: 0.9,
    eruptBonusRate: 0.75,
    wrapRelief: 5.5,
    trapHeat: 15,
    headwindHeat: 0,
    purgeRelief: 28,
    purgeCooldown: 9,
    purgeThreadCost: 0,
    graceSec: 2.2,
  },
  wind: { enabled: false },
  zones: [
    { label: 'West Lane', x: 340, y: 108 },
    { label: 'East Lane', x: 940, y: 108 },
  ],
  hints: [
    { id: 'h1', text: 'Press Tab (or click a spool chip) to switch instantly between West (●) and East (◆) spools.' },
    { id: 'h2', text: 'Linked geysers alternate: when West vents erupt, switch to East and keep winding!' },
  ],
});
