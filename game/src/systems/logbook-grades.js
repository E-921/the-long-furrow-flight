// logbook-grades.js — graded logbook pages: S/A/B/C seals and season totals.
// gradeSeal() gives the drawing info for the big seal on a logbook page.
// logbookEntry() stamps one finished contract into a page. seasonSummary()
// adds the pages up for the season rank and the board header.

const SEALS = {
  S: { letter: 'S', colour: '#c9920e', label: 'Seal of the season', ring: '#8a6508' },
  A: { letter: 'A', colour: '#2e7d46', label: 'Clean work', ring: '#1e5730' },
  B: { letter: 'B', colour: '#2f5f8f', label: 'Paid and filed', ring: '#21435f' },
  C: { letter: 'C', colour: '#8f4a2f', label: 'Flown, barely', ring: '#5f3120' },
};

const GRADE_RANK = { C: 1, B: 2, A: 3, S: 4 };

function num(value) {
  return Number.isFinite(value) ? value : 0;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

/**
 * Drawing info for a grade seal: { letter, colour, label, ring }.
 * Unknown grades fall back to the C seal so the page never renders blank.
 */
export function gradeSeal(grade) {
  return { ...(SEALS[grade] ?? SEALS.C) };
}

/**
 * Grade a result from its scores when main has not graded it yet.
 * Coverage carries the most weight, then drift, then the landing.
 * S needs all three strong, not one big number carrying two weak ones.
 */
export function gradeFor(result = {}) {
  const coverage = num(result.coverage);
  const drift = num(result.driftScore);
  const landing = num(result.landingScore);
  const score = coverage * 0.5 + drift * 0.3 + landing * 0.2;
  if (score >= 92 && coverage >= 95 && drift >= 88 && landing >= 80) return 'S';
  if (score >= 82) return 'A';
  if (score >= 65) return 'B';
  return 'C';
}

/**
 * Stamp one finished contract into a logbook page.
 * contract: { id, title, field, crop, acres, payBushels }
 * result:   { coverage, driftScore, landingScore, grade?, bushelsEarned,
 *             passesDone, fuelUsed, minutes, damage, diverted }
 * dateStr is printed as given, e.g. '20 Dec'. Missing grade is graded here.
 */
export function logbookEntry(contract = {}, result = {}, dateStr = '') {
  const grade = SEALS[result.grade] ? result.grade : gradeFor(result);
  return {
    contractId: contract.id ?? '',
    title: contract.title ?? 'Untitled contract',
    field: contract.field ?? '',
    crop: contract.crop ?? '',
    acres: num(contract.acres),
    date: dateStr,
    grade,
    seal: gradeSeal(grade),
    coverage: round1(num(result.coverage)),
    driftScore: round1(num(result.driftScore)),
    landingScore: round1(num(result.landingScore)),
    passesDone: num(result.passesDone),
    bushelsEarned: Math.round(num(result.bushelsEarned ?? contract.payBushels)),
    fuelUsed: round1(num(result.fuelUsed)),
    minutes: round1(num(result.minutes)),
    damage: Boolean(result.damage),
    diverted: Boolean(result.diverted),
  };
}

/**
 * Season totals over logbook pages: counts, bushel and acre totals,
 * score averages, grade counts, and the best page (highest grade, then
 * coverage, then bushels). Empty season returns zeroes and best: null.
 */
export function seasonSummary(entries = []) {
  const pages = Array.isArray(entries) ? entries : [];
  const gradeCounts = { S: 0, A: 0, B: 0, C: 0 };
  let totalBushels = 0;
  let totalAcres = 0;
  let coverageSum = 0;
  let driftSum = 0;
  let landingSum = 0;
  let best = null;

  for (const page of pages) {
    if (gradeCounts[page.grade] !== undefined) gradeCounts[page.grade] += 1;
    totalBushels += num(page.bushelsEarned);
    totalAcres += num(page.acres);
    coverageSum += num(page.coverage);
    driftSum += num(page.driftScore);
    landingSum += num(page.landingScore);
    if (!best || isBetterPage(page, best)) best = page;
  }

  const count = pages.length;
  return {
    contracts: count,
    totalBushels,
    totalAcres: round1(totalAcres),
    avgCoverage: count ? round1(coverageSum / count) : 0,
    avgDrift: count ? round1(driftSum / count) : 0,
    avgLanding: count ? round1(landingSum / count) : 0,
    avgBushels: count ? Math.round(totalBushels / count) : 0,
    gradeCounts,
    bestGrade: best?.grade ?? null,
    best,
  };
}

function isBetterPage(page, best) {
  const gradeDiff = (GRADE_RANK[page.grade] ?? 0) - (GRADE_RANK[best.grade] ?? 0);
  if (gradeDiff !== 0) return gradeDiff > 0;
  if (num(page.coverage) !== num(best.coverage)) return num(page.coverage) > num(best.coverage);
  return num(page.bushelsEarned) > num(best.bushelsEarned);
}

/** One printed logbook line, e.g. "20 Dec — Hendricks wheat, 160 ac, S, 212 bu". */
export function entryLine(entry) {
  if (!entry) return '';
  const parts = [entry.date, entry.title].filter(Boolean).join(' — ');
  return `${parts}, ${entry.acres} ac, ${entry.grade}, ${entry.bushelsEarned} bu`;
}
