/**
 * Geyser Bobbin (G1543) — Fixed 260-Slot Particle Pool
 * Zero per-frame allocations for steam wisps, wind streaks, sparks, seam rings,
 * and purge clouds (automatically scaled down for reduced motion).
 */

import { GEYSER_PHASES, LIMITS, STAGE, WIND_STATES } from '../core/constants.js';

const KINDS = Object.freeze({
  STEAM: 'steam',
  SPARK: 'spark',
  RING: 'ring',
  WIND: 'wind',
  PURGE: 'purge',
});

/**
 * Create a fixed-capacity particle pool.
 * @param {number} [capacity=LIMITS.PARTICLE_POOL_SIZE]
 */
export function createParticlePool(capacity = LIMITS.PARTICLE_POOL_SIZE) {
  const size = Math.max(1, Math.floor(capacity));
  const pool = new Array(size);
  for (let i = 0; i < size; i += 1) {
    pool[i] = {
      active: false,
      kind: KINDS.STEAM,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 4,
      color: '#eef4f8',
      alpha: 1,
    };
  }

  let cursor = 0;
  let activeCount = 0;
  let steamAccum = 0;
  let windAccum = 0;

  function acquire() {
    for (let i = 0; i < size; i += 1) {
      const idx = (cursor + i) % size;
      if (!pool[idx].active) {
        cursor = (idx + 1) % size;
        return pool[idx];
      }
    }
    // Overwrite oldest slot deterministically when full.
    const slot = pool[cursor];
    cursor = (cursor + 1) % size;
    return slot;
  }

  function spawn(opts) {
    const p = acquire();
    const wasActive = p.active;
    p.active = true;
    p.kind = opts.kind || KINDS.STEAM;
    p.x = opts.x ?? 0;
    p.y = opts.y ?? 0;
    p.vx = opts.vx ?? 0;
    p.vy = opts.vy ?? 0;
    p.maxLife = Math.max(0.08, opts.life ?? 0.6);
    p.life = p.maxLife;
    p.size = opts.size ?? 4;
    p.color = opts.color || '#eef4f8';
    p.alpha = opts.alpha ?? 1;
    if (!wasActive) activeCount += 1;
  }

  function emitSeamBurst(x, y, color = '#6fd3e8', reducedMotion = false) {
    spawn({
      kind: KINDS.RING,
      x,
      y,
      size: 14,
      life: reducedMotion ? 0.25 : 0.45,
      color,
      alpha: 0.9,
    });
    const sparkCount = reducedMotion ? 3 : 10;
    for (let i = 0; i < sparkCount; i += 1) {
      const a = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.3;
      const spd = (reducedMotion ? 45 : 85) + Math.random() * 55;
      spawn({
        kind: KINDS.SPARK,
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 2,
        life: 0.3 + Math.random() * 0.2,
        color,
        alpha: 0.95,
      });
    }
  }

  function emitPurgeCloud(x = STAGE.WIDTH / 2, y = STAGE.HEIGHT / 2, reducedMotion = false) {
    const count = reducedMotion ? 6 : 22;
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (reducedMotion ? 40 : 120) + Math.random() * 90;
      spawn({
        kind: KINDS.PURGE,
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: 14 + Math.random() * 14,
        life: 0.55 + Math.random() * 0.35,
        color: '#d8f3fa',
        alpha: 0.55,
      });
    }
  }

  function emitSteamWisp(x, y, erupting = false) {
    spawn({
      kind: KINDS.STEAM,
      x: x + (Math.random() - 0.5) * (erupting ? 26 : 16),
      y: y - (erupting ? 12 : 4),
      vx: (Math.random() - 0.5) * 24,
      vy: -(erupting ? 95 + Math.random() * 55 : 28 + Math.random() * 22),
      size: erupting ? 10 + Math.random() * 9 : 6 + Math.random() * 5,
      life: erupting ? 0.55 + Math.random() * 0.3 : 0.75 + Math.random() * 0.3,
      color: erupting ? '#f4f8fb' : '#a8d5e5',
      alpha: erupting ? 0.52 : 0.24,
    });
  }

  function emitWindStreak(dir) {
    const vx = dir.x * 460;
    const vy = dir.y * 460;
    let x = Math.random() * STAGE.WIDTH;
    let y = Math.random() * STAGE.HEIGHT;
    if (Math.abs(dir.x) > Math.abs(dir.y)) {
      x = dir.x > 0 ? 40 : STAGE.WIDTH - 40;
    } else {
      y = dir.y > 0 ? 40 : STAGE.HEIGHT - 40;
    }
    spawn({
      kind: KINDS.WIND,
      x,
      y,
      vx,
      vy,
      size: 26 + Math.random() * 24,
      life: 0.55 + Math.random() * 0.25,
      color: '#9ee8f5',
      alpha: 0.35,
    });
  }

  function update(dt, sim, reducedMotion = false) {
    const safeDt = Math.max(0, Number(dt) || 0);
    const scale = reducedMotion ? 0.3 : 1;

    // Continuous geyser steam wisps
    if (sim && sim.vents) {
      steamAccum += safeDt * scale;
      if (steamAccum >= 0.06) {
        steamAccum = 0;
        for (const vent of sim.vents.vents) {
          if (vent.phase === GEYSER_PHASES.ERUPTING) {
            emitSteamWisp(vent.x, vent.y, true);
          } else if (vent.phase === GEYSER_PHASES.COOLING || vent.phase === GEYSER_PHASES.WARNING) {
            if (Math.random() < 0.45) emitSteamWisp(vent.x, vent.y, false);
          }
        }
      }
    }

    // Wind streaks during active GUST
    if (sim && sim.wind && sim.wind.enabled && sim.wind.state === WIND_STATES.GUST) {
      windAccum += safeDt * scale;
      if (windAccum >= 0.05) {
        windAccum = 0;
        emitWindStreak(sim.wind.activeDirection);
      }
    }

    let count = 0;
    for (let i = 0; i < size; i += 1) {
      const p = pool[i];
      if (!p.active) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      if (p.kind === KINDS.STEAM || p.kind === KINDS.PURGE) {
        p.vx *= 0.96;
        p.size += safeDt * (p.kind === KINDS.PURGE ? 18 : 10);
      } else if (p.kind === KINDS.SPARK) {
        p.vx *= 0.92;
        p.vy *= 0.92;
      } else if (p.kind === KINDS.RING) {
        p.size += safeDt * 76;
      }
      count += 1;
    }
    activeCount = count;
  }

  function draw(ctx) {
    ctx.save();
    for (let i = 0; i < size; i += 1) {
      const p = pool[i];
      if (!p.active) continue;
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.alpha * ratio;

      if (p.kind === KINDS.RING) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.lineWidth = 3 * ratio;
        ctx.strokeStyle = p.color;
        ctx.stroke();
      } else if (p.kind === KINDS.WIND) {
        const len = Math.hypot(p.vx, p.vy) || 1;
        const dx = (p.vx / len) * p.size;
        const dy = (p.vy / len) * p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - dx, p.y - dy);
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.strokeStyle = p.color;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function clear() {
    for (let i = 0; i < size; i += 1) {
      pool[i].active = false;
    }
    activeCount = 0;
    steamAccum = 0;
    windAccum = 0;
  }

  return Object.freeze({
    capacity: size,
    getActiveCount: () => activeCount,
    spawn,
    emitSeamBurst,
    emitPurgeCloud,
    update,
    draw,
    clear,
  });
}
