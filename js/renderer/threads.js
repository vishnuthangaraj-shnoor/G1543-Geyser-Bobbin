/**
 * Geyser Bobbin (G1543) — Blueprint Guides, Wound Strands & Drag Preview Renderer
 */

import { computeSagControlPoint, edgeMidpoint, sampleQuadraticBezier } from '../engine/geometry.js';
import { getActiveSpool, isEdgeUnlocked } from '../engine/graphState.js';
import { previewSimMove } from '../engine/simulation.js';
import { getBlockedEdgeSet } from '../engine/ventCycles.js';
import { drawPill, PALETTE } from './renderContext.js';

function drawOneWayArrow(ctx, a, b, color) {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const mx = a.x + (b.x - a.x) * 0.56;
  const my = a.y + (b.y - a.y) * 0.56;

  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-5, -6);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * Pass 1: Blueprint target seams and dashed optional trap guides.
 */
export function drawBlueprintEdges(ctx, sim) {
  if (!sim || !sim.graph) return;
  const blocked = getBlockedEdgeSet(sim.vents);

  ctx.save();
  ctx.lineCap = 'round';

  for (const edge of sim.graph.edges.values()) {
    const a = sim.graph.nodes.get(edge.from);
    const b = sim.graph.nodes.get(edge.to);
    if (!a || !b) continue;

    const unlocked = isEdgeUnlocked(sim.graph, edge);
    const isBlocked = blocked.has(edge.id);

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);

    if (edge.optional) {
      ctx.setLineDash([7, 8]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = isBlocked ? 'rgba(255, 59, 79, 0.72)' : PALETTE.optionalGuide;
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (!unlocked) {
      ctx.setLineDash([5, 7]);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = PALETTE.blueprintLocked;
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.setLineDash([]);
      ctx.lineWidth = edge.targetWraps > 1 ? 8 : 5;
      ctx.strokeStyle = isBlocked
        ? 'rgba(255, 59, 79, 0.55)'
        : edge.targetWraps > 1
          ? PALETTE.blueprintRelay
          : PALETTE.blueprintBase;
      ctx.stroke();
    }

    if (edge.directed) {
      drawOneWayArrow(
        ctx,
        a,
        b,
        unlocked ? (edge.currentWraps >= edge.targetWraps ? PALETTE.nominal : PALETTE.brass) : PALETTE.textMuted
      );
    }
  }

  ctx.restore();
}

/**
 * Pass 2: Wound taut strands (with sag curve on double-wrap second pass),
 * double-wrap count pills, and optional-trap hit styling.
 */
export function drawWoundThreads(ctx, sim) {
  if (!sim || !sim.graph) return;

  for (const edge of sim.graph.edges.values()) {
    if (edge.currentWraps <= 0) continue;
    const a = sim.graph.nodes.get(edge.from);
    const b = sim.graph.nodes.get(edge.to);
    if (!a || !b) continue;

    const sealed = !edge.optional && edge.currentWraps >= edge.targetWraps;
    const spoolId = edge.woundBy[edge.woundBy.length - 1];
    const spool = sim.graph.spools.find((s) => s.id === spoolId);
    const baseColor = edge.optional ? PALETTE.danger : spool ? spool.color : PALETTE.steam;

    ctx.save();
    ctx.lineCap = 'round';

    // Outer subtle seal glow
    if (sealed) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineWidth = 11;
      ctx.strokeStyle = PALETTE.sealedGlow;
      ctx.stroke();
    }

    // Draw each wrap strand distinctly
    for (let w = 0; w < edge.currentWraps; w += 1) {
      const wrapSpool = sim.graph.spools.find((s) => s.id === edge.woundBy[w]) || spool;
      const color = edge.optional ? PALETTE.danger : wrapSpool ? wrapSpool.color : baseColor;
      const dash = wrapSpool && Array.isArray(wrapSpool.dash) ? wrapSpool.dash : [];

      ctx.beginPath();
      if (w === 0) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      } else {
        const ctrl = computeSagControlPoint(a, b, 15 * (w % 2 === 1 ? 1 : -1));
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y);
      }

      ctx.setLineDash(dash);
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (edge.directed) {
      drawOneWayArrow(ctx, a, b, sealed ? PALETTE.nominal : '#fff');
    }
    ctx.restore();
  }

  // Double-wrap count pills on relay seams (always visible so player reads progress)
  for (const edge of sim.graph.edges.values()) {
    if (edge.optional || edge.targetWraps <= 1) continue;
    const a = sim.graph.nodes.get(edge.from);
    const b = sim.graph.nodes.get(edge.to);
    if (!a || !b) continue;
    const mid = edgeMidpoint(a, b);
    const done = edge.currentWraps >= edge.targetWraps;
    drawPill(ctx, mid.x, mid.y, `${Math.min(edge.currentWraps, edge.targetWraps)}/${edge.targetWraps}`, {
      border: done ? PALETTE.nominal : PALETTE.brass,
      color: done ? PALETTE.nominal : PALETTE.brass,
      bg: 'rgba(10, 16, 22, 0.92)',
      height: 20,
      padX: 7,
    });
  }
}

