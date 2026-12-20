// flight-recorder.js — the graded trace behind the logbook.
// Samples altitude, speed, heading, spray and coverage through a contract,
// summarises the flight for grading, and draws the recorder chart (with the
// ghost best overlaid) that the logbook screen shows.

const KT_TO_NM_PER_SEC = 1 / 3600;

function finite(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function createRecorder(options = {}) {
  return {
    samples: [],
    maxSamples: Math.max(60, Math.floor(options.maxSamples || 3600)),
    sampleInterval: Math.max(0.05, finite(options.sampleInterval, 0.25)),
    lastSampleT: -Infinity,
    contractId: options.contractId || null,
    startedAt: null,
  };
}

export function resetRecorder(rec, contractId) {
  if (!rec) return rec;
  rec.samples = [];
  rec.lastSampleT = -Infinity;
  rec.contractId = contractId ?? rec.contractId;
  rec.startedAt = null;
  return rec;
}

/**
 * Record one sample. Calls inside the sample interval are folded away
 * (returns false) unless `force` is set, so the trace stays even.
 */
export function recordSample(rec, sample = {}, force = false) {
  if (!rec || !Array.isArray(rec.samples)) return false;
  const t = finite(sample.t, rec.samples.length ? rec.samples[rec.samples.length - 1].t : 0);
  if (!force && rec.samples.length > 0 && t - rec.lastSampleT < rec.sampleInterval) return false;
  const entry = {
    t,
    altFt: Math.max(0, finite(sample.altFt)),
    speedKt: Math.max(0, finite(sample.speedKt)),
    headingDeg: ((finite(sample.headingDeg) % 360) + 360) % 360,
    sprayOn: Boolean(sample.sprayOn),
    coverage: Math.max(0, Math.min(1, finite(sample.coverage))),
    x: finite(sample.x, NaN),
    y: finite(sample.y, NaN),
  };
  if (!Number.isFinite(entry.x)) delete entry.x;
  if (!Number.isFinite(entry.y)) delete entry.y;
  rec.samples.push(entry);
  rec.lastSampleT = t;
  if (rec.startedAt === null) rec.startedAt = t;
  if (rec.samples.length > rec.maxSamples) {
    // Thin the trace rather than dropping the newest flying.
    rec.samples = rec.samples.filter((_, i) => i % 2 === 0 || i === rec.samples.length - 1);
    rec.sampleInterval *= 2;
  }
  return true;
}

export function traceStats(rec) {
  const samples = rec && Array.isArray(rec.samples) ? rec.samples : [];
  if (samples.length === 0) {
    return {
      sampleCount: 0, durationSec: 0, maxAltFt: 0, minAltFt: 0, avgAltFt: 0,
      maxSpeedKt: 0, avgSpeedKt: 0, spraySec: 0, sprayFraction: 0,
      coverageStart: 0, coverageEnd: 0, coverageGain: 0, distanceNm: 0,
      headingTurns: 0, lowTimeSec: 0, smoothness: 1,
    };
  }
  let maxAltFt = -Infinity, minAltFt = Infinity, altSum = 0;
  let maxSpeedKt = 0, speedSum = 0, spraySec = 0, distanceNm = 0;
  let headingTurns = 0, lowTimeSec = 0, jerkSum = 0, jerkCount = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    maxAltFt = Math.max(maxAltFt, s.altFt);
    minAltFt = Math.min(minAltFt, s.altFt);
    altSum += s.altFt;
    maxSpeedKt = Math.max(maxSpeedKt, s.speedKt);
    speedSum += s.speedKt;
    if (i > 0) {
      const prev = samples[i - 1];
      const dt = Math.max(0, s.t - prev.t);
      if (prev.sprayOn) spraySec += dt;
      if (prev.altFt > 0 && prev.altFt < 120) lowTimeSec += dt;
      distanceNm += ((s.speedKt + prev.speedKt) / 2) * KT_TO_NM_PER_SEC * dt;
      let turn = s.headingDeg - prev.headingDeg;
      if (turn > 180) turn -= 360;
      if (turn < -180) turn += 360;
      headingTurns += Math.abs(turn) / 360;
      if (dt > 0) {
        jerkSum += Math.abs(s.altFt - prev.altFt) / dt;
        jerkCount += 1;
      }
    }
  }
  const durationSec = Math.max(0, samples[samples.length - 1].t - samples[0].t);
  const avgClimbRate = jerkCount ? jerkSum / jerkCount : 0;
  return {
    sampleCount: samples.length,
    durationSec,
    maxAltFt,
    minAltFt,
    avgAltFt: altSum / samples.length,
    maxSpeedKt,
    avgSpeedKt: speedSum / samples.length,
    spraySec,
    sprayFraction: durationSec > 0 ? spraySec / durationSec : 0,
    coverageStart: samples[0].coverage,
    coverageEnd: samples[samples.length - 1].coverage,
    coverageGain: Math.max(0, samples[samples.length - 1].coverage - samples[0].coverage),
    distanceNm,
    headingTurns,
    lowTimeSec,
    // 1 = glassy, 0 = porpoising all over the field.
    smoothness: Math.max(0, Math.min(1, 1 - avgClimbRate / 90)),
  };
}

/** Letter grade from recorder stats plus the contract outcome. */
export function gradeFromTrace(rec, outcome = {}) {
  const stats = traceStats(rec);
  const coverage = Math.max(0, Math.min(1, finite(outcome.coverage, stats.coverageEnd)));
  const gates = Math.max(0, Math.min(1, finite(outcome.gateFraction, 0)));
  const landing = Math.max(0, Math.min(1, finite(outcome.landingScore, 0.6)));
  const damage = Math.max(0, Math.min(1, finite(outcome.damage01, 0)));
  const score = Math.round(100 * (
    coverage * 0.42 + gates * 0.26 + landing * 0.18 +
    stats.smoothness * 0.14 - damage * 0.22
  ));
  const clamped = Math.max(0, Math.min(100, score));
  const grade = clamped >= 90 ? 'S' : clamped >= 78 ? 'A' : clamped >= 62 ? 'B'
    : clamped >= 45 ? 'C' : 'D';
  return { score: clamped, grade, stats };
}

