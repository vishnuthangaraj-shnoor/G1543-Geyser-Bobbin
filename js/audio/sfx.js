/**
 * Geyser Bobbin (G1543) — Procedural Web Audio Sound Effects
 * 100% synthesized tones & filtered noise (zero external audio files).
 */

export function createSfx(audio) {
  function playTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', gain = 0.18, delay = 0 } = {}) {
    if (!audio || !audio.canPlay()) return;
    const ctx = audio.getContext();
    const master = audio.getMasterGain();
    if (!ctx || !master) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise({ duration = 0.16, filterFreq = 1200, filterEndFreq = null, gain = 0.16, delay = 0, q = 1.2 } = {}) {
    if (!audio || !audio.canPlay()) return;
    const ctx = audio.getContext();
    const master = audio.getMasterGain();
    const buffer = audio.getNoiseBuffer();
    if (!ctx || !master || !buffer) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(filterFreq, now);
    if (filterEndFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, filterEndFreq), now + duration);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  return Object.freeze({
    windClick: () => playTone({ freq: 520, endFreq: 380, duration: 0.055, type: 'triangle', gain: 0.12 }),
    seamSnap: (combo = 1) => {
      const pitchMult = 1 + (Math.max(1, Math.min(4, combo)) - 1) * 0.12;
      playTone({ freq: 392 * pitchMult, endFreq: 587 * pitchMult, duration: 0.13, type: 'triangle', gain: 0.16 });
    },
    relayChime: (combo = 1) => {
      const pitchMult = 1 + (Math.max(1, Math.min(4, combo)) - 1) * 0.1;
      playTone({ freq: 523.25 * pitchMult, duration: 0.18, type: 'sine', gain: 0.15, delay: 0 });
      playTone({ freq: 659.25 * pitchMult, duration: 0.24, type: 'sine', gain: 0.14, delay: 0.06 });
    },
    blockedHiss: () => playNoise({ duration: 0.22, filterFreq: 2100, filterEndFreq: 680, gain: 0.18, q: 1.5 }),
    wrongDirectionClank: () => {
      playTone({ freq: 210, endFreq: 130, duration: 0.12, type: 'sawtooth', gain: 0.12 });
      playTone({ freq: 315, endFreq: 190, duration: 0.09, type: 'square', gain: 0.06, delay: 0.03 });
    },
    trapBuzz: () => {
      playTone({ freq: 185, endFreq: 110, duration: 0.24, type: 'sawtooth', gain: 0.14 });
      playNoise({ duration: 0.2, filterFreq: 900, filterEndFreq: 400, gain: 0.12 });
    },
    undoTick: () => playTone({ freq: 440, endFreq: 310, duration: 0.07, type: 'sine', gain: 0.11 }),
    spoolSwitch: () => playTone({ freq: 620, endFreq: 740, duration: 0.06, type: 'sine', gain: 0.09 }),
    geyserWarn: () => playTone({ freq: 340, endFreq: 410, duration: 0.18, type: 'triangle', gain: 0.09 }),
    geyserErupt: () => playNoise({ duration: 0.42, filterFreq: 1100, filterEndFreq: 380, gain: 0.18, q: 0.8 }),
    purgeRoar: () => {
      playNoise({ duration: 0.55, filterFreq: 1600, filterEndFreq: 240, gain: 0.28, q: 0.7 });
      playTone({ freq: 140, endFreq: 65, duration: 0.4, type: 'sine', gain: 0.14 });
    },
    stageUnlock: () => {
      playTone({ freq: 392, duration: 0.24, type: 'triangle', gain: 0.16, delay: 0 });
      playTone({ freq: 493.88, duration: 0.26, type: 'triangle', gain: 0.16, delay: 0.09 });
      playTone({ freq: 587.33, duration: 0.36, type: 'sine', gain: 0.18, delay: 0.18 });
      playTone({ freq: 783.99, duration: 0.48, type: 'sine', gain: 0.16, delay: 0.27 });
    },
    victory: () => {
      playTone({ freq: 523.25, duration: 0.22, type: 'triangle', gain: 0.16, delay: 0 });
      playTone({ freq: 659.25, duration: 0.22, type: 'triangle', gain: 0.16, delay: 0.1 });
      playTone({ freq: 783.99, duration: 0.28, type: 'triangle', gain: 0.17, delay: 0.2 });
      playTone({ freq: 1046.5, duration: 0.55, type: 'sine', gain: 0.18, delay: 0.32 });
    },
    failShutdown: () => {
      playNoise({ duration: 0.65, filterFreq: 1400, filterEndFreq: 180, gain: 0.24, q: 0.9 });
      playTone({ freq: 220, endFreq: 75, duration: 0.55, type: 'sawtooth', gain: 0.12 });
    },
  });
}
