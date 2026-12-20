// audio-engine.js — procedural WebAudio for THE LONG FURROW.
// Engine drone, prop wash, spray hiss, gate chimes and touchdown thuds are
// all synthesised; there are no audio assets. Safe with no AudioContext:
// every method becomes a quiet no-op (node smoke tests, old browsers).

const CHIME_RECIPES = {
  gate:     { notes: [880, 1318.5], step: 0.07, type: 'sine',     gain: 0.16, decay: 0.35 },
  pass:     { notes: [659.3, 880, 1174.7], step: 0.08, type: 'triangle', gain: 0.15, decay: 0.5 },
  contract: { notes: [523.3, 659.3, 784, 1046.5], step: 0.11, type: 'triangle', gain: 0.17, decay: 0.8 },
  feat:     { notes: [784, 1046.5, 1318.5, 1568], step: 0.09, type: 'sine', gain: 0.14, decay: 0.7 },
  buy:      { notes: [1046.5, 1568], step: 0.06, type: 'square',   gain: 0.05, decay: 0.25 },
  click:    { notes: [1200], step: 0, type: 'sine', gain: 0.06, decay: 0.08 },
  warn:     { notes: [392, 392], step: 0.16, type: 'square',   gain: 0.07, decay: 0.18 },
  stall:    { notes: [587.3, 466.2, 587.3], step: 0.13, type: 'sawtooth', gain: 0.05, decay: 0.16 },
  land:     { notes: [329.6, 493.9], step: 0.1, type: 'triangle', gain: 0.13, decay: 0.55 },
  error:    { notes: [233.1, 196], step: 0.14, type: 'square',   gain: 0.07, decay: 0.3 },
};

function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }

function resolveAudioContextClass() {
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  return g.AudioContext || g.webkitAudioContext || null;
}

