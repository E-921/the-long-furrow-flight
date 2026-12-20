// fuel-gauge.js — fuel burn, endurance and the round fuel/heat gauge.
// A crop-duster burns hardest at full throttle with a full hopper: the
// chemical load bends both climb and burn, so endurance is quoted at the
// current throttle and load, not from a brochure number. No imports.
//
// fuelBurnGalPerHour(throttle01, loadGal)      -> gallons per hour
// enduranceMinutes(fuelGal, throttle01, loadGal) -> minutes of flight left
// drawFuelGauge(ctx, x, y, r, fuel01, heat01)   -> dial centred at (x, y)

export const FUEL = {
  idleGalPerHour: 6,        // ticking over on the strip
  cruiseGalPerHour: 38,     // working throttle, empty hopper
  fullGalPerHour: 74,       // firewall, empty hopper
  loadPenaltyPer100Gal: 9,  // extra burn carrying 100 gal of chemical
  tankGal: 180,
  reserveGal: 18,           // below this the needle lives in the red
};

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// Burn curve: gentle to cruise, then steep — the last fifth of throttle
// costs nearly as much as the first four-fifths combined.
export function fuelBurnGalPerHour(throttle, loadGal = 0) {
  const t = clamp01(throttle);
  const load = Math.max(0, num(loadGal));
  const base = FUEL.idleGalPerHour
    + (FUEL.fullGalPerHour - FUEL.idleGalPerHour) * Math.pow(t, 1.6);
  const loadPenalty = (load / 100) * FUEL.loadPenaltyPer100Gal * (0.35 + 0.65 * t);
  return Math.round((base + loadPenalty) * 10) / 10;
}

// Minutes until the tank is dry at this throttle/load. Reserve minutes
// (above the red) are what the pilot should plan on; both are returned
// by enduranceDetail, this plain form returns total minutes.
export function enduranceMinutes(fuelGal, throttle, loadGal = 0) {
  const fuel = Math.max(0, num(fuelGal));
  const burn = fuelBurnGalPerHour(throttle, loadGal);
  if (burn <= 0) return Infinity;
  return Math.round((fuel / burn) * 60);
}

export function enduranceDetail(fuelGal, throttle, loadGal = 0) {
  const fuel = Math.max(0, num(fuelGal));
  const burn = fuelBurnGalPerHour(throttle, loadGal);
  const usable = Math.max(0, fuel - FUEL.reserveGal);
  return {
    burnGalPerHour: burn,
    totalMinutes: burn > 0 ? Math.round((fuel / burn) * 60) : Infinity,
    reserveMinutes: burn > 0 ? Math.round((usable / burn) * 60) : Infinity,
    inReserve: fuel <= FUEL.reserveGal,
    fuel01: clamp01(fuel / FUEL.tankGal),
  };
}

// Round gauge: fuel arc + needle, heat as a second inner arc, big % readout.
export function drawFuelGauge(ctx, x, y, r, fuel01, heat01 = 0) {
  const fuel = clamp01(fuel01);
  const heat = clamp01(heat01);
  const start = Math.PI * 0.75;          // 135° sweep, gap at the bottom
  const sweep = Math.PI * 1.5;
  const ink = '#1d2733', paper = '#f6ecd7', wheat = '#e8b13a';
  const alfalfa = '#5d9c46', red = '#c0392b', umber = '#7a4a2b';

  ctx.save();
  // Bezel and face.
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = ink; ctx.fill();
  ctx.lineWidth = Math.max(3, r * 0.05); ctx.strokeStyle = wheat; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.88, 0, Math.PI * 2);
  ctx.fillStyle = paper; ctx.fill();

  // Fuel arc: red reserve sector first, then the live level over it.
  const arc = (frac, radius, width, color) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, start, start + sweep * clamp01(frac));
    ctx.lineWidth = width; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.stroke();
  };
  arc(1, r * 0.72, r * 0.14, 'rgba(29,39,51,0.14)');
  arc(FUEL.reserveGal / FUEL.tankGal, r * 0.72, r * 0.14, 'rgba(192,57,43,0.55)');
  arc(fuel, r * 0.72, r * 0.14, fuel < 0.12 ? red : fuel < 0.3 ? wheat : alfalfa);
  // Heat inner arc.
  arc(1, r * 0.52, r * 0.09, 'rgba(29,39,51,0.12)');
  arc(heat, r * 0.52, r * 0.09, heat > 0.85 ? red : umber);

  // Ticks at E, 1/4, 1/2, 3/4, F with letters big enough for a thumbnail.
  const marks = [[0, 'E'], [0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1, 'F']];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [frac, label] of marks) {
    const a = start + sweep * frac;
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.80, y + Math.sin(a) * r * 0.80);
    ctx.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
    ctx.stroke();
    ctx.font = `900 ${Math.max(15, r * 0.24)}px system-ui, sans-serif`;
    ctx.fillStyle = frac === 0 ? red : ink;
    ctx.fillText(label, x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97);
  }

  // Needle.
  const na = start + sweep * fuel;
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(3, r * 0.055); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(na) * r * 0.14, y - Math.sin(na) * r * 0.14);
  ctx.lineTo(x + Math.cos(na) * r * 0.62, y + Math.sin(na) * r * 0.62);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = wheat; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.stroke();

  // Readouts: gallons huge, heat labelled underneath.
  const gal = Math.round(fuel * FUEL.tankGal);
  ctx.fillStyle = fuel < 0.12 ? red : ink;
  ctx.font = `900 ${Math.max(22, r * 0.42)}px system-ui, sans-serif`;
  ctx.fillText(`${gal}`, x, y + r * 0.42);
  ctx.font = `800 ${Math.max(12, r * 0.19)}px system-ui, sans-serif`;
  ctx.fillStyle = umber;
  ctx.fillText('GAL FUEL', x, y + r * 0.66);
  ctx.fillStyle = heat > 0.85 ? red : umber;
  ctx.fillText(`HEAT ${Math.round(heat * 100)}%`, x, y - r * 0.34);
  ctx.restore();
}
