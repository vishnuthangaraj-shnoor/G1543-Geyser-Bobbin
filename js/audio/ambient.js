/**
 * Geyser Bobbin (G1543) — Ambient Boiler Rumble & Pressure Pulse Bed
 * Scales intensity dynamically with central pressure (0–100) and suspends cleanly
 * on pause, tab blur, or mute.
 */

export function createAmbientBed(audio) {
  let osc = null;
  let lfo = null;
  let lfoGain = null;
  let bedGain = null;
  let started = false;
  let active = false;

  function ensureNodes() {
    if (started) return true;
    const ctx = audio.getContext();
    const master = audio.getMasterGain();
    if (!ctx || !master) return false;

    try {
      osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 54;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 130;

      bedGain = ctx.createGain();
      bedGain.gain.value = 0;

      lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 1.1;

      lfoGain = ctx.createGain();
      lfoGain.gain.value = 0;

      lfo.connect(lfoGain);
      lfoGain.connect(bedGain.gain);
      osc.connect(filter);
      filter.connect(bedGain);
      bedGain.connect(master);

      osc.start();
      lfo.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function update(pressureValue = 0, shouldPlay = false) {
    active = Boolean(shouldPlay);
    if (!audio || !audio.canPlay()) {
      if (bedGain && audio?.getContext()) {
        bedGain.gain.setTargetAtTime(0, audio.getContext().currentTime, 0.08);
      }
      return;
    }
    if (!ensureNodes()) return;

    const ctx = audio.getContext();
    const norm = Math.max(0, Math.min(1, Number(pressureValue) / 100));
    const targetGain = active ? 0.02 + norm * 0.07 : 0;
    const targetFreq = 48 + norm * 32;
    const pulseRate = 0.9 + norm * 3.8;
    const pulseDepth = active ? norm * 0.022 : 0;

    osc.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.12);
    lfo.frequency.setTargetAtTime(pulseRate, ctx.currentTime, 0.12);
    lfoGain.gain.setTargetAtTime(pulseDepth, ctx.currentTime, 0.12);
    bedGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.12);
  }

  function silence() {
    active = false;
    if (bedGain && audio?.getContext()) {
      bedGain.gain.setTargetAtTime(0, audio.getContext().currentTime, 0.05);
    }
  }

  return Object.freeze({ update, silence });
}