/**
 * Pass 3: Live drag / keyboard-focus preview line with exact thread cost pill.
 */
export function drawDragPreview(ctx, sim, dragState) {
  if (!sim || !sim.graph || !dragState) return;
  const spool = getActiveSpool(sim.graph);
  if (!spool || spool.locked) return;

  const fromNode = sim.graph.nodes.get(spool.currentNode);
  if (!fromNode) return;

  const targetId = dragState.active ? dragState.hoverNodeId : dragState.focusedNodeId;
  const targetNode = targetId && targetId !== spool.currentNode ? sim.graph.nodes.get(targetId) : null;

  if (!dragState.active && !targetNode) return;

  const endX = targetNode ? targetNode.x : dragState.currentX;
  const endY = targetNode ? targetNode.y : dragState.currentY;
  const ctrl = computeSagControlPoint(fromNode, { x: endX, y: endY }, 12);

  let color = spool.color;
  let pillText = null;
  let pillBorder = spool.color;
  let pillColor = PALETTE.text;

  if (targetNode) {
    const prev = previewSimMove(sim, targetNode.id);
    if (!prev.allowed) {
      color = PALETTE.limit;
      pillBorder = PALETTE.limit;
      pillColor = '#ffb4bc';
      pillText =
        prev.reason === 'BLOCKED_GEYSER'
          ? 'BLOCKED'
          : prev.reason === 'WRONG_DIRECTION'
            ? 'ONE-WAY'
            : prev.reason === 'STAGE_LOCKED'
              ? 'LOCKED'
              : prev.reason === 'INSUFFICIENT_THREAD'
                ? `NEED ${prev.cost}`
                : null;
    } else if (prev.type === 'REANCHOR') {
      color = PALETTE.nominal;
      pillBorder = PALETTE.nominal;
      pillColor = PALETTE.nominal;
      pillText = 'FREE';
    } else {
      color = prev.isOptional ? PALETTE.danger : spool.color;
      pillBorder = prev.tailwindSaved > 0 ? PALETTE.nominal : prev.headwind ? PALETTE.warn : spool.color;
      pillColor = prev.isOptional ? '#ffb4a3' : prev.tailwindSaved > 0 ? PALETTE.nominal : PALETTE.text;
      const suffix = prev.tailwindSaved > 0 ? ' -1 WIND' : prev.headwind ? ' +HEAT' : prev.isOptional ? ' TRAP' : '';
      pillText = `-${prev.cost}${suffix}`;
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(fromNode.x, fromNode.y);
  ctx.quadraticCurveTo(ctrl.x, ctrl.y, endX, endY);
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = dragState.active ? 4 : 2.8;
  ctx.strokeStyle = color;
  ctx.globalAlpha = dragState.active ? 0.92 : 0.65;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  if (pillText && targetNode) {
    const p = sampleQuadraticBezier(fromNode, ctrl, targetNode, 0.5);
    drawPill(ctx, p.x, p.y - 16, pillText, {
      border: pillBorder,
      color: pillColor,
      bg: 'rgba(10, 16, 22, 0.94)',
    });
  }
}
