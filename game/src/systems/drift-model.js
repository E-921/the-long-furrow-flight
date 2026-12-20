// Drift model for THE LONG FURROW.
//
// Chemical leaving the boom does not fall straight down. It hangs in the
// air for a few seconds while it settles, and the wind carries it sideways
// the whole time. Fine droplets hang longest and drift furthest; coarse
// droplets and dry granules drop almost where they are released. The
// pilot's job is to offset the pass upwind so the plume lands on the crop
// instead of the neighbour's beans.
//
// Conventions:
//   headingDeg   aeroplane heading, compass degrees (0 = north, clockwise)
//   windDirDeg   compass direction the wind blows TOWARD (where the plume
//                is pushed), not the meteorological "from" direction
//   plumeOffsetM signed metres across track: positive = plume lands to
//                starboard of the flight line, negative = to port

// Droplet behaviour by chemical. `settleMps` is the still-air fall speed
// of the spray cloud; `volatility` is the share that evaporates and then
// travels with the air mass rather than settling (0..1). Keys cover both
// droplet-size names and the job names contracts use.
export const CHEMICAL_DRIFT = Object.freeze({
  fine: { label: 'Fine mist', dropletMicrons: 110, settleMps: 0.55, volatility: 0.35 },
  medium: { label: 'Medium spray', dropletMicrons: 240, settleMps: 1.05, volatility: 0.18 },
  coarse: { label: 'Coarse spray', dropletMicrons: 420, settleMps: 1.8, volatility: 0.07 },
  granular: { label: 'Dry granules', dropletMicrons: 900, settleMps: 3.4, volatility: 0.0 },
  herbicide: { label: 'Herbicide', dropletMicrons: 260, settleMps: 1.1, volatility: 0.22 },
  insecticide: { label: 'Insecticide', dropletMicrons: 180, settleMps: 0.8, volatility: 0.26 },
  fungicide: { label: 'Fungicide', dropletMicrons: 220, settleMps: 0.95, volatility: 0.15 },
  desiccant: { label: 'Desiccant', dropletMicrons: 300, settleMps: 1.3, volatility: 0.12 },
  fertilizer: { label: 'Liquid fertilizer', dropletMicrons: 480, settleMps: 2.1, volatility: 0.03 },
  seed: { label: 'Cover-crop seed', dropletMicrons: 1100, settleMps: 4.2, volatility: 0.0 },
});

export const DEFAULT_CHEMICAL = 'medium';

// Verdict bands as a fraction of one swath width. Half a swath off means
// the strip lands beside the line it was meant for; a full swath off is
// somebody else's field and, for herbicide, somebody else's problem.
export const DRIFT_BANDS = Object.freeze([
  { maxRatio: 0.12, grade: 'S', label: 'Dead on the line', score: 100 },
  { maxRatio: 0.28, grade: 'A', label: 'On the crop', score: 90 },
  { maxRatio: 0.5, grade: 'B', label: 'Edge of the strip', score: 74 },
  { maxRatio: 0.85, grade: 'C', label: 'Half off target', score: 52 },
  { maxRatio: 1.4, grade: 'D', label: 'Into the neighbour', score: 28 },
  { maxRatio: Infinity, grade: 'F', label: 'Gone with the wind', score: 6 },
]);

const MS_PER_KT = 0.514444;
const M_PER_FT = 0.3048;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

// Accept a chemical as a table key ('herbicide'), an object carrying
// droplet data ({ settleMps, volatility } or { dropletMicrons }), or an
// object naming a type ({ type: 'fine' }). Unknown input falls back to a
// medium spray rather than throwing mid-flight.
export function chemicalProfile(chemical) {
  if (typeof chemical === 'string') {
    return CHEMICAL_DRIFT[chemical.toLowerCase()] ?? CHEMICAL_DRIFT[DEFAULT_CHEMICAL];
  }
  if (chemical && typeof chemical === 'object') {
    if (typeof chemical.settleMps === 'number' && chemical.settleMps > 0) {
      return {
        label: chemical.label ?? chemical.name ?? 'Custom mix',
        dropletMicrons: chemical.dropletMicrons ?? 240,
        settleMps: chemical.settleMps,
        volatility: Math.min(1, Math.max(0, chemical.volatility ?? 0.15)),
      };
    }
    const key = String(chemical.type ?? chemical.kind ?? chemical.id ?? '').toLowerCase();
    if (CHEMICAL_DRIFT[key]) return CHEMICAL_DRIFT[key];
    if (typeof chemical.dropletMicrons === 'number') {
      // Fall speed scales roughly with droplet diameter in this range.
      const microns = Math.max(40, chemical.dropletMicrons);
      return {
        label: chemical.label ?? 'Custom mix',
        dropletMicrons: microns,
        settleMps: 0.35 + microns / 320,
        volatility: Math.min(1, Math.max(0, 0.45 - microns / 1400)),
      };
    }
  }
  return CHEMICAL_DRIFT[DEFAULT_CHEMICAL];
}

