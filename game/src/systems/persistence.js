// persistence.js — the season in localStorage: bushels, refits, feats,
// logbook grades and ghosts. Every read is merged over defaults and
// sanitised, so a hand-edited or half-written save can never wedge the game.
// Safe in node: no localStorage simply means an in-memory default save.

export const SAVE_KEY = 'long-furrow-save-v1';
export const SAVE_VERSION = 1;

export function defaultSave() {
  return {
    version: SAVE_VERSION,
    bushels: 0,
    season: 1,
    contractsFlown: 0,
    contractsCompleted: 0,
    acresSprayed: 0,
    gallonsSprayed: 0,
    refitsOwned: [],
    featsEarned: [],
    logbook: {},       // contractId -> { grade, score, coverage, bushels, flownAt }
    ghosts: {},        // contractId -> ghost trace (see ghost-trace.js)
    tutorialDone: [],
    checkrideDone: [],
    bestGrade: null,
    lastPlayedAt: null,
    createdAt: null,
  };
}

function num(v, fallback, min = 0, max = Infinity) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function stringList(v) {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((item) => typeof item === 'string' && item.length > 0))];
}

function cleanLogbook(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object') continue;
    out[id] = {
      grade: ['S', 'A', 'B', 'C', 'D'].includes(entry.grade) ? entry.grade : 'C',
      score: Math.round(num(entry.score, 0, 0, 100)),
      coverage: num(entry.coverage, 0, 0, 1),
      bushels: Math.round(num(entry.bushels, 0)),
      flownAt: typeof entry.flownAt === 'string' ? entry.flownAt : null,
    };
  }
  return out;
}

function cleanGhosts(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, ghost] of Object.entries(raw)) {
    if (!ghost || typeof ghost !== 'object') continue;
    if (!Array.isArray(ghost.samples) || ghost.samples.length < 2) continue;
    out[id] = {
      contractId: id,
      savedAt: typeof ghost.savedAt === 'string' ? ghost.savedAt : null,
      score: Math.round(num(ghost.score, 0, 0, 100)),
      grade: typeof ghost.grade === 'string' ? ghost.grade : null,
      coverage: num(ghost.coverage, 0, 0, 1),
      durationSec: num(ghost.durationSec, 0),
      maxAltFt: num(ghost.maxAltFt, 0),
      avgSpeedKt: num(ghost.avgSpeedKt, 0),
      smoothness: num(ghost.smoothness, 0, 0, 1),
      samples: ghost.samples.slice(0, 240).map((s) => ({
        t: num(s && s.t, 0), altFt: num(s && s.altFt, 0),
        speedKt: num(s && s.speedKt, 0), headingDeg: num(s && s.headingDeg, 0, 0, 360),
        sprayOn: Boolean(s && s.sprayOn), coverage: num(s && s.coverage, 0, 0, 1),
      })),
    };
  }
  return out;
}

/** Merge any raw value (parsed JSON, partial save, junk) over defaults. */
export function mergeSave(raw) {
  const base = defaultSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const save = {
    ...base,
    version: SAVE_VERSION,
    bushels: Math.round(num(raw.bushels, 0)),
    season: Math.round(num(raw.season, 1, 1, 99)),
    contractsFlown: Math.round(num(raw.contractsFlown, 0)),
    contractsCompleted: Math.round(num(raw.contractsCompleted, 0)),
    acresSprayed: num(raw.acresSprayed, 0),
    gallonsSprayed: num(raw.gallonsSprayed, 0),
    refitsOwned: stringList(raw.refitsOwned),
    featsEarned: stringList(raw.featsEarned),
    logbook: cleanLogbook(raw.logbook),
    ghosts: cleanGhosts(raw.ghosts),
    tutorialDone: stringList(raw.tutorialDone),
    checkrideDone: stringList(raw.checkrideDone),
    bestGrade: ['S', 'A', 'B', 'C', 'D'].includes(raw.bestGrade) ? raw.bestGrade : null,
    lastPlayedAt: typeof raw.lastPlayedAt === 'string' ? raw.lastPlayedAt : null,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : null,
  };
  if (!save.bestGrade) save.bestGrade = bestGradeOf(save.logbook);
  return save;
}

const GRADE_RANK = { S: 5, A: 4, B: 3, C: 2, D: 1 };
export function bestGradeOf(logbook = {}) {
  let best = null;
  for (const entry of Object.values(logbook)) {
    if (entry && GRADE_RANK[entry.grade] > (GRADE_RANK[best] || 0)) best = entry.grade;
  }
  return best;
}

function resolveStorage(storage) {
  if (storage && typeof storage.getItem === 'function') return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* storage blocked (private mode, sandbox) */ }
  return null;
}

export function loadSave(storage) {
  const store = resolveStorage(storage);
  if (!store) return defaultSave();
  try {
    const text = store.getItem(SAVE_KEY);
    if (!text) return defaultSave();
    return mergeSave(JSON.parse(text));
  } catch {
    return defaultSave();
  }
}

export function writeSave(save, storage) {
  const clean = mergeSave(save);
  clean.lastPlayedAt = new Date().toISOString();
  if (!clean.createdAt) clean.createdAt = clean.lastPlayedAt;
  const store = resolveStorage(storage);
  if (!store) return { saved: false, reason: 'no-storage', save: clean };
  try {
    store.setItem(SAVE_KEY, JSON.stringify(clean));
    return { saved: true, reason: 'ok', save: clean };
  } catch (error) {
    // Quota: ghosts are the bulky part — retry once without them.
    try {
      const slim = { ...clean, ghosts: {} };
      store.setItem(SAVE_KEY, JSON.stringify(slim));
      return { saved: true, reason: 'saved-without-ghosts', save: clean };
    } catch {
      return { saved: false, reason: String(error && error.name || 'write-failed'), save: clean };
    }
  }
}

export function clearSave(storage) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try { store.removeItem(SAVE_KEY); return true; } catch { return false; }
}

/** Fold a finished contract into the save; keeps the best grade per field. */
export function recordContractResult(save, result = {}) {
  const next = mergeSave(save);
  next.contractsFlown += 1;
  if (result.completed) next.contractsCompleted += 1;
  next.bushels += Math.round(num(result.bushels, 0));
  next.acresSprayed += num(result.acres, 0);
  next.gallonsSprayed += num(result.gallons, 0);
  if (result.contractId) {
    const prior = next.logbook[result.contractId];
    const entry = {
      grade: ['S', 'A', 'B', 'C', 'D'].includes(result.grade) ? result.grade : 'C',
      score: Math.round(num(result.score, 0, 0, 100)),
      coverage: num(result.coverage, 0, 0, 1),
      bushels: Math.round(num(result.bushels, 0)),
      flownAt: typeof result.flownAt === 'string' ? result.flownAt : new Date().toISOString(),
    };
    if (!prior || entry.score >= prior.score) next.logbook[result.contractId] = entry;
  }
  for (const feat of stringList(result.featsEarned)) {
    if (!next.featsEarned.includes(feat)) next.featsEarned.push(feat);
  }
  next.bestGrade = bestGradeOf(next.logbook);
  return next;
}
