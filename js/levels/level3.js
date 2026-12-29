/**
 * Geyser Bobbin (G1543) — Level 3: Tri-Vent Crossfire
 * 9 nodes, 2 spools, 12 target edges / 14 wraps (double-wrap relay seams),
 * steam-wind gusts, 4 staggered geysers, Purge costs thread.
 */

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

export const level3 = deepFreeze({
  id: 3,
  name: 'Tri-Vent Crossfire',
  subtitle: 'Relay & Wind',
  description:
    'Double-wrap the glowing relay column seams while steam-wind gusts sweep the basin. Ride tailwinds to save thread — Purge now costs thread.',
  parTime: 75,
  targetScore: 3800,
  nodes: [
    { id: 'A1', x: 260, y: 200, label: 'A1' },
    { id: 'A2', x: 640, y: 175, label: 'A2' },
    { id: 'A3', x: 1020, y: 200, label: 'A3' },
    { id: 'B1', x: 260, y: 390, label: 'B1' },
    { id: 'B2', x: 640, y: 365, label: 'HUB' },
    { id: 'B3', x: 1020, y: 390, label: 'B3' },
    { id: 'C1', x: 340, y: 565, label: 'C1' },
    { id: 'C2', x: 640, y: 555, label: 'C2' },
    { id: 'C3', x: 940, y: 565, label: 'C3' },
  ],
  edges: [
    { from: 'A1', to: 'A2', targetWraps: 1 },
    { from: 'A2', to: 'A3', targetWraps: 1 },
    { from: 'A1', to: 'B1', targetWraps: 1 },
    { from: 'A2', to: 'B2', targetWraps: 2 },
    { from: 'A3', to: 'B3', targetWraps: 1 },
    { from: 'B1', to: 'B2', targetWraps: 1 },
    { from: 'B2', to: 'B3', targetWraps: 1 },
    { from: 'B1', to: 'C1', targetWraps: 1 },
    { from: 'B2', to: 'C2', targetWraps: 2 },
    { from: 'B3', to: 'C3', targetWraps: 1 },
    { from: 'C1', to: 'C2', targetWraps: 1 },
    { from: 'C2', to: 'C3', targetWraps: 1 },
  ],
  spools: [
    {
      id: 'A',
      name: 'West Relay',
      symbol: '●',
      color: '#68d2e8',
      dash: [],
      startNode: 'A1',
      maxThread: 220,
      lane: 'West',
    },
    {
      id: 'B',
      name: 'East Relay',
      symbol: '◆',
      color: '#f0b354',
      dash: [10, 6],
      startNode: 'B3',
      maxThread: 220,
      lane: 'East',
    },
  ],
  geysers: [
    {
      id: 'G1',
      x: 450,
      y: 188,
      blockedEdges: ['A1--A2'],
      calm: 4.5,
      warn: 2.0,
      erupt: 3.0,
      cool: 2.5,
      phaseOffset: 0.0,
      indicator: false,
    },
    {
      id: 'G2',
      x: 830,
      y: 188,
      blockedEdges: ['A2--A3'],
      calm: 4.5,
      warn: 2.0,
      erupt: 3.0,
      cool: 2.5,
      phaseOffset: 3.0,
      indicator: false,
    },
    {
      id: 'G3',
      x: 450,
      y: 378,
      blockedEdges: ['B1--B2'],
      calm: 4.5,
      warn: 2.0,
      erupt: 3.0,
      cool: 2.5,
      phaseOffset: 6.0,
      indicator: false,
    },
    {
      id: 'G4',
      x: 830,
      y: 378,
      blockedEdges: ['B2--B3'],
      calm: 4.5,
      warn: 2.0,
      erupt: 3.0,
      cool: 2.5,
      phaseOffset: 9.0,
      indicator: false,
    },
  ],
  pressure: {
    start: 12,
    riseRate: 1.05,
    eruptBonusRate: 0.55,
    wrapRelief: 5.0,
    trapHeat: 15,
    headwindHeat: 6,
    purgeRelief: 32,
    purgeCooldown: 9,
    purgeThreadCost: 12,
    graceSec: 2.0,
  },
  wind: {
    enabled: true,
    calm: 5.0,
    warn: 2.5,
    gust: 4.5,
    directions: [
      { x: 1, y: 0, label: 'East' },
      { x: 0, y: 1, label: 'South' },
      { x: -1, y: 0, label: 'West' },
      { x: 0, y: -1, label: 'North' },
    ],
  },
  zones: [{ label: 'Relay Crossfire', x: 640, y: 108 }],
  hints: [
    { id: 'h1', text: 'Center column seams (A2–B2, B2–C2) need 2 wraps to seal.' },
    { id: 'h2', text: 'Wind gusts save 1 thread on tailwinds; headwinds add boiler heat!' },
    { id: 'h3', text: 'Purge now costs 12 thread from your active spool — use it carefully.' },
  ],
});
