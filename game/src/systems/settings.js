// settings.js — pilot preferences: volumes, stick feel, units, assists.
// SETTING_ROWS describes the options screen so the UI renders from data.

export const SETTINGS_KEY = 'long-furrow-settings-v1';

export const DEFAULT_SETTINGS = Object.freeze({
  masterVolume: 0.8,
  engineVolume: 0.55,
  effectsVolume: 0.9,
  musicVolume: 0.32,
  muted: false,
  musicOn: true,
  radioOn: true,
  invertY: false,
  stickSensitivity: 1,
  throttleSensitivity: 1,
  units: 'imperial',        // 'imperial' | 'metric'
  showGhost: true,
  showDriftGuide: true,
  sprayAssist: false,       // widens the swath a touch, for learning
  screenShake: true,
  quality: 'high',          // 'low' | 'medium' | 'high'
  tutorialOn: true,
});

export const SETTING_ROWS = Object.freeze([
  { key: 'masterVolume', label: 'Master volume', type: 'range', min: 0, max: 1, step: 0.05, help: 'Everything you hear.' },
  { key: 'engineVolume', label: 'Engine volume', type: 'range', min: 0, max: 1, step: 0.05, help: 'The radial up front.' },
  { key: 'effectsVolume', label: 'Effects volume', type: 'range', min: 0, max: 1, step: 0.05, help: 'Spray hiss, chimes, thuds.' },
  { key: 'musicVolume', label: 'Music volume', type: 'range', min: 0, max: 1, step: 0.05, help: 'The chord pad under the day.' },
  { key: 'musicOn', label: 'Music', type: 'toggle', help: 'Generative pad that follows the light.' },
  { key: 'radioOn', label: 'Radio calls', type: 'toggle', help: 'Ground, tower and farmers on the party line.' },
  { key: 'muted', label: 'Mute all', type: 'toggle', help: 'Silence, for flying in a quiet house.' },
  { key: 'invertY', label: 'Invert stick Y', type: 'toggle', help: 'Pull back to climb, like the real thing.' },
  { key: 'stickSensitivity', label: 'Stick sensitivity', type: 'range', min: 0.4, max: 1.8, step: 0.1, help: 'How eagerly she banks and pitches.' },
  { key: 'throttleSensitivity', label: 'Throttle sensitivity', type: 'range', min: 0.4, max: 1.8, step: 0.1, help: 'How fast the lever answers.' },
  { key: 'units', label: 'Units', type: 'choice', options: ['imperial', 'metric'], help: 'Feet and knots, or metres and km/h.' },
  { key: 'showGhost', label: 'Show ghost best', type: 'toggle', help: 'Your best trace on the logbook chart.' },
  { key: 'showDriftGuide', label: 'Drift guide', type: 'toggle', help: 'Preview where the plume will walk.' },
  { key: 'sprayAssist', label: 'Spray assist', type: 'toggle', help: 'A slightly wider, kinder swath.' },
  { key: 'screenShake', label: 'Screen shake', type: 'toggle', help: 'Bumps, gusts and firm arrivals.' },
  { key: 'quality', label: 'Render quality', type: 'choice', options: ['low', 'medium', 'high'], help: 'Field detail and plume density.' },
  { key: 'tutorialOn', label: 'Tutorial cards', type: 'toggle', help: 'Checkride hints on your first contracts.' },
]);

const ROW_BY_KEY = new Map(SETTING_ROWS.map((row) => [row.key, row]));

export function normalizeSettings(raw) {
  const out = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return out;
  for (const row of SETTING_ROWS) {
    if (!(row.key in raw)) continue;
    const value = raw[row.key];
    if (row.type === 'range') {
      const n = Number(value);
      if (Number.isFinite(n)) out[row.key] = Math.max(row.min, Math.min(row.max, n));
    } else if (row.type === 'toggle') {
      out[row.key] = Boolean(value);
    } else if (row.type === 'choice') {
      if (row.options.includes(value)) out[row.key] = value;
    }
  }
  return out;
}

