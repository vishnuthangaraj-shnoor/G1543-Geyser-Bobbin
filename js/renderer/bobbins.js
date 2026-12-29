/**
 * Geyser Bobbin (G1543) — Nodes & Rotating Spool Bobbins Renderer
 * Draws anchor nodes with visited/focus/lock rings and rotating bobbins with
 * unique spool symbols, dash patterns, and thread arc gauges.
 */

import { RADII } from '../core/constants.js';
import { getActiveSpool } from '../engine/graphState.js';
import { PALETTE } from './renderContext.js';

/**
 * Draw all basin anchor nodes with visited, focus, and stage-lock indicators.
 */
export function drawNodes(ctx, sim, focusedNodeId = null) {
  if (!sim || !sim.graph) return;
  const activeSpool = getActiveSpool(sim.graph);

  for (const node of sim.graph.nodes.values()) {
    const stageLocked =
      node.stage && sim.graph.stages.length > 0 && !sim.graph.unlockedStages.has(node.stage);
    const isVisited = activeSpool && activeSpool.visitedNodes.has(node.id);
    const isFocused = focusedNodeId === node.id;

    ctx.save();
    ctx.translate(node.x, node.y);

    // Subtle node drop shadow
    ctx.beginPath();
    ctx.arc(0, 2, RADII.NODE_VISUAL + 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fill();

    // Focus highlight ring (keyboard/hover)
    if (isFocused) {
      ctx.beginPath();
      ctx.arc(0, 0, RADII.NODE_VISUAL + 8, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.brass;
      ctx.stroke();
    }

    // Body
    ctx.beginPath();
    ctx.arc(0, 0, RADII.NODE_VISUAL, 0, Math.PI * 2);
    ctx.fillStyle = stageLocked ? '#141c24' : PALETTE.nodeFill;
    ctx.fill();

    ctx.lineWidth = isVisited ? 3 : 2;
    ctx.strokeStyle = stageLocked
      ? PALETTE.nodeLocked
      : isVisited
        ? activeSpool.color
        : PALETTE.nodeRing;
    ctx.stroke();

    // Inner brass peg
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = stageLocked ? '#2e3a46' : isVisited ? activeSpool.color : PALETTE.brass;
    ctx.fill();

    // Optional short label beneath node
    if (node.label) {
      ctx.font = '700 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = stageLocked ? 'rgba(127, 151, 170, 0.55)' : PALETTE.textMuted;
      ctx.fillText(node.label, 0, RADII.NODE_VISUAL + 6);
    }

    ctx.restore();
  }
}

/**
 * Draw rotating spool bobbins with unique symbol glyphs, dash-ring patterns,
 * active focus halos, and lock rings.
 */
export function drawBobbins(ctx, sim, timeSec, opts = {}) {
  if (!sim || !sim.graph) return;
  const showGlyphs = opts.symbolGlyphs !== false;
  const reducedMotion = Boolean(opts.reducedMotion);
  const activeSpool = getActiveSpool(sim.graph);

  for (const spool of sim.graph.spools) {
    const node = sim.graph.nodes.get(spool.currentNode);
    if (!node) continue;

    const isActive = activeSpool && activeSpool.id === spool.id;
    const ratio = spool.maxThread > 0 ? Math.max(0, Math.min(1, spool.thread / spool.maxThread)) : 0;
    const spin = reducedMotion ? 0 : timeSec * (isActive ? 1.4 : 0.35);

    ctx.save();
    ctx.translate(node.x, node.y);

    // Active halo ring
    if (isActive && !spool.locked) {
      const pulse = reducedMotion ? 1 : 1 + Math.sin(timeSec * 5) * 0.06;
      ctx.beginPath();
      ctx.arc(0, 0, (RADII.SPOOL_VISUAL + 10) * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = spool.color;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Lock ring for gated Stage B spool
    if (spool.locked) {
      ctx.beginPath();
      ctx.arc(0, 0, RADII.SPOOL_VISUAL + 6, 0, Math.PI * 2);
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = PALETTE.nodeLocked;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Thread reserve arc around bobbin rim
    ctx.beginPath();
    ctx.arc(0, 0, RADII.SPOOL_VISUAL + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.lineWidth = 4;
    ctx.strokeStyle = spool.locked ? PALETTE.nodeLocked : ratio <= 0.15 ? PALETTE.limit : spool.color;
    ctx.stroke();

    // Rotating bobbin flange
    ctx.save();
    ctx.rotate(spin);
    ctx.beginPath();
    ctx.arc(0, 0, RADII.SPOOL_VISUAL - 2, 0, Math.PI * 2);
    ctx.fillStyle = spool.locked ? '#1e2831' : '#101922';
    ctx.fill();
    ctx.setLineDash(spool.dash.length > 0 ? [6, 4] : []);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = spool.locked ? '#586978' : spool.color;
    ctx.stroke();
    ctx.setLineDash([]);

    // Decorative flange spokes
    ctx.strokeStyle = spool.locked ? 'rgba(120,140,155,0.25)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * (RADII.SPOOL_VISUAL - 5), Math.sin(a) * (RADII.SPOOL_VISUAL - 5));
      ctx.stroke();
    }
    ctx.restore();

    // Center symbol glyph
    if (showGlyphs) {
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = spool.locked ? '#7f97aa' : spool.color;
      ctx.fillText(spool.locked ? '🔒' : spool.symbol, 0, 1);
    }

    ctx.restore();
  }
}
