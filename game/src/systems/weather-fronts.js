// Weather fronts for THE LONG FURROW.
//
// Four fronts/seasons drive the contract board. A front is not a static
// wind number: over a sortie the wind builds or dies, veers as the front
// passes, gusts in seeded waves, and the light runs down toward dusk.
// Everything is deterministic from the seed, so a shot hook or a replay
// with the same seed flies in exactly the same air.
//
// Times: stepWeather takes dt in seconds of flight time. Light is tracked
// in minutes remaining, which is the number the pilot actually watches.

export const FRONT_PROFILES = Object.freeze({
  'spring-high': {
    id: 'spring-high',
    name: 'Spring high',
    season: 'Spring',
    baseWindKt: 6,
    peakWindKt: 11,
    windDirDeg: 315,
    veerDegPerHour: 14,
    gustKt: 4,
    tempC: 14,
    cloudCover: 0.25,
    visibilityKm: 24,
    lightMin: 150,
    character: 'Steady north-wester, builds through the afternoon',
  },
  'gulf-flow': {
    id: 'gulf-flow',
    name: 'Gulf flow',
    season: 'Summer',
    baseWindKt: 9,
    peakWindKt: 15,
    windDirDeg: 170,
    veerDegPerHour: 8,
    gustKt: 6,
    tempC: 31,
    cloudCover: 0.45,
    visibilityKm: 16,
    lightMin: 170,
    character: 'Warm southerly, thermals by midday',
  },
  'harvest-front': {
    id: 'harvest-front',
    name: 'Harvest front',
    season: 'Autumn',
    baseWindKt: 12,
    peakWindKt: 22,
    windDirDeg: 260,
    veerDegPerHour: 38,
    gustKt: 10,
    tempC: 11,
    cloudCover: 0.7,
    visibilityKm: 11,
    lightMin: 110,
    character: 'Front crossing: wind veers hard and gusts',
  },
  'dusk-calm': {
    id: 'dusk-calm',
    name: 'Dusk calm',
    season: 'Late season',
    baseWindKt: 3,
    peakWindKt: 5,
    windDirDeg: 90,
    veerDegPerHour: 5,
    gustKt: 1.5,
    tempC: 19,
    cloudCover: 0.12,
    visibilityKm: 28,
    lightMin: 65,
    character: 'Glass-calm evening, light is the limit',
  },
});

export const FRONT_IDS = Object.freeze(Object.keys(FRONT_PROFILES));

