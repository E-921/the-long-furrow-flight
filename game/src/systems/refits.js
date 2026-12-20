// refits.js — the refit shelf: 24 parts bought with bushels between contracts.
// Each refit sits in one slot and carries numeric mods. combinedMods() sums the
// mods of everything owned, so main.js can fold the totals straight into the
// flight model: thrust/climb are fractions (0.08 = +8%), hopperGallons and
// fuelGallons are flat gallons, swathFeet is flat feet of spray width,
// driftControl/stallMargin/heatLimit/repairDiscount/payoutBonus are fractions,
// turnRate is a fraction, sprayRate is gallons per second saved at full boom.

export const REFIT_SLOTS = ['engine', 'hopper', 'boom', 'airframe', 'instruments', 'gear'];

export const REFITS = [
  {
    id: 'fresh-plugs', name: 'Fresh plugs and mag timing', costBushels: 40, slot: 'engine',
    mods: { thrust: 0.04, heatLimit: 0.05 },
    note: 'Old plugs fouled at full throttle. These fire clean on the climb-out.',
  },
  {
    id: 'tuned-exhaust', name: 'Tuned exhaust stack', costBushels: 90, slot: 'engine',
    mods: { thrust: 0.06, climb: 0.05 },
    note: 'Short stack, less back pressure. Louder over the farmhouse, quicker off the strip.',
  },
  {
    id: 'big-prop', name: 'Three-blade prop', costBushels: 220, slot: 'engine',
    mods: { thrust: 0.09, climb: 0.11, stallMargin: 0.03 },
    note: 'More bite at low speed, which is where a loaded duster lives.',
  },
  {
    id: 'turbo-kit', name: 'Turbo kit, low boost', costBushels: 520, slot: 'engine',
    mods: { thrust: 0.16, climb: 0.18, heatLimit: -0.06 },
    note: 'Holds power on hot afternoons. Watch the head-temp gauge harder.',
  },
  {
    id: 'oil-cooler', name: 'Oversize oil cooler', costBushels: 150, slot: 'engine',
    mods: { heatLimit: 0.22 },
    note: 'Full throttle through a long pass without cooking the oil.',
  },
  {
    id: 'hopper-liner', name: 'Smooth hopper liner', costBushels: 70, slot: 'hopper',
    mods: { hopperGallons: 25, sprayRate: 0.2 },
    note: 'Chemical stops clinging to the walls. What you load is what you spray.',
  },
  {
    id: 'big-hopper', name: '400-gallon hopper', costBushels: 340, slot: 'hopper',
    mods: { hopperGallons: 90, climb: -0.04 },
    note: 'Fewer reload stops on big sections. Heavy on the first pass, though.',
  },
  {
    id: 'fast-pump', name: 'High-flow spray pump', costBushels: 180, slot: 'hopper',
    mods: { sprayRate: 0.8, swathFeet: 2 },
    note: 'Holds pressure at the boom tips instead of starving the outer nozzles.',
  },
  {
    id: 'foam-marker', name: 'Foam marker kit', costBushels: 110, slot: 'boom',
    mods: { driftControl: 0.08, payoutBonus: 0.02 },
    note: 'Drops foam blobs at each swath edge so the next pass lines up true.',
  },
  {
    id: 'wide-boom', name: 'Wide boom, 60 foot', costBushels: 300, slot: 'boom',
    mods: { swathFeet: 9, driftControl: -0.04 },
    note: 'Covers a pass in fewer runs. The tips wander more in a crosswind.',
  },
  {
    id: 'drift-nozzles', name: 'Low-drift nozzles', costBushels: 200, slot: 'boom',
    mods: { driftControl: 0.18 },
    note: 'Bigger droplets, less mist carried onto the neighbour crop.',
  },
  {
    id: 'boom-shutoff', name: 'Section shutoff valves', costBushels: 260, slot: 'boom',
    mods: { driftControl: 0.1, sprayRate: 0.5, payoutBonus: 0.03 },
    note: 'Kills boom sections over waterways and headlands instead of spraying them.',
  },
  {
    id: 'vortex-generators', name: 'Vortex generators', costBushels: 160, slot: 'airframe',
    mods: { stallMargin: 0.16, turnRate: 0.05 },
    note: 'Little fins on the wing. The stall comes later and warns you first.',
  },
  {
    id: 'wingtips', name: 'Drooped wingtips', costBushels: 240, slot: 'airframe',
    mods: { climb: 0.06, stallMargin: 0.08, driftControl: 0.05 },
    note: 'Cleans up the tip vortex that used to lift spray off the swath edge.',
  },
  {
    id: 'light-panels', name: 'Light composite panels', costBushels: 380, slot: 'airframe',
    mods: { climb: 0.09, turnRate: 0.08, thrust: 0.03 },
    note: 'Ninety pounds off the airframe. You feel it most with a full hopper.',
  },
  {
    id: 'wire-cutters', name: 'Wire cutters, nose and gear', costBushels: 130, slot: 'airframe',
    mods: { repairDiscount: 0.15 },
    note: 'For the power line you spot half a second late. Cheap insurance.',
  },
  {
    id: 'gps-lightbar', name: 'GPS lightbar', costBushels: 280, slot: 'instruments',
    mods: { driftControl: 0.12, payoutBonus: 0.04 },
    note: 'A row of lights that walks you onto the next swath line, pass after pass.',
  },
  {
    id: 'flow-meter', name: 'Flow meter and rate controller', costBushels: 210, slot: 'instruments',
    mods: { sprayRate: 0.6, payoutBonus: 0.03 },
    note: 'Holds gallons per acre steady when you slow for the turn.',
  },
  {
    id: 'wind-puter', name: 'Wind computer', costBushels: 170, slot: 'instruments',
    mods: { driftControl: 0.14 },
    note: 'Reads drift at boom height and tells you how far upwind to aim.',
  },
  {
    id: 'night-lights', name: 'Strip and boom lights', costBushels: 190, slot: 'instruments',
    mods: { payoutBonus: 0.05, stallMargin: 0.04 },
    note: 'Finish the last field at dusk instead of parking it half sprayed.',
  },
  {
    id: 'tundra-tires', name: 'Tundra tires', costBushels: 120, slot: 'gear',
    mods: { repairDiscount: 0.2, stallMargin: 0.02 },
    note: 'Soft tires forgive ruts and a firm arrival on the dirt strip.',
  },
  {
    id: 'heavy-gear', name: 'Heavy-duty gear legs', costBushels: 230, slot: 'gear',
    mods: { repairDiscount: 0.35 },
    note: 'Built for the landing you meant to grease and did not.',
  },
  {
    id: 'long-range-tank', name: 'Long-range fuel tank', costBushels: 250, slot: 'gear',
    mods: { fuelGallons: 28, climb: -0.02 },
    note: 'Fly the far section and back without a fuel stop at the neighbour strip.',
  },
  {
    id: 'spare-engine', name: 'Spare engine on the stand', costBushels: 640, slot: 'engine',
    mods: { repairDiscount: 0.5, heatLimit: 0.1, thrust: 0.05 },
    note: 'A rebuilt spare in the hangar. A cooked engine costs a day, not a season.',
  },
];

