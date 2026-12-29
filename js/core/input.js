/**
 * Geyser Bobbin (G1543) — Unified Pointer, Touch & Keyboard Input Controller
 * Supports mouse drag, click-to-wind, touch drag, and full keyboard play.
 * Guards against stuck drags by canceling on off-canvas release, window resize,
 * pointer cancel, blur, or mid-drag geyser eruption.
 */

import { RADII } from './constants.js';
import { findNearestNode } from '../engine/geometry.js';
import { getActiveSpool } from '../engine/graphState.js';
import { createCursorNav } from './cursorNav.js';
import { createLogger } from './logger.js';
import { createShortcuts } from './shortcuts.js';

/**
 * Create unified input handler bound to the game canvas and viewport.
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {object} options.viewport
 * @param {Function} options.getSim - returns active simulation or null
 * @param {Function} options.isPlayable - returns true when screen === PLAYING
 * @param {Function} options.onMoveAttempt - (targetNodeId) => void
 * @param {Function} options.onSwitchSpool - (targetIdOrIndex?) => void
 * @param {Function} options.onShortcut - (actionName) => void
 * @param {Function} [options.onPreviewChange] - (dragState) => void
 * @param {Function} [options.onDragCancel] - (reason) => void
 */
export function createInputController(options) {
  const log = options.logger ?? createLogger('input');
  const canvas = options.canvas;
  const viewport = options.viewport;
  const getSim = options.getSim;
  const isPlayable = options.isPlayable;
  const onMoveAttempt = options.onMoveAttempt ?? (() => {});
  const onSwitchSpool = options.onSwitchSpool ?? (() => {});
  const onShortcut = options.onShortcut ?? (() => {});
  const onPreviewChange = options.onPreviewChange ?? (() => {});
  const onDragCancel = options.onDragCancel ?? (() => {});

  const cursorNav = createCursorNav();

  const drag = {
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    hoverNodeId: null,
    fromSpoolId: null,
    fromNodeId: null,
    moved: false,
  };

  let attached = false;

  function emitPreview() {
    onPreviewChange({
      ...drag,
      focusedNodeId: cursorNav.getFocusedNodeId(),
    });
  }

  function cancelDrag(reason = 'cancel') {
    if (!drag.active) return;
    drag.active = false;
    drag.pointerId = null;
    drag.hoverNodeId = null;
    drag.fromSpoolId = null;
    drag.fromNodeId = null;
    drag.moved = false;
    log.debug(`Drag canceled (${reason})`);
    emitPreview();
    onDragCancel(reason);
  }

  function getNodesArray(sim) {
    return sim && sim.graph ? Array.from(sim.graph.nodes.values()) : [];
  }

  function findSpoolAtPoint(sim, pt) {
    if (!sim || !sim.graph) return null;
    for (let i = 0; i < sim.graph.spools.length; i += 1) {
      const spool = sim.graph.spools[i];
      if (spool.locked) continue;
      const node = sim.graph.nodes.get(spool.currentNode);
      if (!node) continue;
      const d = Math.hypot(pt.x - node.x, pt.y - node.y);
      if (d <= RADII.SPOOL_HIT) {
        return { spool, index: i };
      }
    }
    return null;
  }

  function handlePointerDown(event) {
    if (!isPlayable()) return;
    const sim = getSim();
    if (!sim) return;
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }

    const pt = viewport.pointerEventToLogical(event);
    if (!pt.inside) return;

    const nodes = getNodesArray(sim);
    const activeSpool = getActiveSpool(sim.graph);
    const hitNode = findNearestNode(pt, nodes, RADII.NODE_HIT);
    const hitSpool = findSpoolAtPoint(sim, pt);

    // If user clicks a different unlocked spool, switch to it immediately.
    if (hitSpool && activeSpool && hitSpool.spool.id !== activeSpool.id) {
      // Allow winding directly to the other spool's node if adjacent? Only if not clicking directly on it? Switching is expected when tapping another bobbin.
      onSwitchSpool(hitSpool.index);
    }

    const currentSpool = getActiveSpool(sim.graph);
    if (!currentSpool || currentSpool.locked) return;

    const spoolPos = sim.graph.nodes.get(currentSpool.currentNode);
    const onActiveSpool =
      spoolPos && Math.hypot(pt.x - spoolPos.x, pt.y - spoolPos.y) <= RADII.SPOOL_HIT;

    if (onActiveSpool) {
      drag.active = true;
      drag.pointerId = event.pointerId ?? 'mouse';
      drag.startX = pt.x;
      drag.startY = pt.y;
      drag.currentX = pt.x;
      drag.currentY = pt.y;
      drag.hoverNodeId = currentSpool.currentNode;
      drag.fromSpoolId = currentSpool.id;
      drag.fromNodeId = currentSpool.currentNode;
      drag.moved = false;
      cursorNav.setFocusedNodeId(currentSpool.currentNode);
      if (canvas && typeof canvas.setPointerCapture === 'function' && event.pointerId !== undefined) {
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore capture errors on synthetic events.
        }
      }
      emitPreview();
      return;
    }

    // Click-to-wind / click-to-re-anchor directly onto a target node.
    if (hitNode) {
      cursorNav.setFocusedNodeId(hitNode.node.id);
      onMoveAttempt(hitNode.node.id);
      emitPreview();
    }
  }

  function handlePointerMove(event) {
    if (!isPlayable()) {
      if (drag.active) cancelDrag('not-playable');
      return;
    }
    const sim = getSim();
    if (!sim) return;

    const pt = viewport.pointerEventToLogical(event);
    const nodes = getNodesArray(sim);
    const hitNode = pt.inside ? findNearestNode(pt, nodes, RADII.NODE_HIT) : null;

    if (drag.active) {
      if (drag.pointerId !== null && event.pointerId !== undefined && event.pointerId !== drag.pointerId) {
        return;
      }
      drag.currentX = pt.x;
      drag.currentY = pt.y;
      if (Math.hypot(pt.x - drag.startX, pt.y - drag.startY) > 10) {
        drag.moved = true;
      }
      drag.hoverNodeId = hitNode ? hitNode.node.id : null;
      if (drag.hoverNodeId) cursorNav.setFocusedNodeId(drag.hoverNodeId);
      emitPreview();
      return;
    }

    const nextHover = hitNode ? hitNode.node.id : null;
    if (nextHover !== drag.hoverNodeId) {
      drag.hoverNodeId = nextHover;
      emitPreview();
    }
  }

  function handlePointerUp(event) {
    if (!drag.active) return;
    if (drag.pointerId !== null && event.pointerId !== undefined && event.pointerId !== drag.pointerId) {
      return;
    }

    const pt = viewport.pointerEventToLogical(event);
    const sim = getSim();

    if (!pt.inside || !sim || !isPlayable()) {
      cancelDrag('off-canvas-release');
      return;
    }

    const nodes = getNodesArray(sim);
    const hitNode = findNearestNode(pt, nodes, RADII.NODE_HIT);
    const fromNodeId = drag.fromNodeId;
    const moved = drag.moved;

    drag.active = false;
    drag.pointerId = null;
    drag.moved = false;

    if (hitNode && hitNode.node.id !== fromNodeId && moved) {
      cursorNav.setFocusedNodeId(hitNode.node.id);
      onMoveAttempt(hitNode.node.id);
    }

    drag.hoverNodeId = hitNode ? hitNode.node.id : null;
    emitPreview();
  }

  function handlePointerCancel() {
    cancelDrag('pointercancel');
  }

  function handleWindowResize() {
    cancelDrag('resize');
  }

  function handleWindowBlur() {
    cancelDrag('blur');
  }

  function handleKeyboardAction(action) {
    // Allow pause/mute/debug globally; gameplay actions only when playing.
    if (action === 'MUTE' || action === 'DEBUG' || action === 'PAUSE') {
      onShortcut(action);
      return;
    }
    if (!isPlayable()) return;
    const sim = getSim();
    if (!sim) return;

    if (action === 'UP' || action === 'DOWN' || action === 'LEFT' || action === 'RIGHT') {
      cursorNav.moveDirection(sim.graph, action);
      drag.hoverNodeId = cursorNav.getFocusedNodeId();
      emitPreview();
      return;
    }

    if (action === 'CONFIRM') {
      const target = cursorNav.getFocusedNodeId();
      const spool = getActiveSpool(sim.graph);
      if (target && spool && target !== spool.currentNode) {
        onMoveAttempt(target);
      } else {
        cursorNav.moveDirection(sim.graph, 'RIGHT');
      }
      emitPreview();
      return;
    }

    if (action === 'SWITCH_SPOOL') {
      cancelDrag('spool-switch');
      onSwitchSpool();
      cursorNav.resetToSpool(sim.graph);
      emitPreview();
      return;
    }

    onShortcut(action);
  }

  const shortcuts = createShortcuts({ onAction: handleKeyboardAction });

  /**
   * Call whenever geysers transition into ERUPTING so an active drag over a newly
   * blocked edge is safely canceled.
   */
  function notifyBlockedEdgesChanged(blockedEdges) {
    if (!drag.active || !drag.hoverNodeId || !drag.fromNodeId) return;
    const sim = getSim();
    if (!sim) return;
    const adj = sim.graph.adjacency.get(drag.fromNodeId) ?? [];
    for (const item of adj) {
      if (item.neighborId === drag.hoverNodeId && blockedEdges.has(item.edgeId)) {
        cancelDrag('mid-drag-eruption');
        return;
      }
    }
  }

  function attach() {
    if (attached || !canvas) return;
    canvas.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('resize', handleWindowResize);
    window.addEventListener('blur', handleWindowBlur);
    shortcuts.attach();
    attached = true;
  }

  function detach() {
    if (!attached || !canvas) return;
    canvas.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
    window.removeEventListener('resize', handleWindowResize);
    window.removeEventListener('blur', handleWindowBlur);
    shortcuts.detach();
    attached = false;
  }

  return Object.freeze({
    attach,
    detach,
    cancelDrag,
    notifyBlockedEdgesChanged,
    getDragState: () => ({ ...drag, focusedNodeId: cursorNav.getFocusedNodeId() }),
    resetCursor: (graph) => {
      cursorNav.resetToSpool(graph);
      drag.hoverNodeId = cursorNav.getFocusedNodeId();
      emitPreview();
    },
    destroy: () => {
      cancelDrag('destroy');
      detach();
    },
  });
}