function tracePoints(samples, plot, maxAlt, maxSpeed, duration, t0) {
  return samples.map((s) => ({
    x: plot.x + (duration > 0 ? (s.t - t0) / duration : 0) * plot.w,
    altY: plot.y + plot.h - (s.altFt / maxAlt) * plot.h,
    speedY: plot.y + plot.h - (s.speedKt / maxSpeed) * plot.h,
    sprayOn: s.sprayOn,
  }));
}

function strokePoints(ctx, points, key, style, width, dashed) {
  if (points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  if (dashed && ctx.setLineDash) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p[key]) : ctx.lineTo(p.x, p[key])));
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw the graded recorder chart: altitude (gold) and speed (teal) against
 * time, spray-on spans shaded, ghost best as dashed lines when present.
 * `ghost` may be a recorder-shaped object or a bare samples array.
 */
export function drawTraceChart(ctx, x, y, w, h, rec, ghost, options = {}) {
  if (!ctx || w < 60 || h < 40) return false;
  const samples = rec && Array.isArray(rec.samples) ? rec.samples : [];
  const ghostSamples = Array.isArray(ghost) ? ghost
    : ghost && Array.isArray(ghost.samples) ? ghost.samples : [];
  const ink = options.ink || '#2b2118';
  const grid = options.grid || 'rgba(43,33,24,0.16)';
  const altColour = options.altColour || '#c98a12';
  const speedColour = options.speedColour || '#177e7a';
  const ghostColour = options.ghostColour || 'rgba(43,33,24,0.45)';
  const padL = 44, padR = 40, padT = 22, padB = 26;
  const plot = { x: x + padL, y: y + padT, w: w - padL - padR, h: h - padT - padB };

  ctx.save();
  ctx.fillStyle = options.paper || 'rgba(255,250,238,0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = ink;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(options.title || 'FLIGHT RECORDER', x + 10, y + 15);
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = altColour;
  ctx.fillText('ALT FT', x + w - 86, y + 15);
  ctx.fillStyle = speedColour;
  ctx.fillText('SPEED KT', x + w - 10, y + 15);

  const all = samples.concat(ghostSamples);
  const maxAlt = Math.max(200, ...all.map((s) => s.altFt || 0)) * 1.12;
  const maxSpeed = Math.max(80, ...all.map((s) => s.speedKt || 0)) * 1.12;
  const t0 = samples.length ? samples[0].t : 0;
  const duration = samples.length ? Math.max(1, samples[samples.length - 1].t - t0) : 1;

  // Gridlines with altitude labels left, speed labels right.
  ctx.font = '10px system-ui, sans-serif';
  for (let i = 0; i <= 4; i++) {
    const gy = plot.y + plot.h - (i / 4) * plot.h;
    ctx.strokeStyle = grid;
    ctx.beginPath();
    ctx.moveTo(plot.x, gy);
    ctx.lineTo(plot.x + plot.w, gy);
    ctx.stroke();
    ctx.fillStyle = altColour;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round((maxAlt * i) / 4)), plot.x - 5, gy + 3);
    ctx.fillStyle = speedColour;
    ctx.textAlign = 'left';
    ctx.fillText(String(Math.round((maxSpeed * i) / 4)), plot.x + plot.w + 5, gy + 3);
  }
  // Time axis: start, middle, end in m:ss.
  ctx.fillStyle = ink;
  [0, 0.5, 1].forEach((frac) => {
    const secs = Math.round(duration * frac);
    const label = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    ctx.textAlign = frac === 0 ? 'left' : frac === 1 ? 'right' : 'center';
    ctx.fillText(label, plot.x + plot.w * frac, y + h - 8);
  });

  if (samples.length < 2) {
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('No trace yet — fly a contract and the recorder will draw it.',
      x + w / 2, plot.y + plot.h / 2);
    ctx.restore();
    return true;
  }

  const points = tracePoints(samples, plot, maxAlt, maxSpeed, duration, t0);
  // Spray-on spans shaded under the lines.
  ctx.fillStyle = options.sprayShade || 'rgba(23,126,122,0.14)';
  let spanStart = null;
  points.forEach((p, i) => {
    if (p.sprayOn && spanStart === null) spanStart = p.x;
    if ((!p.sprayOn || i === points.length - 1) && spanStart !== null) {
      ctx.fillRect(spanStart, plot.y, Math.max(1.5, p.x - spanStart), plot.h);
      spanStart = null;
    }
  });

  if (ghostSamples.length > 1) {
    const g0 = ghostSamples[0].t || 0;
    const gDur = Math.max(1, ghostSamples[ghostSamples.length - 1].t - g0);
    const ghostPoints = tracePoints(ghostSamples, plot, maxAlt, maxSpeed, gDur, g0);
    strokePoints(ctx, ghostPoints, 'altY', ghostColour, 1.4, true);
    strokePoints(ctx, ghostPoints, 'speedY', ghostColour, 1.1, true);
  }
  strokePoints(ctx, points, 'speedY', speedColour, 1.8, false);
  strokePoints(ctx, points, 'altY', altColour, 2.2, false);

  // Peak-altitude marker.
  const peak = points.reduce((best, p) => (p.altY < best.altY ? p : best), points[0]);
  ctx.fillStyle = altColour;
  ctx.beginPath();
  ctx.arc(peak.x, peak.altY, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return true;
}
