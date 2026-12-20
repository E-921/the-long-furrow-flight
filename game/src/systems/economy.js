// Bushel economy for THE LONG FURROW.
//
// Nobody out here pays in dollars; the co-op settles in bushels. A
// contract pays per acre treated, with a completion bonus and a grade
// bonus for clean work. Against that come the real costs: chemical out
// of the hopper, fuel out of the tank, repairs when the strip wins, and
// a fine when drift treats the neighbour's field for free. Refits on the
// shelf are priced in the same bushels, so every sortie is a trade.

export const DEFAULT_PRICES = Object.freeze({
  perAcreBushels: 4.2, // base contract rate per treated acre
  completionBonusBushels: 90, // all passes flown
  gradeBonusBushels: { S: 160, A: 100, B: 45, C: 0, D: 0 },
  chemicalPerGalBushels: 0.85,
  fuelPerGalBushels: 0.55,
  driftFineBushels: 140, // scaled by how far off target the plume went
  latePenaltyPerMinBushels: 1.6, // landing after the light window
  divertFeeBushels: 60, // neighbour strip landing fee, when not offered free
});

// Crop value multipliers: a bushel of the contract crop is not always a
// bushel. High-value crops pay more per acre and fine drift harder.
export const CROP_VALUE = Object.freeze({
  wheat: { label: 'Wheat', multiplier: 1.0, driftSensitivity: 0.7 },
  corn: { label: 'Corn', multiplier: 1.12, driftSensitivity: 0.8 },
  soy: { label: 'Soybeans', multiplier: 1.25, driftSensitivity: 1.4 },
  alfalfa: { label: 'Alfalfa', multiplier: 0.92, driftSensitivity: 0.6 },
  canola: { label: 'Canola', multiplier: 1.35, driftSensitivity: 1.1 },
  potatoes: { label: 'Potatoes', multiplier: 1.6, driftSensitivity: 1.2 },
  sugarbeet: { label: 'Sugar beet', multiplier: 1.45, driftSensitivity: 1.0 },
  pasture: { label: 'Pasture', multiplier: 0.6, driftSensitivity: 0.4 },
});

function mergePrices(prices) {
  if (!prices || typeof prices !== 'object') return DEFAULT_PRICES;
  return {
    ...DEFAULT_PRICES,
    ...prices,
    gradeBonusBushels: { ...DEFAULT_PRICES.gradeBonusBushels, ...(prices.gradeBonusBushels ?? {}) },
  };
}

function cropOf(contract) {
  const key = String(contract?.crop ?? contract?.cropId ?? 'wheat').toLowerCase();
  return CROP_VALUE[key] ?? CROP_VALUE.wheat;
}

function asFraction(value, fallback = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value > 1.5 ? value / 100 : value));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

// Repair bill for airframe damage 0..1 (or percent). Tiered, because
// real repairs are: a patch is cheap, a bent gear leg is a day in the
// hangar, a spar inspection is the season's profit.
export function repairCostBushels(damage) {
  const d = asFraction(damage);
  if (d <= 0.01) return 0;
  if (d < 0.12) return round1(18 + d * 220); // patch, prop nick dressed
  if (d < 0.3) return round1(45 + (d - 0.12) * 620); // gear leg, boom section
  if (d < 0.6) return round1(157 + (d - 0.3) * 1150); // engine mount, spar check
  return round1(502 + (d - 0.6) * 2400); // rebuild territory
}

export function repairLabel(damage) {
  const d = asFraction(damage);
  if (d <= 0.01) return 'No damage';
  if (d < 0.12) return 'Patch and dress the prop';
  if (d < 0.3) return 'Gear leg and boom section';
  if (d < 0.6) return 'Engine mount and spar inspection';
  return 'Hangar rebuild';
}

export function fuelCostBushels(gallons, prices) {
  const p = mergePrices(prices);
  return round1(Math.max(0, gallons ?? 0) * p.fuelPerGalBushels);
}

export function chemicalCostBushels(gallons, prices) {
  const p = mergePrices(prices);
  return round1(Math.max(0, gallons ?? 0) * p.chemicalPerGalBushels);
}

