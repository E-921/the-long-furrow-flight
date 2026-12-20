// Divert offer for THE LONG FURROW.
//
// Late in a sortie the radio crackles: a neighbour two fields over has
// acres that need spraying before dark and will pay in bushels if you
// divert, treat their field and put down on their strip. The offer is
// priced from the actual state of the aeroplane — how far the neighbour
// is, how much light and fuel remain, how bent the airframe is — so it
// is a real decision, not a popup. Declining and finishing the original
// contract instead earns the push bonus the co-op pays for stubbornness.

export const DIVERT_DEFAULTS = Object.freeze({
  cruiseKt: 105,
  fuelBurnGalPerHour: 38,
  reserveGal: 6, // fuel that must still be in the tank on landing
  baseAcres: 90, // neighbour's field, before contract scaling
  perAcreBushels: 3.6,
  minLightMin: 18, // below this there is no honest divert, only a landing
});

// Neighbour strips get names, because "divert to strip B" is not a place.
const NEIGHBOUR_STRIPS = Object.freeze([
  'Kowalski strip',
  'the Hutterite colony strip',
  'Marta’s back forty',
  'the elevator strip',
  'Old Fenwick’s pasture',
  'the co-op annex strip',
]);

function asFraction(value, fallback = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value > 1.5 ? value / 100 : value));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function stripNameFor(contract) {
  const key = String(contract?.id ?? contract?.slug ?? contract?.name ?? 'contract');
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return NEIGHBOUR_STRIPS[hash % NEIGHBOUR_STRIPS.length];
}

// Price a divert offer from the state of the flight:
//   distanceNm  to the neighbour's field/strip
//   lightMin    minutes of light remaining
//   fuelGal     fuel remaining
//   damage      airframe damage 0..1 (or percent)
//   contract    the contract being flown (scales the neighbour's acres
//               and the push bonus off its value)
// Returns the offer plus feasibility: an offer you cannot physically
// fly is still shown, labelled as such, because the radio does not know
// your fuel gauge — but acceptDivert will refuse it.
export function divertOffer({ distanceNm, lightMin, fuelGal, damage, contract = {} } = {}) {
  const distance = Math.max(0, distanceNm ?? 8);
  const light = Math.max(0, lightMin ?? 60);
  const fuel = Math.max(0, fuelGal ?? 30);
  const hurt = asFraction(damage);

  const transitMin = (distance / DIVERT_DEFAULTS.cruiseKt) * 60;
  const sprayMin = 14; // one working pass pattern over the neighbour's field
  const neededMin = transitMin + sprayMin + 6; // plus circuit and landing
  const fuelNeededGal =
    ((transitMin + sprayMin) / 60) * DIVERT_DEFAULTS.fuelBurnGalPerHour + DIVERT_DEFAULTS.reserveGal;

  const reasons = [];
  if (light < neededMin) reasons.push(`only ${Math.round(light)} min of light, needs ${Math.ceil(neededMin)}`);
  if (fuel < fuelNeededGal) reasons.push(`fuel short by ${round1(fuelNeededGal - fuel)} gal`);
  if (hurt >= 0.6) reasons.push('airframe too bent to work another field');
  const feasible = reasons.length === 0;

  // The neighbour's acres scale loosely with the contract in hand: big
  // country, big neighbours. Their rate rises when they are desperate
  // (light going) and when the trip is long, and falls when the
  // aeroplane arriving is visibly bent and may not finish.
  const contractAcres = Math.max(40, contract.acres ?? contract.fieldAcres ?? 160);
  const neighbourAcres = Math.round(
    Math.min(220, Math.max(45, DIVERT_DEFAULTS.baseAcres * (0.6 + contractAcres / 320))),
  );
  const desperation = light < 45 ? 1.35 : light < 75 ? 1.15 : 1.0;
  const distancePremium = 1 + Math.min(0.5, distance / 60);
  const damageDiscount = 1 - hurt * 0.45;
  const priceBushels = Math.round(
    neighbourAcres * DIVERT_DEFAULTS.perAcreBushels * desperation * distancePremium * damageDiscount,
  );

  // Push bonus: what finishing the original contract instead is worth.
  // It grows as conditions worsen, because that is when it is earned.
  const contractValue = contractAcres * (contract.rateBushelsPerAcre ?? 4.2);
  const hardship = 1 + Math.max(0, (60 - light) / 60) * 0.8 + hurt * 0.7;
  const pushBonus = Math.round(Math.min(320, contractValue * 0.16 * hardship));

  const strip = stripNameFor(contract);
  const label = feasible
    ? `${strip}: ${neighbourAcres} acres for ${priceBushels} bu, ${round1(distance)} nm`
    : `${strip} is calling, but ${reasons[0]}`;

  return {
    priceBushels,
    pushBonus,
    label,
    strip,
    neighbourAcres,
    distanceNm: round1(distance),
    transitMin: round1(transitMin),
    neededMin: Math.ceil(neededMin),
    fuelNeededGal: round1(fuelNeededGal),
    feasible,
    reasons,
  };
}

// Accept the offer against a flight state { bushels, fuelGal, lightMin,
// damage, contractId, diverted }. Pure: returns the next state, never
// mutates the input. An infeasible offer is refused with the reason, so
// the UI can show the radio going quiet instead of a crash.
export function acceptDivert(offer, state = {}) {
  if (!offer || offer.feasible === false) {
    return {
      accepted: false,
      reason: offer?.reasons?.[0] ?? 'No offer on the table',
      state: { ...state },
      message: 'Staying on contract — the divert does not work from here.',
    };
  }
  if (state.diverted) {
    return {
      accepted: false,
      reason: 'Already diverted this sortie',
      state: { ...state },
      message: 'One neighbour per sortie is plenty.',
    };
  }
  const fuelBurned = Math.max(0, offer.fuelNeededGal - DIVERT_DEFAULTS.reserveGal);
  const nextState = {
    ...state,
    bushels: round1((state.bushels ?? 0) + offer.priceBushels),
    fuelGal: round1(Math.max(0, (state.fuelGal ?? 0) - fuelBurned)),
    lightMin: Math.max(0, (state.lightMin ?? 0) - offer.neededMin),
    diverted: true,
    divertStrip: offer.strip,
    divertPriceBushels: offer.priceBushels,
    // The original contract is left unfinished; settlement reads this.
    contractAbandoned: state.contractId ?? null,
  };
  return {
    accepted: true,
    reason: null,
    state: nextState,
    message: `Diverting to ${offer.strip} — ${offer.priceBushels} bu on landing.`,
  };
}

// Declining is also a priced choice: finish the contract and the push
// bonus lands at settlement. Returned as a state patch the caller can
// fold in when the contract completes.
export function declineDivert(offer, state = {}) {
  return {
    accepted: false,
    state: { ...state, pushBonusPending: offer?.pushBonus ?? 0 },
    message: offer
      ? `Pushing on — ${offer.pushBonus} bu bonus if the contract finishes.`
      : 'Pushing on.',
  };
}