// Full plume calculation. The cloud first travels in the aeroplane's wake
// (downwash pins it briefly, so effective release height is a little less
// than altimeter height), then settles at the chemical's fall speed while
// the crosswind component carries it sideways. The volatile share stays
// airborne roughly twice as long before it deposits.
export function plumeDetail({ windKt = 0, windDirDeg = 0, headingDeg = 0, altFt = 14, chemical } = {}) {
  const profile = chemicalProfile(chemical);
  const windMs = Math.max(0, windKt) * MS_PER_KT;
  // Angle between where the wind pushes and where the nose points.
  const relativeDeg = windDirDeg - headingDeg;
  const crosswindMs = windMs * Math.sin(toRad(relativeDeg));
  const tailwindMs = windMs * Math.cos(toRad(relativeDeg));

  // Prop wash and wing downwash drive the cloud down hard in the first
  // second, so the height it actually settles from is well under the
  // altimeter reading; without that, every working wind would grade F.
  const releaseM = Math.max(0.5, altFt * M_PER_FT * 0.45);
  const settleSeconds = releaseM / profile.settleMps;
  const hangSeconds = settleSeconds * (1 + 0.9 * profile.volatility);

  const offsetM = crosswindMs * hangSeconds;
  const alongTrackM = tailwindMs * hangSeconds;
  return {
    offsetM,
    alongTrackM,
    crosswindKt: crosswindMs / MS_PER_KT,
    tailwindKt: tailwindMs / MS_PER_KT,
    hangSeconds,
    releaseM,
    chemicalLabel: profile.label,
    dropletMicrons: profile.dropletMicrons,
    // Which side of the line the plume lands on, for HUD wording.
    side: Math.abs(offsetM) < 0.5 ? 'on line' : offsetM > 0 ? 'starboard' : 'port',
  };
}

// Signed cross-track plume offset in metres. This is the number the
// swath tracker and the HUD drift needle both read.
export function plumeOffsetM(sample = {}) {
  return plumeDetail(sample).offsetM;
}

// How far upwind to shift the pass so the plume lands on the line: the
// exact opposite of the offset, capped at one and a half swaths because
// beyond that the honest answer is to wait for calmer air.
export function compensationOffsetM(sample = {}, swathM = 18) {
  const offset = plumeOffsetM(sample);
  const cap = Math.max(1, swathM) * 1.5;
  return Math.max(-cap, Math.min(cap, -offset));
}

// Crab angle (degrees, signed) that cancels the crosswind drift of the
// aeroplane itself at the given ground speed — separate from plume drift,
// but pilots read the two needles together.
export function crabAngleDeg({ windKt = 0, windDirDeg = 0, headingDeg = 0, speedKt = 105 } = {}) {
  if (speedKt <= 0) return 0;
  const crosswindKt = windKt * Math.sin(toRad(windDirDeg - headingDeg));
  const ratio = Math.max(-1, Math.min(1, crosswindKt / speedKt));
  return (Math.asin(ratio) * 180) / Math.PI;
}

// Grade a plume offset against the swath it was meant to cover. Score is
// interpolated inside each band so small improvements still register on
// the logbook instead of jumping in steps.
export function driftVerdict(offsetM, swathM = 18) {
  const swath = Math.max(1, swathM || 18);
  const ratio = Math.abs(offsetM ?? 0) / swath;
  let lower = 0;
  let lowerScore = 100;
  for (const band of DRIFT_BANDS) {
    if (ratio <= band.maxRatio) {
      const span = Number.isFinite(band.maxRatio) ? band.maxRatio - lower : 1;
      const through = span > 0 ? Math.min(1, (ratio - lower) / span) : 0;
      const score = Math.round(lowerScore + (band.score - lowerScore) * through);
      return {
        grade: band.grade,
        label: band.label,
        score: Math.max(0, Math.min(100, score)),
        ratio,
        offsetM: offsetM ?? 0,
        swathM: swath,
        onTarget: ratio <= 0.5,
      };
    }
    lower = band.maxRatio;
    lowerScore = band.score;
  }
  const last = DRIFT_BANDS.at(-1);
  return { grade: last.grade, label: last.label, score: last.score, ratio, offsetM: offsetM ?? 0, swathM: swath, onTarget: false };
}

// Plain-language needle reading for the HUD, e.g. "plume 6 m to port".
export function driftNeedleLabel(offsetM) {
  const metres = Math.round(Math.abs(offsetM ?? 0));
  if (metres < 1) return 'plume on the line';
  return `plume ${metres} m to ${offsetM > 0 ? 'starboard' : 'port'}`;
}
