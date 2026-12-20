// generative-music.js — a slow chord pad that follows the light.
// Bright major voicings at midday, warmer minor colours toward dusk, sparse
// low chords after dark. Pure WebAudio; silent and safe without a context.

const PROGRESSIONS = {
  day: {
    label: 'Midday over the wheat',
    chords: [
      { name: 'Cadd9', notes: [130.81, 196.0, 293.66, 329.63] },
      { name: 'G/B', notes: [123.47, 196.0, 293.66, 392.0] },
      { name: 'Am7', notes: [110.0, 164.81, 261.63, 329.63] },
      { name: 'Fadd9', notes: [87.31, 174.61, 261.63, 392.0] },
    ],
    wave: 'triangle', brightness: 1800, barSeconds: 7,
  },
  golden: {
    label: 'Golden hour, last pass',
    chords: [
      { name: 'Fmaj7', notes: [87.31, 174.61, 220.0, 329.63] },
      { name: 'Cmaj7', notes: [130.81, 196.0, 246.94, 329.63] },
      { name: 'Dm9', notes: [146.83, 220.0, 261.63, 329.63] },
      { name: 'G6', notes: [98.0, 196.0, 293.66, 329.63] },
    ],
    wave: 'sine', brightness: 1150, barSeconds: 8.5,
  },
  dusk: {
    label: 'Dusk on the dirt strip',
    chords: [
      { name: 'Am9', notes: [110.0, 164.81, 246.94, 329.63] },
      { name: 'Fmaj7', notes: [87.31, 130.81, 220.0, 329.63] },
      { name: 'Cmaj7', notes: [130.81, 164.81, 246.94, 329.63] },
      { name: 'Em7', notes: [82.41, 164.81, 246.94, 293.66] },
    ],
    wave: 'sine', brightness: 760, barSeconds: 10,
  },
  night: {
    label: 'Parked, ticking cool',
    chords: [
      { name: 'Am(add9)', notes: [55.0, 110.0, 164.81, 246.94] },
      { name: 'Fmaj7', notes: [43.65, 87.31, 130.81, 220.0] },
      { name: 'Dm7', notes: [73.42, 146.83, 220.0, 261.63] },
      { name: 'E7sus', notes: [82.41, 123.47, 220.0, 293.66] },
    ],
    wave: 'sine', brightness: 480, barSeconds: 12,
  },
};

export function moodForLight(light01) {
  const light = Math.max(0, Math.min(1, Number(light01) || 0));
  if (light > 0.62) return 'day';
  if (light > 0.38) return 'golden';
  if (light > 0.14) return 'dusk';
  return 'night';
}

