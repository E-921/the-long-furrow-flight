// maintenance.js — airframe wear that carries between contracts.
// Wear is 0-100 per part (0 fresh, 100 done). applyWear() folds one sortie
// into the airframe: hard landings bend gear, full-throttle time cooks the
// engine, clipping an elevator dents the hull. repairQuote() prices the fix
// in bushels; airworthiness() says whether she flies, flies watched, or sits.

const PARTS = [
  { key: 'engineWear', label: 'Engine', ratePerPoint: 3.2 },
  { key: 'propWear', label: 'Prop', ratePerPoint: 1.6 },
  { key: 'boomWear', label: 'Spray boom', ratePerPoint: 1.1 },
  { key: 'gearWear', label: 'Landing gear', ratePerPoint: 2.0 },
  { key: 'tireWear', label: 'Tires', ratePerPoint: 0.7 },
  { key: 'hullDamage', label: 'Hull and skin', ratePerPoint: 2.6 },
];

function clampWear(value) {
  return Math.min(100, Math.max(0, Math.round(value * 10) / 10));
}

function num(value) {
  return Number.isFinite(value) ? value : 0;
}

/** A fresh airframe at season start: no wear, no hours, nothing written up. */
export function createAirframe() {
  return {
    hours: 0,
    flights: 0,
    engineWear: 0,
    propWear: 0,
    boomWear: 0,
    gearWear: 0,
    tireWear: 0,
    hullDamage: 0,
    hardLandings: 0,
    stalls: 0,
    clips: 0,
    lastWearNotes: [],
  };
}

/**
 * Fold one sortie into the airframe (mutates and returns it).
 * sortie fields, all optional:
 *   minutes        flight time; drives hours and base wear
 *   fullThrottle   0-1 share of the flight at full throttle (engine heat)
 *   landingScore   0-100; under 45 is a hard landing, under 25 bends things
 *   passesDone     spray passes flown (boom and pump wear)
 *   stalls         stall events this flight
 *   clips          elevator/wire clips this flight (hull damage)
 *   diverted       true if she landed away from home (tire and gear wear)
 * Notes for the write-up land in airframe.lastWearNotes.
 */
export function applyWear(airframe, sortie = {}) {
  const notes = [];
  const minutes = Math.max(0, num(sortie.minutes));
  const heat = Math.min(1, Math.max(0, num(sortie.fullThrottle)));
  const landing = sortie.landingScore === undefined ? 100 : num(sortie.landingScore);
  const passes = Math.max(0, num(sortie.passesDone));
  const stalls = Math.max(0, num(sortie.stalls));
  const clips = Math.max(0, num(sortie.clips));

  airframe.hours = Math.round((airframe.hours + minutes / 60) * 10) / 10;
  airframe.flights += 1;
  airframe.engineWear = clampWear(airframe.engineWear + minutes * 0.05 + heat * minutes * 0.22);
  airframe.propWear = clampWear(airframe.propWear + minutes * 0.03 + clips * 6);
  airframe.boomWear = clampWear(airframe.boomWear + passes * 0.9 + minutes * 0.02);
  airframe.tireWear = clampWear(airframe.tireWear + 0.8 + (sortie.diverted ? 1.6 : 0));

  if (landing < 25) {
    airframe.gearWear = clampWear(airframe.gearWear + 14);
    airframe.hullDamage = clampWear(airframe.hullDamage + 8);
    airframe.hardLandings += 1;
    notes.push('Hard arrival: gear leg and skin need a look before the next contract.');
  } else if (landing < 45) {
    airframe.gearWear = clampWear(airframe.gearWear + 6);
    airframe.hardLandings += 1;
    notes.push('Firm landing written up. Earl will check the gear pins.');
  } else {
    airframe.gearWear = clampWear(airframe.gearWear + 1.2);
  }

  if (heat > 0.7 && minutes >= 8) {
    notes.push('Long stretch at full throttle. Oil wants changing soon.');
  }
  if (stalls > 0) {
    airframe.stalls += stalls;
    airframe.engineWear = clampWear(airframe.engineWear + stalls * 1.5);
    notes.push(`Stalled ${stalls} time${stalls === 1 ? '' : 's'} under load. Mind the bank angle.`);
  }
  if (clips > 0) {
    airframe.clips += clips;
    airframe.hullDamage = clampWear(airframe.hullDamage + clips * 11);
    notes.push('Clipped something solid. Skin and boom tip on the write-up.');
  }
  if (sortie.diverted) notes.push('Landed away from home. Tires took the rough strip.');

  airframe.lastWearNotes = notes;
  return airframe;
}

/**
 * Price the repairs in bushels. Only parts past 12 wear get a line item;
 * a part past 70 needs the full job, priced at double rate. repairDiscount
 * (0-0.8, from refits) comes off the total.
 * Returns { totalBushels, items: [{ part, label, wear, costBushels, urgent }] }.
 */
export function repairQuote(airframe, repairDiscount = 0) {
  const items = [];
  for (const part of PARTS) {
    const wear = clampWear(num(airframe?.[part.key]));
    if (wear <= 12) continue;
    const urgent = wear >= 70;
    const cost = Math.round(wear * part.ratePerPoint * (urgent ? 2 : 1));
    items.push({ part: part.key, label: part.label, wear, costBushels: cost, urgent });
  }
  const gross = items.reduce((sum, item) => sum + item.costBushels, 0);
  const discount = Math.min(0.8, Math.max(0, num(repairDiscount)));
  return { totalBushels: Math.round(gross * (1 - discount)), items };
}

/**
 * Pay for the quote and clear the wear it covered (mutates and returns the
 * airframe). Parts not on the quote keep their wear. Caller checks the
 * bushel balance first; this only does the spanner work.
 */
export function applyRepairs(airframe, quote) {
  for (const item of quote?.items ?? []) {
    if (item.part in airframe) airframe[item.part] = 0;
  }
  airframe.lastWearNotes = [];
  return airframe;
}

/**
 * Can she fly? Score is 100 minus the worst part wear, weighted toward the
 * engine and hull. status: 'fit' (fly), 'watch' (fly, fix soon), 'grounded'
 * (any part at 90+, or hull damage at 60+). faults names the parts to blame.
 */
export function airworthiness(airframe) {
  const faults = [];
  let worst = 0;
  for (const part of PARTS) {
    const wear = clampWear(num(airframe?.[part.key]));
    const weighted = part.key === 'engineWear' || part.key === 'hullDamage' ? wear * 1.15 : wear;
    worst = Math.max(worst, weighted);
    if (wear >= 55) faults.push(`${part.label} at ${Math.round(wear)}% wear`);
  }
  const score = Math.max(0, Math.round(100 - worst));
  const grounded = PARTS.some((p) => num(airframe?.[p.key]) >= 90)
    || num(airframe?.hullDamage) >= 60;
  const status = grounded ? 'grounded' : score < 55 ? 'watch' : 'fit';
  return { score, status, canFly: !grounded, faults };
}
