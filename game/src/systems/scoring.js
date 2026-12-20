// Sortie scoring for THE LONG FURROW.
//
// The graded logbook is the game's memory: every contract flown gets a
// grade (S/A/B/C/D), a total out of 1000, and a breakdown the pilot can
// argue with. Coverage is the job, drift is the craft, the landing is
// the signature; fuel, damage and time are the discipline around them.
// A bent aeroplane or a missed field caps the grade no matter how pretty
// the passes were — that is how the real logbook would read too.

export const GRADE_BANDS = Object.freeze([
  { min: 920, grade: 'S', label: 'Checkride material' },
  { min: 830, grade: 'A', label: 'Clean work' },
  { min: 700, grade: 'B', label: 'Solid contract' },
  { min: 540, grade: 'C', label: 'Got it done' },
  { min: 0, grade: 'D', label: 'The farmer noticed' },
]);

// Points available per breakdown row; rows sum to the 1000 total.
export const SORTIE_WEIGHTS = Object.freeze({
  coverage: 400,
  drift: 200,
  landing: 200,
  passes: 100,
  discipline: 100,
});

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

// Accept a share given as 0..1 or as a percentage 0..100.
function asFraction(value, fallback = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return clamp(value > 1.5 ? value / 100 : value, 0, 1);
}

// Accept a 0..100 score, or a 0..1 share, and return 0..100.
function asScore(value, fallback = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return clamp(value <= 1 ? value * 100 : value, 0, 100);
}

export function gradeForScore(total) {
  const band = GRADE_BANDS.find((b) => total >= b.min) ?? GRADE_BANDS.at(-1);
  return { grade: band.grade, label: band.label };
}

// Grade the touchdown on its own: sink rate is the big one (it bends
// gear), then centreline, speed discipline and heading. Returns a
// 0..100 score plus the damage the airframe takes, 0..1.
export function landingGrade({ sinkFpm, speedKt, centrelineM, headingErrorDeg } = {}) {
  const sink = Math.abs(sinkFpm ?? 180);
  const speed = speedKt ?? 72;
  const centre = Math.abs(centrelineM ?? 0);
  const heading = Math.abs(headingErrorDeg ?? 0);

  // Sink: greased under 120 fpm, firm to 300, hard to 600, arrival after.
  const sinkScore = sink <= 120 ? 100 : clamp(100 - (sink - 120) / 6.5, 0, 100);
  // Speed: 62..80 kt over the fence is the working band for a loaded duster.
  const speedScore =
    speed >= 62 && speed <= 80 ? 100 : clamp(100 - Math.min(Math.abs(speed - 62), Math.abs(speed - 80)) * 3.2, 0, 100);
  // Centreline: the dirt strip is ~18 m wide; 9 m off is in the weeds.
  const centreScore = clamp(100 - centre * 8.5, 0, 100);
  const headingScore = clamp(100 - heading * 4.5, 0, 100);

  const score = Math.round(
    sinkScore * 0.45 + centreScore * 0.25 + speedScore * 0.18 + headingScore * 0.12,
  );
  const damage = clamp(
    Math.max(0, sink - 380) / 900 + Math.max(0, centre - 9) / 60 + Math.max(0, heading - 18) / 160,
    0,
    1,
  );
  const label =
    score >= 92
      ? 'Greased it on'
      : score >= 78
        ? 'Tidy arrival'
        : score >= 60
          ? 'Firm, but fair'
          : score >= 40
            ? 'The strip won that one'
            : 'Check the gear legs';
  const grade = score >= 92 ? 'S' : score >= 78 ? 'A' : score >= 60 ? 'B' : score >= 40 ? 'C' : 'D';
  return {
    grade,
    label,
    score,
    damage: Math.round(damage * 1000) / 1000,
    breakdown: [
      { key: 'sink', label: `Sink ${Math.round(sink)} fpm`, score: Math.round(sinkScore) },
      { key: 'centreline', label: `${centre.toFixed(1)} m off centre`, score: Math.round(centreScore) },
      { key: 'speed', label: `${Math.round(speed)} kt over the fence`, score: Math.round(speedScore) },
      { key: 'heading', label: `${Math.round(heading)}° of drift at touchdown`, score: Math.round(headingScore) },
    ],
  };
}