export function createMusicPlayer(audioCtxGetter, options = {}) {
  const state = {
    playing: false, mood: 'day', light: 1, chordIndex: 0,
    volume: Math.max(0, Math.min(1, options.volume ?? 0.32)),
    timer: null, voices: [], master: null, filter: null, ctx: null,
    currentChord: null,
  };

  function resolveContext() {
    if (typeof audioCtxGetter !== 'function') return null;
    try {
      const got = audioCtxGetter();
      if (!got) return null;
      // Accept either a raw AudioContext or the audio engine wrapper.
      return got.createOscillator ? got : (got.context || null);
    } catch {
      return null;
    }
  }

  function ensureGraph(ctx) {
    if (state.ctx === ctx && state.master) return true;
    try {
      state.filter = ctx.createBiquadFilter();
      state.filter.type = 'lowpass';
      state.filter.frequency.value = PROGRESSIONS[state.mood].brightness;
      state.filter.Q.value = 0.4;
      state.master = ctx.createGain();
      state.master.gain.value = 0;
      state.filter.connect(state.master);
      state.master.connect(ctx.destination);
      state.ctx = ctx;
      return true;
    } catch {
      return false;
    }
  }

  function fadeVoicesOut(ctx, seconds) {
    const now = ctx.currentTime;
    for (const voice of state.voices) {
      try {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setTargetAtTime(0, now, seconds / 3);
        voice.osc.stop(now + seconds + 0.1);
        if (voice.detuned) voice.detuned.stop(now + seconds + 0.1);
      } catch { /* voice already stopped */ }
    }
    state.voices = [];
  }

  function playChord() {
    const ctx = resolveContext();
    if (!ctx || !ensureGraph(ctx)) return false;
    const progression = PROGRESSIONS[state.mood];
    const chord = progression.chords[state.chordIndex % progression.chords.length];
    state.currentChord = chord.name;
    const bar = progression.barSeconds;
    const now = ctx.currentTime;
    fadeVoicesOut(ctx, Math.min(3.2, bar * 0.42));
    state.filter.frequency.setTargetAtTime(progression.brightness, now, 1.2);
    state.master.gain.setTargetAtTime(state.volume * 0.16, now, 1.4);
    chord.notes.forEach((freq, i) => {
      const gain = ctx.createGain();
      const peak = (i === 0 ? 0.5 : 0.34) / chord.notes.length;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(peak, now + 1.6 + i * 0.35);
      gain.gain.setTargetAtTime(peak * 0.72, now + bar * 0.55, 1.1);
      const osc = ctx.createOscillator();
      osc.type = progression.wave;
      osc.frequency.value = freq;
      const detuned = ctx.createOscillator();
      detuned.type = 'sine';
      detuned.frequency.value = freq * 2.001;
      const detunedGain = ctx.createGain();
      detunedGain.gain.value = 0.12;
      osc.connect(gain);
      detuned.connect(detunedGain);
      detunedGain.connect(gain);
      gain.connect(state.filter);
      osc.start(now);
      detuned.start(now);
      state.voices.push({ osc, detuned, gain });
    });
    state.chordIndex += 1;
    return true;
  }

  function scheduleNext() {
    if (!state.playing) return;
    const bar = PROGRESSIONS[state.mood].barSeconds;
    const setTimer = typeof globalThis !== 'undefined' && globalThis.setTimeout;
    if (!setTimer) return;
    state.timer = globalThis.setTimeout(() => {
      if (!state.playing) return;
      playChord();
      scheduleNext();
    }, bar * 1000);
  }

  const player = {
    get playing() { return state.playing; },
    get mood() { return state.mood; },
    get currentChord() { return state.currentChord; },
    get moodLabel() { return PROGRESSIONS[state.mood].label; },

    start() {
      if (state.playing) return true;
      const ctx = resolveContext();
      if (!ctx) return false;
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
      state.playing = true;
      const ok = playChord();
      if (!ok) { state.playing = false; return false; }
      scheduleNext();
      return true;
    },

    stop() {
      state.playing = false;
      if (state.timer && typeof globalThis !== 'undefined' && globalThis.clearTimeout) {
        globalThis.clearTimeout(state.timer);
      }
      state.timer = null;
      const ctx = state.ctx;
      if (ctx) {
        fadeVoicesOut(ctx, 1.4);
        if (state.master) state.master.gain.setTargetAtTime(0, ctx.currentTime, 0.45);
      }
    },

    setMood(light01) {
      state.light = Math.max(0, Math.min(1, Number(light01) || 0));
      const next = moodForLight(state.light);
      if (next === state.mood) return state.mood;
      state.mood = next;
      state.chordIndex = 0;
      // Crossfade promptly so dusk is heard as it is seen.
      if (state.playing) {
        if (state.timer && globalThis.clearTimeout) globalThis.clearTimeout(state.timer);
        playChord();
        scheduleNext();
      }
      return state.mood;
    },

    setVolume(volume) {
      state.volume = Math.max(0, Math.min(1, Number(volume) || 0));
      if (state.ctx && state.master && state.playing) {
        state.master.gain.setTargetAtTime(state.volume * 0.16, state.ctx.currentTime, 0.4);
      }
      return state.volume;
    },
  };
  return player;
}

export const MUSIC_MOODS = Object.freeze(Object.keys(PROGRESSIONS));
