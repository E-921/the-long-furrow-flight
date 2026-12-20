// Spray swath accounting for THE LONG FURROW.
//
// A contract is a field of known acres flown in passes. Every second the
// sprayer is on, the aeroplane lays a strip one swath wide and one second
// of ground track long. How much of that strip actually counts depends on
// height over the crop, speed, bank and wind: too high and the chemical
// hangs and drifts off, too fast and the rate thins out, banked and one
// boom lifts while the other digs in. Spraying off the field, or spraying
// badly on it, burns gallons that settle nothing.
//
// Contract fields read (all optional, sensible defaults applied):
//   acres | fieldAcres        target field size
//   passes | passCount        spray passes in the contract (default 3)
//   swathM | swathWidthM      boom swath in metres (default 18)
//   rateGalPerAcre            application rate (default 2)
//   chemicalGal | loadGal     gallons loaded (default rate * acres * 1.15)
//   flowGalPerMin             pump flow (default rate * acres covered/min
//                             at 105 kt, so a clean pass lays the rate)

export const SWATH_DEFAULTS = Object.freeze({
  acres: 160,
  passes: 3,
  swathM: 18,
  rateGalPerAcre: 2,
  idealAltFt: 14,
  idealSpeedKt: 105,
  loadMargin: 1.15,
});

// Quality bands for one sprayed second, best first. `min` is the combined
// quality factor (0..1) needed to earn the band.
export const SWATH_QUALITY_BANDS = Object.freeze([
  { min: 0.92, grade: 'S', label: 'On the money' },
  { min: 0.8, grade: 'A', label: 'Clean pass' },
  { min: 0.65, grade: 'B', label: 'Workable' },
  { min: 0.45, grade: 'C', label: 'Thin and patchy' },
  { min: 0.2, grade: 'D', label: 'Mostly wasted' },
  { min: 0, grade: 'F', label: 'Painting the wind' },
]);

const M2_PER_ACRE = 4046.8564224;
const MS_PER_KT = 0.514444;

