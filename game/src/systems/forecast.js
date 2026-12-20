// Forecast for THE LONG FURROW.
//
// The contract board shows an hourly forecast strip so picking a contract
// is a weather decision, not just a price decision: spray in the calm
// early window, or take the windy afternoon contract that pays more and
// fight the drift. Rows are seeded from the contract and front, so the
// board, the briefing and a replay all agree on the same sky.

export const FORECAST_HOURS = Object.freeze([
  5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
]);

// Baseline character per front id. Kept local (no imports) and matched
// loosely to weather-fronts.js: the forecast is what was promised, the
// live weather is what turns up, and a little daylight between them is
// honest farming.
const FRONT_BASELINES = {
  'spring-high': { windKt: 6, peakKt: 11, windDirDeg: 315, gustKt: 4, tempC: 14, cloud: 0.25, precip: 0.05 },
  'gulf-flow': { windKt: 9, peakKt: 15, windDirDeg: 170, gustKt: 6, tempC: 31, cloud: 0.45, precip: 0.22 },
  'harvest-front': { windKt: 12, peakKt: 22, windDirDeg: 260, gustKt: 10, tempC: 11, cloud: 0.7, precip: 0.48 },
  'dusk-calm': { windKt: 3, peakKt: 5, windDirDeg: 90, gustKt: 1.5, tempC: 19, cloud: 0.12, precip: 0.02 },
};