// Small deterministic PRNG (mulberry32). Same seed, same sky.
export function mulberry32(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Accept a front as an id string ('gulf-flow'), a profile object, or a
// contract-ish object carrying wind numbers. Unknown ids still produce a
// usable profile derived from the name, so new fronts never crash a sortie.
export function frontProfile(front) {
  if (typeof front === 'string') {
    if (FRONT_PROFILES[front]) return FRONT_PROFILES[front];
    const rng = mulberry32(hashString(front));
    return {
      id: front,
      name: front,
      season: 'Season',
      baseWindKt: 4 + rng() * 8,
      peakWindKt: 9 + rng() * 10,
      windDirDeg: Math.floor(rng() * 360),
      veerDegPerHour: 6 + rng() * 24,
      gustKt: 2 + rng() * 7,
      tempC: 10 + rng() * 18,
      cloudCover: rng() * 0.8,
      visibilityKm: 10 + rng() * 18,
      lightMin: 90 + rng() * 90,
      character: 'Local front',
    };
  }
  if (front && typeof front === 'object') {
    const base = FRONT_PROFILES[front.id] ?? FRONT_PROFILES[front.frontId] ?? null;
    return {
      id: front.id ?? front.frontId ?? base?.id ?? 'local',
      name: front.name ?? base?.name ?? 'Local front',
      season: front.season ?? base?.season ?? 'Season',
      baseWindKt: front.baseWindKt ?? front.windKt ?? base?.baseWindKt ?? 7,
      peakWindKt: front.peakWindKt ?? base?.peakWindKt ?? (front.windKt ?? 7) + 6,
      windDirDeg: front.windDirDeg ?? base?.windDirDeg ?? 270,
      veerDegPerHour: front.veerDegPerHour ?? base?.veerDegPerHour ?? 12,
      gustKt: front.gustKt ?? base?.gustKt ?? 4,
      tempC: front.tempC ?? base?.tempC ?? 20,
      cloudCover: front.cloudCover ?? base?.cloudCover ?? 0.3,
      visibilityKm: front.visibilityKm ?? base?.visibilityKm ?? 20,
      lightMin: front.lightMin ?? base?.lightMin ?? 140,
      character: front.character ?? base?.character ?? 'Local front',
    };
  }
  return FRONT_PROFILES['spring-high'];
}

// Create the live weather state for one sortie. Gust phases and the
// front's exact timing are drawn from the seed once, up front, so
// gustAt(w, t) is a pure function of time afterwards.
export function createWeather(front, seed = 7) {
  const profile = frontProfile(front);
  const rng = mulberry32((seed >>> 0) ^ hashString(profile.id));
  const gustPhases = [rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2];
  const gustPeriods = [47 + rng() * 40, 13 + rng() * 11, 5 + rng() * 4];
  return {
    frontId: profile.id,
    frontName: profile.name,
    season: profile.season,
    character: profile.character,
    seed,
    profile,
    t: 0, // seconds into the sortie
    windKt: profile.baseWindKt,
    windDirDeg: profile.windDirDeg,
    gustKt: 0,
    tempC: profile.tempC,
    cloudCover: profile.cloudCover,
    visibilityKm: profile.visibilityKm,
    lightTotalMin: profile.lightMin,
    lightLeftMin: profile.lightMin,
    phase: 'midday',
    gustPhases,
    gustPeriods,
    // When in the sortie the front bites hardest (0..1 of light budget).
    peakAt: 0.35 + rng() * 0.45,
    rng,
  };
}

// Gust strength (kt above the steady wind) at sortie time t seconds.
// Three seeded sine waves: a slow swell, a working gust band, and a
// short chop. Never negative — a lull is the steady wind, not less.
export function gustAt(w, t) {
  const time = t ?? w.t ?? 0;
  const amp = w.profile.gustKt;
  let sum = 0;
  const weights = [0.55, 0.32, 0.13];
  for (let i = 0; i < 3; i += 1) {
    sum += weights[i] * Math.sin((time / w.gustPeriods[i]) * Math.PI * 2 + w.gustPhases[i]);
  }
  // Gusts grow as the front approaches its peak, then ease off.
  const progress = w.lightTotalMin > 0 ? 1 - w.lightLeftMin / w.lightTotalMin : 0;
  const frontFactor = 0.65 + 0.7 * Math.exp(-((progress - w.peakAt) ** 2) / 0.08);
  return Math.max(0, amp * (0.5 + 0.5 * sum) * frontFactor);
}

// Effective wind the plume and the aeroplane feel right now.
export function effectiveWindKt(w, t) {
  return w.windKt + gustAt(w, t);
}

export function lightRemaining(w) {
  return Math.max(0, w.lightLeftMin);
}

// Light phase from the share of the light budget still in hand. The
// renderer keys its palette off this; the logbook stamps it on landing.
export function lightPhase(w) {
  const share = w.lightTotalMin > 0 ? w.lightLeftMin / w.lightTotalMin : 0;
  if (share > 0.55) return 'midday';
  if (share > 0.32) return 'afternoon';
  if (share > 0.14) return 'golden';
  if (share > 0.02) return 'dusk';
  return 'dark';
}

// Advance the weather by dt seconds. Steady wind follows a build-peak-ease
// curve across the light budget; direction veers at the front's rate;
// temperature falls as light goes; a crossing front drags cloud and
// visibility down with it. Returns the same state object for chaining.
export function stepWeather(w, dt) {
  const step = Math.max(0, dt ?? 0);
  w.t += step;
  w.lightLeftMin = Math.max(0, w.lightLeftMin - step / 60);

  const p = w.profile;
  const progress = w.lightTotalMin > 0 ? 1 - w.lightLeftMin / w.lightTotalMin : 1;
  // Bell curve centred on peakAt: base wind at the ends, peak mid-front.
  const bell = Math.exp(-((progress - w.peakAt) ** 2) / 0.12);
  const jitter = (w.rng() - 0.5) * 0.35;
  w.windKt = Math.max(0, p.baseWindKt + (p.peakWindKt - p.baseWindKt) * bell + jitter);
  w.windDirDeg = (p.windDirDeg + p.veerDegPerHour * (w.t / 3600) + 360) % 360;
  w.gustKt = gustAt(w, w.t);
  w.tempC = p.tempC - 6 * progress - (p.id === 'harvest-front' ? 4 * bell : 0);
  w.cloudCover = Math.min(1, Math.max(0, p.cloudCover + 0.25 * bell - 0.1 * progress));
  w.visibilityKm = Math.max(3, p.visibilityKm * (1 - 0.45 * bell * p.cloudCover));
  w.phase = lightPhase(w);
  return w;
}

// One-line radio-style summary, e.g. "Gulf flow: wind 11 gusting 16 kt
// from the south, 84 min of light".
export function weatherSummary(w) {
  const points = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  // windDirDeg is where the wind blows toward; pilots report where from.
  const fromDeg = (w.windDirDeg + 180) % 360;
  const point = points[Math.round(fromDeg / 45) % 8];
  const gust = Math.round(w.windKt + gustAt(w, w.t));
  const steady = Math.round(w.windKt);
  const gustText = gust > steady + 1 ? ` gusting ${gust}` : '';
  return `${w.frontName}: wind ${steady}${gustText} kt from the ${point}, ${Math.round(lightRemaining(w))} min of light`;
}
