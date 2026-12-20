// ghost-trace.js — your best flight on each contract, kept as a ghost.
// The logbook overlays it on the recorder chart and the board shows the
// delta to beat. Ghosts live inside the save object (store.ghosts).

const MAX_GHOST_POINTS = 240;

// Local trace summary (kept import-free so modules stay standalone).
function traceStats(rec) {
  const samples = samplesOf(rec);
  if (samples.length === 0) {
    return { durationSec: 0, maxAltFt: 0, avgSpeedKt: 0, coverageEnd: 0, smoothness: 1 };
  }
  let maxAltFt = 0, speedSum = 0, jerkSum = 0, jerkCount = 0;
  samples.forEach((s, i) => {
    maxAltFt = Math.max(maxAltFt, s.altFt || 0);
    speedSum += s.speedKt || 0;
    if (i > 0) {
      const dt = Math.max(0, (s.t || 0) - (samples[i - 1].t || 0));
      if (dt > 0) { jerkSum += Math.abs((s.altFt || 0) - (samples[i - 1].altFt || 0)) / dt; jerkCount += 1; }
    }
  });
  return {
    durationSec: Math.max(0, (samples[samples.length - 1].t || 0) - (samples[0].t || 0)),
    maxAltFt,
    avgSpeedKt: speedSum / samples.length,
    coverageEnd: samples[samples.length - 1].coverage || 0,
    smoothness: Math.max(0, Math.min(1, 1 - (jerkCount ? jerkSum / jerkCount : 0) / 90)),
  };
}

function samplesOf(rec) {
  if (Array.isArray(rec)) return rec;
  if (rec && Array.isArray(rec.samples)) return rec.samples;
  return [];
}

function downsample(samples, maxPoints = MAX_GHOST_POINTS) {
  if (samples.length <= maxPoints) return samples.map((s) => ({ ...s }));
  const step = (samples.length - 1) / (maxPoints - 1);
  const out = [];
  for (let i = 0; i < maxPoints; i++) {
    out.push({ ...samples[Math.round(i * step)] });
  }
  return out;
}

function ghostBucket(store, create) {
  if (!store || typeof store !== 'object') return null;
  if (store instanceof Map) return store;
  if (!store.ghosts || typeof store.ghosts !== 'object') {
    if (!create) return null;
    store.ghosts = {};
  }
  return store.ghosts;
}

/**
 * Store this flight as the ghost for a contract, but only when it beats
 * the ghost already there (coverage first, then a cleaner, quicker trace).
 * `store` is the save object (or a Map). Returns { saved, reason, ghost }.
 */
export function saveGhost(rec, contractId, store, outcome = {}) {
  const samples = samplesOf(rec);
  if (!contractId || samples.length < 2) {
    return { saved: false, reason: 'no-trace', ghost: ghostFor(contractId, store) };
  }
  const bucket = ghostBucket(store, true);
  if (!bucket) return { saved: false, reason: 'no-store', ghost: null };
  const stats = traceStats(rec);
  const coverage = Math.max(0, Math.min(1,
    Number.isFinite(outcome.coverage) ? outcome.coverage : stats.coverageEnd));
  const score = Number.isFinite(outcome.score) ? outcome.score : Math.round(coverage * 100);
  const existing = ghostFor(contractId, store);
  if (existing && !isBetter({ coverage, score, stats }, existing)) {
    return { saved: false, reason: 'ghost-stands', ghost: existing };
  }
  const ghost = {
    contractId,
    savedAt: outcome.savedAt || null,
    score,
    grade: outcome.grade || null,
    coverage,
    durationSec: stats.durationSec,
    maxAltFt: stats.maxAltFt,
    avgSpeedKt: stats.avgSpeedKt,
    smoothness: stats.smoothness,
    samples: downsample(samples),
  };
  if (bucket instanceof Map) bucket.set(contractId, ghost);
  else bucket[contractId] = ghost;
  return { saved: true, reason: existing ? 'ghost-beaten' : 'first-ghost', ghost };
}

function isBetter(candidate, existing) {
  if (candidate.coverage > existing.coverage + 0.001) return true;
  if (candidate.coverage < existing.coverage - 0.001) return false;
  if (candidate.score !== existing.score) return candidate.score > existing.score;
  return candidate.stats.smoothness > (existing.smoothness || 0);
}

export function ghostFor(contractId, store) {
  if (!contractId) return null;
  const bucket = ghostBucket(store, false);
  if (!bucket) return null;
  const ghost = bucket instanceof Map ? bucket.get(contractId) : bucket[contractId];
  if (!ghost || !Array.isArray(ghost.samples) || ghost.samples.length < 2) return null;
  return ghost;
}

export function hasGhost(contractId, store) {
  return ghostFor(contractId, store) !== null;
}

export function clearGhost(contractId, store) {
  const bucket = ghostBucket(store, false);
  if (!bucket) return false;
  if (bucket instanceof Map) return bucket.delete(contractId);
  if (contractId in bucket) { delete bucket[contractId]; return true; }
  return false;
}

/**
 * How this flight compares with the ghost: positive coverage/score deltas
 * are good, positive time delta means slower than the ghost.
 */
export function ghostDelta(rec, ghost, outcome = {}) {
  if (!ghost) {
    return {
      hasGhost: false, verdict: 'No ghost yet — this flight sets the mark.',
      coverageDelta: 0, scoreDelta: 0, timeDeltaSec: 0,
      maxAltDeltaFt: 0, avgSpeedDeltaKt: 0, smoothnessDelta: 0, beaten: false,
    };
  }
  const stats = traceStats(rec);
  const coverage = Math.max(0, Math.min(1,
    Number.isFinite(outcome.coverage) ? outcome.coverage : stats.coverageEnd));
  const score = Number.isFinite(outcome.score) ? outcome.score : Math.round(coverage * 100);
  const coverageDelta = coverage - (ghost.coverage || 0);
  const scoreDelta = score - (ghost.score || 0);
  const timeDeltaSec = stats.durationSec - (ghost.durationSec || 0);
  const beaten = coverageDelta > 0.001 || (Math.abs(coverageDelta) <= 0.001 && scoreDelta > 0);
  const tied = Math.abs(coverageDelta) <= 0.001 && scoreDelta === 0;
  const pct = Math.abs(Math.round(coverageDelta * 100));
  const verdict = beaten
    ? `Ghost beaten by ${pct} coverage point${pct === 1 ? '' : 's'}.`
    : tied
      ? 'Dead level with the ghost.'
      : `Ghost stands, ${pct} coverage point${pct === 1 ? '' : 's'} ahead.`;
  return {
    hasGhost: true,
    verdict,
    beaten,
    coverageDelta,
    scoreDelta,
    timeDeltaSec,
    maxAltDeltaFt: stats.maxAltFt - (ghost.maxAltFt || 0),
    avgSpeedDeltaKt: stats.avgSpeedKt - (ghost.avgSpeedKt || 0),
    smoothnessDelta: stats.smoothness - (ghost.smoothness || 0),
  };
}
