/**
 * Geyser Bobbin (G1543) — Safe Web Audio Context Manager
 * Unlocked on first user gesture, handles master volume, mute, suspend/resume,
 * and shared filtered noise buffer for steam/hiss synthesis.
 */

import { createLogger } from '../core/logger.js';

export function createAudioEngine(options = {}) {
  const log = options.logger ?? createLogger('audio');
  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let volume = 0.7;
  let muted = false;
  let suspendedByApp = false;
  let unlockBound = false;

  function getAudioCtor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function applyGain() {
    if (!masterGain || !ctx) return;
    const target = muted ? 0 : Math.max(0, Math.min(1, volume));
    try {
      masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
    } catch {
      masterGain.gain.value = target;
    }
  }

  function buildNoiseBuffer(audioCtx) {
    const length = audioCtx.sampleRate * 1.5;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function ensureContext() {
    if (ctx) return ctx;
    const Ctor = getAudioCtor();
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : volume;
      masterGain.connect(ctx.destination);
      noiseBuffer = buildNoiseBuffer(ctx);
      log.debug('Web Audio context initialized');
    } catch (err) {
      log.warn('Web Audio unavailable', {
        error: err instanceof Error ? err.message : String(err),
      });
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    if (audioCtx.state === 'suspended' && !suspendedByApp && !muted) {
      audioCtx.resume().catch(() => {});
    }
    return true;
  }

  function bindUnlockListeners() {
    if (unlockBound || typeof window === 'undefined') return;
    const handler = () => {
      unlock();
    };
    window.addEventListener('pointerdown', handler, { once: true, passive: true });
    window.addEventListener('keydown', handler, { once: true, passive: true });
    unlockBound = true;
  }

  function setVolume(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return;
    volume = Math.max(0, Math.min(1, num));
    applyGain();
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    applyGain();
    if (ctx) {
      if (muted && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      } else if (!muted && !suspendedByApp && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    }
  }

  function setSuspended(flag) {
    suspendedByApp = Boolean(flag);
    if (!ctx) return;
    if (suspendedByApp || muted) {
      if (ctx.state === 'running') ctx.suspend().catch(() => {});
    } else if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function canPlay() {
    return Boolean(ctx && masterGain && !muted && !suspendedByApp && ctx.state === 'running');
  }

  return Object.freeze({
    init: bindUnlockListeners,
    unlock,
    setVolume,
    setMuted,
    setSuspended,
    canPlay,
    isMuted: () => muted,
    getVolume: () => volume,
    getContext: () => ctx,
    getMasterGain: () => masterGain,
    getNoiseBuffer: () => noiseBuffer,
  });
}