// Grade a whole sortie. Inputs:
//   coverage     0..1 or percent of the field effectively covered
//   driftScore   0..100 (or 0..1) mean drift verdict score
//   landingScore 0..100 (or 0..1), e.g. landingGrade().score
//   fuelLeft     gallons remaining (or 0..1 share of tank)
//   damage       0..1 airframe damage (or percent)
//   passesDone / passesTotal
//   timeLeft     minutes of light/fuel margin left at shutdown
export function gradeSortie(input = {}) {
  const coverage = asFraction(input.coverage);
  const drift = asScore(input.driftScore, 50);
  const landing = asScore(input.landingScore, 50);
  const damage = asFraction(input.damage);
  const passesTotal = Math.max(1, input.passesTotal ?? 3);
  const passesDone = clamp(input.passesDone ?? 0, 0, passesTotal);
  const passShare = passesDone / passesTotal;
  // Fuel: arriving with a sensible reserve (15+ gal) is full marks;
  // arriving on fumes or not arriving at all is not discipline.
  const fuelGal = typeof input.fuelLeft === 'number' && input.fuelLeft > 1 ? input.fuelLeft : asFraction(input.fuelLeft) * 60;
  const fuelScore = clamp((fuelGal / 15) * 100, 0, 100);
  const timeScore = clamp(((input.timeLeft ?? 0) / 20) * 100, 0, 100);
  const disciplineScore = clamp(
    fuelScore * 0.4 + timeScore * 0.25 + (1 - damage) * 100 * 0.35,
    0,
    100,
  );

  // Coverage is scored on a curve: the last acres are the hard ones
  // (headlands, pivot corners), so 90% covered is worth more than 90%.
  const coveragePoints = Math.round(SORTIE_WEIGHTS.coverage * Math.pow(coverage, 0.82));
  const driftPoints = Math.round((SORTIE_WEIGHTS.drift * drift) / 100);
  const landingPoints = Math.round((SORTIE_WEIGHTS.landing * landing) / 100);
  const passPoints = Math.round(SORTIE_WEIGHTS.passes * passShare);
  const disciplinePoints = Math.round((SORTIE_WEIGHTS.discipline * disciplineScore) / 100);

  const breakdown = [
    {
      key: 'coverage',
      label: `Coverage ${Math.round(coverage * 100)}%`,
      points: coveragePoints,
      max: SORTIE_WEIGHTS.coverage,
      note:
        coverage >= 0.95
          ? 'Every corner accounted for'
          : coverage >= 0.8
            ? 'Headlands a little thin'
            : coverage >= 0.55
              ? 'Strips left standing'
              : 'The pest pressure wins this round',
    },
    {
      key: 'drift',
      label: `Drift discipline ${Math.round(drift)}/100`,
      points: driftPoints,
      max: SORTIE_WEIGHTS.drift,
      note: drift >= 85 ? 'Plume where it belonged' : drift >= 60 ? 'Mostly on the crop' : 'Neighbour got a free treatment',
    },
    {
      key: 'landing',
      label: `Landing ${Math.round(landing)}/100`,
      points: landingPoints,
      max: SORTIE_WEIGHTS.landing,
      note: landing >= 85 ? 'Walk-away landing, aeroplane reusable' : landing >= 55 ? 'Firm arrival' : 'Mechanic has been notified',
    },
    {
      key: 'passes',
      label: `Passes ${passesDone}/${passesTotal}`,
      points: passPoints,
      max: SORTIE_WEIGHTS.passes,
      note: passShare >= 1 ? 'Full contract flown' : 'Contract left unfinished',
    },
    {
      key: 'discipline',
      label: 'Fuel, light and airframe',
      points: disciplinePoints,
      max: SORTIE_WEIGHTS.discipline,
      note:
        damage > 0.35
          ? 'Damage eats the margin'
          : fuelGal < 5
            ? 'Landed on fumes'
            : 'Brought it home with margin',
    },
  ];

  let total = breakdown.reduce((sum, row) => sum + row.points, 0);
  // Caps: some sorties cannot be called good work whatever the points say.
  const caps = [];
  if (damage >= 0.6) caps.push({ cap: 520, reason: 'Airframe badly bent' });
  else if (damage >= 0.3) caps.push({ cap: 690, reason: 'Damage to repair' });
  if (coverage < 0.4) caps.push({ cap: 560, reason: 'Field mostly untreated' });
  if (passShare < 0.5) caps.push({ cap: 620, reason: 'Less than half the passes flown' });
  for (const { cap, reason } of caps) {
    if (total > cap) {
      breakdown.push({ key: 'cap', label: reason, points: cap - total, max: 0, note: `Grade capped at ${cap}` });
      total = cap;
    }
  }

  const { grade, label } = gradeForScore(total);
  return {
    grade,
    label,
    total,
    maxTotal: 1000,
    breakdown,
    coveragePercent: Math.round(coverage * 1000) / 10,
    capped: caps.length > 0 && breakdown.some((row) => row.key === 'cap'),
  };
}

// Logbook stamp line, e.g. "S · 947/1000 · Coverage 96%".
export function sortieStamp(result) {
  return `${result.grade} · ${result.total}/1000 · Coverage ${Math.round(result.coveragePercent)}%`;
}
