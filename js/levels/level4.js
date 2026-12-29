/**
 * Geyser Bobbin (G1543) — Level 4: Twin Caldera
 * 12 nodes, 2 spools, 16 target edges / 18 wraps with one-way directed seams
 * and 2 linked inverse geyser pairs.
 */

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

export const level4 = deepFreeze({
  id: 4,
  name: 'Twin Caldera',
  subtitle: 'One-Way & Pairs',
  description:
    'Follow the arrowed one-way steam seams around twin calderas. Two inverse geyser pairs keep opposite caldera struts sealed in lockstep.',
  parTime: 90,
  targetScore: 4800,
  nodes: [
    // West Caldera
    { id: 'L1', x: 175, y: 360, label: 'L1', zone: 'west' },
    { id: 'L2', x: 300, y: 185, label: 'L2', zone: 'west' },
    { id: 'L3', x: 500, y: 185, label: 'L3', zone: 'west' },
    { id: 'L4', x: 575, y: 360, label: 'L4', zone: 'west' },
    { id: 'L5', x: 500, y: 540, label: 'L5', zone: 'west' },
    { id: 'L6', x: 300, y: 540, label: 'L6', zone: 'west' },
    // East Caldera
    { id: 'R1', x: 705, y: 360, label: 'R1', zone: 'east' },
    { id: 'R2', x: 780, y: 185, label: 'R2', zone: 'east' },
    { id: 'R3', x: 980, y: 185, label: 'R3', zone: 'east' },
    { id: 'R4', x: 1105, y: 360, label: 'R4', zone: 'east' },
    { id: 'R5', x: 980, y: 540, label: 'R5', zone: 'east' },
    { id: 'R6', x: 780, y: 540, label: 'R6', zone: 'east' },
  ],
  edges: [
    // West Caldera (8 target edges, 9 wraps)
    { from: 'L1', to: 'L2', directed: true, targetWraps: 1 },
    { from: 'L2', to: 'L3', targetWraps: 1 },
    { from: 'L3', to: 'L4', directed: true, targetWraps: 1 },
    { from: 'L4', to: 'L5', targetWraps: 1 },
    { from: 'L5', to: 'L6', directed: true, targetWraps: 1 },
    { from: 'L6', to: 'L1', targetWraps: 1 },
    { from: 'L2', to: 'L5', targetWraps: 1 },
    { from: 'L4', to: 'L1', targetWraps: 2 },
    // East Caldera (8 target edges, 9 wraps)
    { from: 'R4', to: 'R3', directed: true, targetWraps: 1 },
    { from: 'R3', to: 'R2', targetWraps: 1 },
    { from: 'R2', to: 'R1', directed: true, targetWraps: 1 },
    { from: 'R1', to: 'R6', targetWraps: 1 },
    { from: 'R6', to: 'R5', directed: true, targetWraps: 1 },
    { from: 'R5', to: 'R4', targetWraps: 1 },
    { from: 'R3', to: 'R6', targetWraps: 1 },
    { from: 'R1', to: 'R4', targetWraps: 2 },
  ],
  spools: [
    {
      id: 'A',
      name: 'West Caldera',
      symbol: '●',
      color: '#68d2e8',
      dash: [],
      startNode: 'L1',
      maxThread: 280,
      lane: 'West',
    },
    {
      id: 'B',
      name: 'East Caldera',
      symbol: '◆',
      color: '#f0b354',
      dash: [10, 6],
      startNode: 'R4',
      maxThread: 280,
      lane: 'East',
    },
  ],
  geysers: [
    {
      id: 'G1',
      x: 400,
      y: 185,
      blockedEdges: ['L2--L3'],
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
      x: 880,
      y: 185,
      blockedEdges: ['R2--R3'],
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
      x: 375,
      y: 360,
      blockedEdges: ['L1--L4'],
      calm: 4.0,
      warn: 2.0,
      erupt: 3.5,
      cool: 2.5,
      phaseOffset: 3.0,
      linkedPair: 'G4',
      indicator: false,
    },
    {
      id: 'G4',
      x: 905,
      y: 360,
      blockedEdges: ['R1--R4'],
      calm: 4.0,
      warn: 2.0,
      erupt: 3.5,
      cool: 2.5,
      phaseOffset: 9.0,
      linkedPair: 'G3',
      indicator: false,
    },
  ],
  pressure: {
    start: 14,
    riseRate: 1.15,
    eruptBonusRate: 0.65,
    wrapRelief: 5.0,
    trapHeat: 16,
    headwindHeat: 6,
    purgeRelief: 30,
    purgeCooldown: 9.5,
    purgeThreadCost: 14,
    graceSec: 2.0,
  },
  wind: {
    enabled: true,
    calm: 4.5,
    warn: 2.0,
    gust: 4.0,
    directions: [
      { x: 1, y: 0, label: 'East' },
      { x: -1, y: 0, label: 'West' },
    ],
  },
  zones: [
    { label: 'West Caldera', x: 375, y: 108 },
    { label: 'East Caldera', x: 905, y: 108 },
  ],
  hints: [
    { id: 'h1', text: 'One-way seams show arrows — you can only wind them in the arrow direction (zero thread lost on bounce).' },
    { id: 'h2', text: 'Each caldera has a double-wrap central bridge linked to an inverse geyser pair.' },
  ],
});