function resolveStorage(storage) {
  if (storage && typeof storage.getItem === 'function') return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* blocked storage */ }
  return null;
}

export function loadSettings(storage) {
  const store = resolveStorage(storage);
  if (!store) return normalizeSettings(null);
  try {
    const text = store.getItem(SETTINGS_KEY);
    return normalizeSettings(text ? JSON.parse(text) : null);
  } catch {
    return normalizeSettings(null);
  }
}

export function saveSettings(settings, storage) {
  const clean = normalizeSettings(settings);
  const store = resolveStorage(storage);
  if (!store) return { saved: false, reason: 'no-storage', settings: clean };
  try {
    store.setItem(SETTINGS_KEY, JSON.stringify(clean));
    return { saved: true, reason: 'ok', settings: clean };
  } catch {
    return { saved: false, reason: 'write-failed', settings: clean };
  }
}

/**
 * Push settings into live game state (and the audio/music objects when the
 * state carries them). Returns the state for chaining.
 */
export function applySettings(state, settings) {
  if (!state || typeof state !== 'object') return state;
  const s = normalizeSettings(settings);
  state.settings = s;
  state.invertY = s.invertY;
  state.stickSensitivity = s.stickSensitivity;
  state.throttleSensitivity = s.throttleSensitivity;
  state.units = s.units;
  state.showGhost = s.showGhost;
  state.showDriftGuide = s.showDriftGuide;
  state.sprayAssist = s.sprayAssist;
  state.swathScale = s.sprayAssist ? 1.18 : 1;
  state.screenShake = s.screenShake;
  state.quality = s.quality;
  state.plumeDensity = s.quality === 'low' ? 0.45 : s.quality === 'medium' ? 0.75 : 1;
  state.radioOn = s.radioOn;
  state.tutorialOn = s.tutorialOn;
  if (state.audio && typeof state.audio.setVolumes === 'function') {
    state.audio.setVolumes({ master: s.masterVolume, engine: s.engineVolume, effects: s.effectsVolume });
    if (typeof state.audio.setMuted === 'function') state.audio.setMuted(s.muted);
  }
  if (state.music) {
    if (typeof state.music.setVolume === 'function') state.music.setVolume(s.musicVolume);
    if (s.musicOn && typeof state.music.start === 'function') state.music.start();
    if (!s.musicOn && typeof state.music.stop === 'function') state.music.stop();
  }
  return state;
}

export function cycleSetting(settings, key, direction = 1) {
  const row = ROW_BY_KEY.get(key);
  const next = normalizeSettings(settings);
  if (!row) return next;
  if (row.type === 'toggle') next[key] = !next[key];
  else if (row.type === 'choice') {
    const i = row.options.indexOf(next[key]);
    next[key] = row.options[(i + direction + row.options.length) % row.options.length];
  } else if (row.type === 'range') {
    const stepped = next[key] + row.step * direction;
    next[key] = Math.round(Math.max(row.min, Math.min(row.max, stepped)) * 100) / 100;
  }
  return next;
}

export function formatSettingValue(settings, key) {
  const row = ROW_BY_KEY.get(key);
  const value = normalizeSettings(settings)[key];
  if (!row) return String(value ?? '');
  if (row.type === 'toggle') return value ? 'ON' : 'OFF';
  if (row.type === 'range') {
    return row.max <= 1 ? `${Math.round(value * 100)}%` : value.toFixed(1);
  }
  return String(value).toUpperCase();
}

/** Display helpers honouring the units setting. */
export function formatAltitude(altFt, settings) {
  const s = normalizeSettings(settings);
  return s.units === 'metric' ? `${Math.round(altFt * 0.3048)} m` : `${Math.round(altFt)} ft`;
}

export function formatSpeed(speedKt, settings) {
  const s = normalizeSettings(settings);
  return s.units === 'metric' ? `${Math.round(speedKt * 1.852)} km/h` : `${Math.round(speedKt)} kt`;
}