// Settle one contract. `result` carries the sortie outcome:
//   coverage (0..1 or %), grade ('S'..'D'), passesDone/passesTotal,
//   chemicalGal used, fuelGal used, damage, driftRatio (plume offset in
//   swath widths, for the fine), lateMin past the light window,
//   diverted (landed away, fee applies unless waived).
// Returns signed breakdown rows that sum to netBushels.
export function settleContract(contract = {}, result = {}, prices) {
  const p = mergePrices(prices);
  const crop = cropOf(contract);
  const acres = Math.max(0, contract.acres ?? contract.fieldAcres ?? 0);
  const coverage = asFraction(result.coverage, 0);
  const treatedAcres = acres * coverage;
  const perAcre = contract.rateBushelsPerAcre ?? contract.perAcreBushels ?? p.perAcreBushels;

  const rows = [];
  const add = (key, label, bushels) => {
    if (Math.abs(bushels) >= 0.05) rows.push({ key, label, bushels: round1(bushels) });
  };

  add(
    'acres',
    `${Math.round(treatedAcres)} of ${Math.round(acres)} acres treated (${crop.label})`,
    treatedAcres * perAcre * crop.multiplier,
  );

  const passesTotal = Math.max(1, result.passesTotal ?? contract.passes ?? 3);
  const passesDone = Math.min(passesTotal, result.passesDone ?? 0);
  if (passesDone >= passesTotal) {
    add('completion', 'Contract completed, all passes', p.completionBonusBushels);
  } else if (passesDone > 0) {
    add('completion', `Partial contract (${passesDone}/${passesTotal} passes)`, 0);
  }

  const grade = String(result.grade ?? '').toUpperCase();
  const gradeBonus = p.gradeBonusBushels[grade] ?? 0;
  if (gradeBonus > 0) add('grade', `${grade}-grade bonus`, gradeBonus);

  const chemicalGal = Math.max(0, result.chemicalGal ?? result.chemicalUsedGal ?? 0);
  add('chemical', `Chemical ${Math.round(chemicalGal)} gal`, -chemicalCostBushels(chemicalGal, p));

  const fuelGal = Math.max(0, result.fuelGal ?? result.fuelUsedGal ?? 0);
  add('fuel', `Fuel ${Math.round(fuelGal)} gal`, -fuelCostBushels(fuelGal, p));

  const damage = asFraction(result.damage);
  if (damage > 0.01) {
    add('repair', `Repairs — ${repairLabel(damage).toLowerCase()}`, -repairCostBushels(damage));
  }

  // Drift fine only bites once the plume is properly off target (past
  // half a swath), then scales with distance and crop sensitivity.
  const driftRatio = Math.max(0, result.driftRatio ?? 0);
  if (driftRatio > 0.5) {
    const fine = p.driftFineBushels * Math.min(2, driftRatio - 0.5) * crop.driftSensitivity;
    add('driftFine', 'Off-target drift fine', -fine);
  }

  const lateMin = Math.max(0, result.lateMin ?? 0);
  if (lateMin > 0) add('late', `Landed ${Math.round(lateMin)} min past the light`, -lateMin * p.latePenaltyPerMinBushels);

  if (result.diverted && !result.divertFeeWaived) {
    add('divertFee', 'Neighbour strip fee', -p.divertFeeBushels);
  }

  const grossBushels = round1(rows.filter((r) => r.bushels > 0).reduce((s, r) => s + r.bushels, 0));
  const deductionsBushels = round1(-rows.filter((r) => r.bushels < 0).reduce((s, r) => s + r.bushels, 0));
  const netBushels = round1(grossBushels - deductionsBushels);
  return {
    rows,
    grossBushels,
    deductionsBushels,
    netBushels,
    treatedAcres: round1(treatedAcres),
    cropLabel: crop.label,
    verdict:
      netBushels >= 400
        ? 'A paying day'
        : netBushels >= 120
          ? 'Worth the fuel'
          : netBushels >= 0
            ? 'Broke even, barely'
            : 'Flew for the privilege',
  };
}

// Can the shelf refit be afforded, and what is left after? Pure check so
// the board can grey out refits without mutating the save.
export function affordRefit(bushels, refit) {
  const cost = Math.max(0, refit?.costBushels ?? refit?.priceBushels ?? refit?.cost ?? 0);
  const balance = Math.max(0, bushels ?? 0);
  return {
    affordable: balance >= cost,
    costBushels: cost,
    balanceAfter: round1(balance - cost),
    shortBy: round1(Math.max(0, cost - balance)),
  };
}