function pick(obj, keys, fallback) {
  for (const key of keys) {
    const value = obj?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return fallback;
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

// Height factor: full marks in the 8..24 ft working band over the crop,
// fading to nothing by 90 ft (plume never settles on target) and penalised
// below 5 ft where the boom pattern has not opened up yet.
export function altitudeFactor(altFt) {
  const alt = Math.max(0, altFt ?? SWATH_DEFAULTS.idealAltFt);
  if (alt < 12) return 0.55 + 0.0375 * alt;
  if (alt <= 150) return 1;
  return clamp01(1 - (alt - 150) / 220);
}

// Speed factor: the pump is calibrated for ~105 kt. Slower over-applies
// (still counts, but wastes chemical, handled in the waste split); faster
// stretches the same gallons over more ground and thins the rate.
export function speedFactor(speedKt) {
  const speed = Math.max(0, speedKt ?? SWATH_DEFAULTS.idealSpeedKt);
  if (speed < 60) return 0.35; // mushing along, pattern collapses
  if (speed <= 118) return 1;
  return clamp01(1 - (speed - 118) / 90);
}

// Bank factor: wings level lays an even strip. Past 10 degrees the high
// boom throws chemical wide and the low boom floods its side; by 40
// degrees the strip is a smear.
export function bankFactor(bankDeg) {
  const bank = Math.abs(bankDeg ?? 0);
  if (bank <= 10) return 1;
  return clamp01(1 - (bank - 10) / 38);
}

// Wind factor: a light crosswind actually helps the pattern settle evenly.
// Past ~10 kt an increasing share leaves the field on the plume.
export function windFactor(windKt) {
  const wind = Math.max(0, windKt ?? 0);
  if (wind <= 10) return 1;
  return clamp01(1 - (wind - 10) / 26);
}

export function swathQuality({ altFt, speedKt, bankDeg, windKt } = {}) {
  const parts = {
    altitude: altitudeFactor(altFt),
    speed: speedFactor(speedKt),
    bank: bankFactor(bankDeg),
    wind: windFactor(windKt),
  };
  const quality = parts.altitude * parts.speed * parts.bank * parts.wind;
  const band = SWATH_QUALITY_BANDS.find((b) => quality >= b.min);
  return { quality, parts, grade: band.grade, label: band.label };
}

export function createSwathTracker(contract = {}) {
  const acres = Math.max(1, pick(contract, ['acres', 'fieldAcres', 'targetAcres'], SWATH_DEFAULTS.acres));
  const passes = Math.max(1, Math.round(pick(contract, ['passes', 'passCount'], SWATH_DEFAULTS.passes)));
  const swathM = Math.max(4, pick(contract, ['swathM', 'swathWidthM', 'boomM'], SWATH_DEFAULTS.swathM));
  const rateGalPerAcre = Math.max(0.1, pick(contract, ['rateGalPerAcre', 'rateGpa'], SWATH_DEFAULTS.rateGalPerAcre));
  const chemicalGal = Math.max(
    0,
    pick(contract, ['chemicalGal', 'loadGal', 'gallons'], rateGalPerAcre * acres * SWATH_DEFAULTS.loadMargin),
  );
  // Flow that lays exactly the contract rate at the ideal speed.
  const acresPerMinAtIdeal =
    (SWATH_DEFAULTS.idealSpeedKt * MS_PER_KT * 60 * swathM) / M2_PER_ACRE;
  const flowGalPerMin = Math.max(
    1,
    pick(contract, ['flowGalPerMin', 'pumpGpm'], rateGalPerAcre * acresPerMinAtIdeal),
  );
  return {
    contractId: contract.id ?? contract.slug ?? null,
    targetAcres: acres,
    passesTotal: passes,
    swathM,
    rateGalPerAcre,
    flowGalPerMin,
    chemicalLoadedGal: chemicalGal,
    chemicalLeftGal: chemicalGal,
    secondsSprayed: 0,
    secondsOnField: 0,
    secondsOffField: 0,
    rawAcresLaid: 0, // strip area sprayed over the field, before quality/overlap
    effectiveAcres: 0, // acres that count toward coverage
    gallonsUsed: 0,
    gallonsWasted: 0,
    wasteByCause: { offField: 0, altitude: 0, bank: 0, wind: 0, overlap: 0, thinRate: 0 },
    qualitySum: 0,
    bestSecondQuality: 0,
    empty: chemicalGal <= 0,
  };
}

// Record one second of flight. Returns what that second did so the HUD can
// show live feedback ("off field", "too high") without re-deriving it.
export function recordSpraySecond(tracker, sample = {}) {
  const { altFt, speedKt, bankDeg, overField, sprayOn, windKt } = sample;
  const result = {
    sprayed: false,
    depositedAcres: 0,
    gallonsUsed: 0,
    wastedGallons: 0,
    quality: 0,
    grade: 'F',
    label: 'Sprayer off',
    coveragePercent: coveragePercent(tracker),
  };
  if (!sprayOn) return result;
  if (tracker.chemicalLeftGal <= 0) {
    tracker.empty = true;
    result.label = 'Hopper empty';
    return result;
  }

  const gallons = Math.min(tracker.flowGalPerMin / 60, tracker.chemicalLeftGal);
  const speed = Math.max(0, speedKt ?? SWATH_DEFAULTS.idealSpeedKt);
  const stripAcres = (speed * MS_PER_KT * tracker.swathM) / M2_PER_ACRE;
  const { quality, parts, grade, label } = swathQuality({ altFt, speedKt: speed, bankDeg, windKt });

  tracker.secondsSprayed += 1;
  tracker.chemicalLeftGal -= gallons;
  tracker.gallonsUsed += gallons;
  if (tracker.chemicalLeftGal <= 0) tracker.empty = true;

  result.sprayed = true;
  result.gallonsUsed = gallons;
  result.quality = quality;
  result.grade = grade;

  if (!overField) {
    // Everything that leaves the boom off the field is waste, full stop.
    tracker.secondsOffField += 1;
    tracker.gallonsWasted += gallons;
    tracker.wasteByCause.offField += gallons;
    result.wastedGallons = gallons;
    result.label = 'Off the field';
    result.coveragePercent = coveragePercent(tracker);
    return result;
  }

  tracker.secondsOnField += 1;
  tracker.rawAcresLaid += stripAcres;
  tracker.qualitySum += quality;
  tracker.bestSecondQuality = Math.max(tracker.bestSecondQuality, quality);

  // Overlap: re-spraying ground already covered still helps a little
  // (fills thin spots) but with sharply diminishing returns, so flying
  // the same line three times cannot fake full coverage.
  const coveredFraction = clamp01(tracker.effectiveAcres / tracker.targetAcres);
  const overlapFactor = 1 - 0.72 * coveredFraction * coveredFraction;
  const deposited = Math.min(
    stripAcres * quality * overlapFactor,
    Math.max(0, tracker.targetAcres - tracker.effectiveAcres),
  );
  tracker.effectiveAcres += deposited;

  // Split the wasted share of this second's gallons by dominant cause so
  // the logbook can tell the pilot what actually cost them chemical.
  const usefulShare = stripAcres > 0 ? clamp01(deposited / stripAcres) : 0;
  const wasted = gallons * (1 - usefulShare);
  tracker.gallonsWasted += wasted;
  const causes = [
    ['altitude', 1 - parts.altitude],
    ['bank', 1 - parts.bank],
    ['wind', 1 - parts.wind],
    ['thinRate', 1 - parts.speed],
    ['overlap', 1 - overlapFactor],
  ];
  const causeTotal = causes.reduce((sum, [, v]) => sum + v, 0);
  if (causeTotal > 0 && wasted > 0) {
    for (const [cause, weight] of causes) {
      tracker.wasteByCause[cause] += (wasted * weight) / causeTotal;
    }
  } else if (wasted > 0) {
    tracker.wasteByCause.overlap += wasted;
  }

  result.depositedAcres = deposited;
  result.wastedGallons = wasted;
  result.label = label;
  result.coveragePercent = coveragePercent(tracker);
  return result;
}

export function coveragePercent(tracker) {
  if (!tracker || tracker.targetAcres <= 0) return 0;
  return Math.min(100, (tracker.effectiveAcres / tracker.targetAcres) * 100);
}

export function wastedGallons(tracker) {
  return tracker ? tracker.gallonsWasted : 0;
}

// One-object summary for the logbook / settlement screens.
export function swathSummary(tracker) {
  const coverage = coveragePercent(tracker);
  const meanQuality = tracker.secondsOnField > 0 ? tracker.qualitySum / tracker.secondsOnField : 0;
  const band = SWATH_QUALITY_BANDS.find((b) => meanQuality >= b.min) ?? SWATH_QUALITY_BANDS.at(-1);
  const topWaste = Object.entries(tracker.wasteByCause).sort((a, b) => b[1] - a[1])[0];
  return {
    coveragePercent: coverage,
    effectiveAcres: tracker.effectiveAcres,
    targetAcres: tracker.targetAcres,
    gallonsUsed: tracker.gallonsUsed,
    gallonsWasted: tracker.gallonsWasted,
    chemicalLeftGal: tracker.chemicalLeftGal,
    meanQuality,
    grade: tracker.secondsOnField > 0 ? band.grade : 'F',
    label: tracker.secondsOnField > 0 ? band.label : 'Never sprayed',
    topWasteCause: topWaste && topWaste[1] > 0.05 ? topWaste[0] : null,
    hopperEmpty: tracker.empty,
  };
}