function mulberry32(seed) {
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

function baselineFor(front) {
  if (typeof front === 'string' && FRONT_BASELINES[front]) return { id: front, ...FRONT_BASELINES[front] };
  if (front && typeof front === 'object') {
    const known = FRONT_BASELINES[front.id] ?? FRONT_BASELINES[front.frontId];
    if (known) return { id: front.id ?? front.frontId, ...known };
    return {
      id: front.id ?? 'local',
      windKt: front.baseWindKt ?? front.windKt ?? 7,
      peakKt: front.peakWindKt ?? (front.windKt ?? 7) + 6,
      windDirDeg: front.windDirDeg ?? 270,
      gustKt: front.gustKt ?? 4,
      tempC: front.tempC ?? 20,
      cloud: front.cloudCover ?? 0.3,
      precip: front.precipChance ?? 0.12,
    };
  }
  if (typeof front === 'string') {
    const rng = mulberry32(hashString(front));
    return {
      id: front,
      windKt: 4 + rng() * 8,
      peakKt: 9 + rng() * 10,
      windDirDeg: Math.floor(rng() * 360),
      gustKt: 2 + rng() * 7,
      tempC: 10 + rng() * 18,
      cloud: rng() * 0.8,
      precip: rng() * 0.4,
    };
  }
  return { id: 'spring-high', ...FRONT_BASELINES['spring-high'] };
}

// How sprayable one hour is, 0..100. Light steady wind is ideal (it
// carries the pattern evenly); dead calm risks inversion drift hanging
// over the neighbour, strong or gusty wind throws chemical off target,
// rain washes it off, and midday heat volatilises it before it lands.
export function sprayScoreForHour({ windKt, gustKt, precipChance, tempC, hour }) {
  let score = 100;
  if (windKt < 2) score -= (2 - windKt) * 9; // inversion risk
  else if (windKt > 9) score -= (windKt - 9) * 5.2;
  score -= Math.max(0, gustKt - 3) * 3.4;
  score -= precipChance * 62;
  if (tempC > 29) score -= (tempC - 29) * 2.6;
  if (hour >= 11 && hour <= 15 && tempC > 26) score -= 6; // thermal lift
  if (hour < 6 || hour > 19) score -= 14; // working in the dark
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function sprayVerdictLabel(score) {
  if (score >= 85) return 'Ideal';
  if (score >= 70) return 'Good';
  if (score >= 52) return 'Workable';
  if (score >= 34) return 'Marginal';
  return 'Stay on the ground';
}

// Hourly rows for one contract under one front. Wind follows the day:
// calm at dawn, building to an afternoon peak, easing toward dusk, with
// the front's own strength and a seeded wobble on top. A contract with a
// startHour/deadlineHour marks which rows fall inside its window.
export function forecastFor(contract = {}, front, seed = 7) {
  const base = baselineFor(front ?? contract.frontId ?? contract.front);
  const contractKey = String(contract.id ?? contract.slug ?? contract.name ?? 'contract');
  const rng = mulberry32((seed >>> 0) ^ hashString(`${base.id}:${contractKey}`));
  const startHour = contract.startHour ?? contract.opensHour ?? null;
  const deadlineHour = contract.deadlineHour ?? contract.closesHour ?? null;
  // Each contract's day peaks at a slightly different hour.
  const peakHour = 13.5 + rng() * 3;

  return FORECAST_HOURS.map((hour) => {
    const dayCurve = Math.exp(-((hour - peakHour) ** 2) / 14);
    const windKt = Math.max(0, base.windKt + (base.peakKt - base.windKt) * dayCurve + (rng() - 0.5) * 2.4);
    const gustKt = Math.max(0, base.gustKt * (0.45 + 0.75 * dayCurve) + (rng() - 0.5) * 1.6);
    const windDirDeg = Math.round((base.windDirDeg + (hour - 6) * 4 + (rng() - 0.5) * 18 + 360) % 360);
    const tempC = Math.round((base.tempC - 5 + 8 * Math.exp(-((hour - 15) ** 2) / 18) + (rng() - 0.5) * 2) * 10) / 10;
    const cloudCover = Math.min(1, Math.max(0, base.cloud + (rng() - 0.5) * 0.22));
    const precipChance = Math.min(0.95, Math.max(0, base.precip * (0.6 + 0.8 * dayCurve) + (rng() - 0.5) * 0.1));
    const sprayScore = sprayScoreForHour({ windKt, gustKt, precipChance, tempC, hour });
    return {
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      windKt: Math.round(windKt * 10) / 10,
      gustKt: Math.round(gustKt * 10) / 10,
      windDirDeg,
      tempC,
      cloudCover: Math.round(cloudCover * 100) / 100,
      precipChance: Math.round(precipChance * 100) / 100,
      sprayScore,
      verdict: sprayVerdictLabel(sprayScore),
      inWindow:
        (startHour === null || hour >= startHour) && (deadlineHour === null || hour <= deadlineHour),
    };
  });
}

// The best contiguous run of sprayable hours (score at or above the
// threshold). Ties break toward the longer window, then the earlier one —
// morning calm beats evening calm because the light is going the other way.
export function bestWindow(rows, threshold = 70) {
  if (!rows || rows.length === 0) return null;
  let best = null;
  let run = [];
  const consider = (candidate) => {
    if (candidate.length === 0) return;
    const avg = candidate.reduce((sum, r) => sum + r.sprayScore, 0) / candidate.length;
    const entry = {
      startHour: candidate[0].hour,
      endHour: candidate.at(-1).hour + 1,
      hours: candidate.length,
      avgScore: Math.round(avg),
      peakScore: Math.max(...candidate.map((r) => r.sprayScore)),
      rows: candidate,
      label: `${candidate[0].label}–${String(candidate.at(-1).hour + 1).padStart(2, '0')}:00`,
    };
    if (
      !best ||
      entry.avgScore > best.avgScore ||
      (entry.avgScore === best.avgScore && entry.hours > best.hours)
    ) {
      best = entry;
    }
  };
  for (const row of rows) {
    if (row.sprayScore >= threshold) run.push(row);
    else {
      consider(run);
      run = [];
    }
  }
  consider(run);
  if (best) return best;
  // Nothing clears the threshold: still name the least-bad hour.
  const leastBad = rows.reduce((a, b) => (b.sprayScore > a.sprayScore ? b : a), rows[0]);
  return {
    startHour: leastBad.hour,
    endHour: leastBad.hour + 1,
    hours: 1,
    avgScore: leastBad.sprayScore,
    peakScore: leastBad.sprayScore,
    rows: [leastBad],
    label: leastBad.label,
    belowThreshold: true,
  };
}

// Whole-day verdict for the board strip: grade, best hour, and whether
// there is a genuinely good window or the contract is a fight all day.
export function forecastVerdict(rows) {
  if (!rows || rows.length === 0) {
    return { grade: 'F', label: 'No forecast', score: 0, bestHour: null, window: null };
  }
  const window = bestWindow(rows);
  const best = rows.reduce((a, b) => (b.sprayScore > a.sprayScore ? b : a), rows[0]);
  const score = Math.round(window.avgScore * 0.7 + best.sprayScore * 0.3);
  const grade = score >= 85 ? 'S' : score >= 72 ? 'A' : score >= 58 ? 'B' : score >= 42 ? 'C' : 'D';
  const label =
    grade === 'S'
      ? `Textbook day — fly ${window.label}`
      : grade === 'A'
        ? `Good window ${window.label}`
        : grade === 'B'
          ? `Workable from ${window.label}`
          : grade === 'C'
            ? `Marginal — best at ${best.label}`
            : 'A fight all day; price it accordingly';
  return { grade, label, score, bestHour: best.hour, bestLabel: best.label, window };
}