const BY_ID = new Map(REFITS.map((r) => [r.id, r]));

/** Look up one refit by id; returns null for an unknown id. */
export function refitById(id) {
  return BY_ID.get(id) ?? null;
}

/**
 * Sum the mods of every owned refit into one flat object of numbers.
 * Unknown ids are skipped. Every known mod key is present, defaulting to 0,
 * so the flight model can read totals without guarding each key.
 */
export function combinedMods(ownedIds) {
  const totals = {
    thrust: 0, climb: 0, hopperGallons: 0, fuelGallons: 0, swathFeet: 0,
    driftControl: 0, stallMargin: 0, heatLimit: 0, turnRate: 0,
    sprayRate: 0, repairDiscount: 0, payoutBonus: 0,
  };
  for (const id of ownedIds ?? []) {
    const refit = BY_ID.get(id);
    if (!refit) continue;
    for (const [key, value] of Object.entries(refit.mods)) {
      totals[key] = (totals[key] ?? 0) + value;
    }
  }
  // Discounts and bonuses past these caps would break the economy; clamp them.
  totals.repairDiscount = Math.min(totals.repairDiscount, 0.8);
  totals.payoutBonus = Math.min(totals.payoutBonus, 0.25);
  totals.driftControl = Math.min(totals.driftControl, 0.65);
  return totals;
}

/** True when the bushel balance covers the refit and it is not already owned. */
export function canAfford(refitOrId, bushels, ownedIds = []) {
  const refit = typeof refitOrId === 'string' ? refitById(refitOrId) : refitOrId;
  if (!refit) return false;
  if (ownedIds.includes(refit.id)) return false;
  return Number.isFinite(bushels) && bushels >= refit.costBushels;
}

/** Refits not yet owned, cheapest first — the shelf order for the board screen. */
export function shelfOrder(ownedIds = []) {
  const owned = new Set(ownedIds);
  return REFITS.filter((r) => !owned.has(r.id)).sort((a, b) => a.costBushels - b.costBushels);
}

/** Total bushels sunk into the owned set, for the logbook season page. */
export function refitSpend(ownedIds = []) {
  return ownedIds.reduce((sum, id) => sum + (refitById(id)?.costBushels ?? 0), 0);
}