export function createAudioEngine(options = {}) {
  const state = {
    ctx: null, master: null, engineGain: null, engineFilter: null,
    engineOscA: null, engineOscB: null, propOsc: null, propGain: null,
    hissGain: null, hissSource: null, noiseBuffer: null,
    started: false, muted: Boolean(options.muted),
    masterVolume: clamp01(options.masterVolume ?? 0.8),
    engineVolume: clamp01(options.engineVolume ?? 0.55),
    effectsVolume: clamp01(options.effectsVolume ?? 0.9),
    throttle: 0, rpm: 0, spraying: false,
  };

  function ensureContext() {
    if (state.ctx) return state.ctx;
    const Ctor = resolveAudioContextClass();
    if (!Ctor) return null;
    try {
      state.ctx = new Ctor();
    } catch {
      state.ctx = null;
      return null;
    }
    const ctx = state.ctx;
    state.master = ctx.createGain();
    state.master.gain.value = state.muted ? 0 : state.masterVolume;
    state.master.connect(ctx.destination);
    // Two seconds of white noise, reused by hiss, thuds and wind.
    const len = Math.floor(ctx.sampleRate * 2);
    state.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = state.noiseBuffer.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x40000000) - 1;
    }
    return ctx;
  }

  function buildEngineVoice(ctx) {
    state.engineFilter = ctx.createBiquadFilter();
    state.engineFilter.type = 'lowpass';
    state.engineFilter.frequency.value = 420;
    state.engineFilter.Q.value = 2.2;
    state.engineGain = ctx.createGain();
    state.engineGain.gain.value = 0;
    state.engineOscA = ctx.createOscillator();
    state.engineOscA.type = 'sawtooth';
    state.engineOscA.frequency.value = 55;
    state.engineOscB = ctx.createOscillator();
    state.engineOscB.type = 'square';
    state.engineOscB.frequency.value = 27.5;
    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.55;
    state.engineOscA.connect(state.engineFilter);
    state.engineOscB.connect(oscBGain);
    oscBGain.connect(state.engineFilter);
    state.engineFilter.connect(state.engineGain);
    state.engineGain.connect(state.master);
    state.engineOscA.start();
    state.engineOscB.start();
    // Prop wash: amplitude-chopped noise riding on top of the drone.
    state.propOsc = ctx.createOscillator();
    state.propOsc.type = 'sine';
    state.propOsc.frequency.value = 22;
    state.propGain = ctx.createGain();
    state.propGain.gain.value = 0;
    const wash = ctx.createBufferSource();
    wash.buffer = state.noiseBuffer;
    wash.loop = true;
    const washFilter = ctx.createBiquadFilter();
    washFilter.type = 'bandpass';
    washFilter.frequency.value = 900;
    washFilter.Q.value = 0.6;
    const chop = ctx.createGain();
    chop.gain.value = 0.5;
    state.propOsc.connect(state.propGain);
    state.propGain.connect(chop.gain);
    wash.connect(washFilter);
    washFilter.connect(chop);
    chop.connect(state.engineGain);
    wash.start();
    state.propOsc.start();
  }

  function buildHissVoice(ctx) {
    state.hissSource = ctx.createBufferSource();
    state.hissSource.buffer = state.noiseBuffer;
    state.hissSource.loop = true;
    state.hissSource.playbackRate.value = 0.82;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 4200;
    band.Q.value = 0.45;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 1800;
    state.hissGain = ctx.createGain();
    state.hissGain.gain.value = 0;
    state.hissSource.connect(band);
    band.connect(high);
    high.connect(state.hissGain);
    state.hissGain.connect(state.master);
    state.hissSource.start();
  }

  function ramp(param, value, seconds = 0.08) {
    if (!state.ctx || !param) return;
    const now = state.ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, Math.max(0.01, seconds / 3));
  }

  const engine = {
    get context() { return state.ctx; },
    get started() { return state.started; },
    get muted() { return state.muted; },
    get available() { return Boolean(resolveAudioContextClass()); },

    start() {
      const ctx = ensureContext();
      if (!ctx) return false;
      if (!state.started) {
        buildEngineVoice(ctx);
        buildHissVoice(ctx);
        state.started = true;
      }
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
      engine.setEngine(state.throttle, state.rpm);
      engine.sprayHiss(state.spraying);
      return true;
    },

    suspend() {
      if (state.ctx && state.ctx.suspend) state.ctx.suspend().catch(() => {});
    },

    setEngine(throttle, rpm) {
      state.throttle = clamp01(throttle);
      state.rpm = Math.max(0, Math.min(3200, Number(rpm) || state.throttle * 2400));
      if (!state.started || !state.ctx) return;
      const load = state.throttle;
      const baseHz = 42 + load * 88 + (state.rpm / 3200) * 26;
      ramp(state.engineOscA.frequency, baseHz, 0.12);
      ramp(state.engineOscB.frequency, baseHz / 2, 0.12);
      ramp(state.propOsc.frequency, 14 + load * 30, 0.12);
      ramp(state.propGain.gain, 0.12 + load * 0.3, 0.12);
      ramp(state.engineFilter.frequency, 320 + load * 1450, 0.15);
      const idle = state.rpm > 60 ? 0.035 : 0;
      ramp(state.engineGain.gain, (idle + load * 0.24) * state.engineVolume, 0.14);
    },

    sprayHiss(on) {
      state.spraying = Boolean(on);
      if (!state.started || !state.ctx) return;
      ramp(state.hissGain.gain, state.spraying ? 0.11 * state.effectsVolume : 0, 0.09);
    },

    chime(kind = 'gate') {
      const ctx = state.started ? state.ctx : null;
      if (!ctx) return false;
      const recipe = CHIME_RECIPES[kind] || CHIME_RECIPES.gate;
      const t0 = ctx.currentTime + 0.01;
      recipe.notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = recipe.type;
        osc.frequency.value = freq;
        const start = t0 + i * recipe.step;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(recipe.gain * state.effectsVolume, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + recipe.decay);
        osc.connect(gain);
        gain.connect(state.master);
        osc.start(start);
        osc.stop(start + recipe.decay + 0.05);
      });
      return true;
    },

    thud(hardness = 0.5) {
      const ctx = state.started ? state.ctx : null;
      if (!ctx) return false;
      const hard = clamp01(hardness);
      const t0 = ctx.currentTime + 0.005;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(96 - hard * 34, t0);
      osc.frequency.exponentialRampToValueAtTime(34, t0 + 0.22 + hard * 0.18);
      gain.gain.setValueAtTime((0.12 + hard * 0.4) * state.effectsVolume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3 + hard * 0.25);
      osc.connect(gain);
      gain.connect(state.master);
      osc.start(t0);
      osc.stop(t0 + 0.65);
      const noise = ctx.createBufferSource();
      noise.buffer = state.noiseBuffer;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 380 + hard * 500;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime((0.04 + hard * 0.16) * state.effectsVolume, t0);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18 + hard * 0.12);
      noise.connect(low);
      low.connect(noiseGain);
      noiseGain.connect(state.master);
      noise.start(t0, Math.random() * 1.2);
      noise.stop(t0 + 0.4);
      return true;
    },

    radioSquawk() {
      const ctx = state.started ? state.ctx : null;
      if (!ctx) return false;
      const t0 = ctx.currentTime + 0.01;
      [0, 0.09].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 1560;
        gain.gain.setValueAtTime(0.018 * state.effectsVolume, t0 + offset);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.055);
        osc.connect(gain);
        gain.connect(state.master);
        osc.start(t0 + offset);
        osc.stop(t0 + offset + 0.07);
      });
      return true;
    },

    toggleMute() {
      state.muted = !state.muted;
      if (state.master) ramp(state.master.gain, state.muted ? 0 : state.masterVolume, 0.05);
      return state.muted;
    },

    setMuted(muted) {
      state.muted = Boolean(muted);
      if (state.master) ramp(state.master.gain, state.muted ? 0 : state.masterVolume, 0.05);
      return state.muted;
    },

    setVolumes({ master, engine: engineVol, effects } = {}) {
      if (master !== undefined) state.masterVolume = clamp01(master);
      if (engineVol !== undefined) state.engineVolume = clamp01(engineVol);
      if (effects !== undefined) state.effectsVolume = clamp01(effects);
      if (state.master && !state.muted) ramp(state.master.gain, state.masterVolume, 0.06);
      engine.setEngine(state.throttle, state.rpm);
      engine.sprayHiss(state.spraying);
    },
  };
  return engine;
}

export const AUDIO_CHIME_KINDS = Object.freeze(Object.keys(CHIME_RECIPES));
