// radio-calls.js — plain-spoken radio traffic for THE LONG FURROW.
// Ground crew, the tower at the dirt strip, and farmers on the party line.
// Lines stay short and practical; the humour is in the understatement.

function call(id, speaker, context, text, tone = 'plain') {
  return Object.freeze({ id, speaker, context, text, tone });
}

export const RADIO_SCRIPTS = Object.freeze([
  // Ground crew: loading, fuel, chemical, the strip itself.
  call('ground-01', 'GROUND', 'startup', 'Hopper is full, fuel is full, coffee is yours if you come back.', 'dry'),
  call('ground-02', 'GROUND', 'startup', 'Mind the pivot on the north field, it moved again.', 'plain'),
  call('ground-03', 'GROUND', 'startup', 'Wind sock says west, gusting just enough to be rude.', 'dry'),
  call('ground-04', 'GROUND', 'loading', 'Chemical is mixed hot. Gloves on if you touch anything.', 'plain'),
  call('ground-05', 'GROUND', 'loading', 'That load will bend your climb. Give her room at the fence.', 'plain'),
  call('ground-06', 'GROUND', 'ground', 'Strip is dry except the soft patch by the elevator.', 'plain'),
  call('ground-07', 'GROUND', 'ground', 'Tractor crossing the south end, give him a minute.', 'plain'),
  call('ground-08', 'GROUND', 'landing', 'Truck is clear, strip is yours, kettle is on.', 'warm'),
  call('ground-09', 'GROUND', 'complete', 'Loads tally with the board. Nicely flown.', 'warm'),
  call('ground-10', 'GROUND', 'lowFuel', 'You are showing less fuel than I put in. Funny, that.', 'dry'),
  call('ground-11', 'GROUND', 'damage', 'Saw that arrival. We will look at the gear before lunch.', 'dry'),
  call('ground-12', 'GROUND', 'divert', 'Neighbour strip knows you are coming. Gate code is the usual.', 'plain'),

  // Tower: clearances, wind, traffic, light.
  call('tower-01', 'TOWER', 'takeoff', 'Duster one, cleared for takeoff, wind west at eight.', 'plain'),
  call('tower-02', 'TOWER', 'takeoff', 'Cleared low over the fields. Watch for the pivot towers.', 'plain'),
  call('tower-03', 'TOWER', 'spray', 'Traffic is a combine on the county road, no factor.', 'plain'),
  call('tower-04', 'TOWER', 'wind', 'Wind shifting northwest, drift will walk your plume east.', 'plain'),
  call('tower-05', 'TOWER', 'wind', 'Gust front off the coulee, expect a bump over the teal field.', 'plain'),
  call('tower-06', 'TOWER', 'landing', 'Cleared to land, strip lights are on, PAPI shows two and two.', 'plain'),
  call('tower-07', 'TOWER', 'landing', 'Final is yours. Deer reported near the far threshold earlier.', 'plain'),
  call('tower-08', 'TOWER', 'dusk', 'Light is going. One more pass, then bring her home.', 'plain'),
  call('tower-09', 'TOWER', 'lowFuel', 'Fuel state noted. Shortest way home is over the alfalfa.', 'plain'),
  call('tower-10', 'TOWER', 'stall', 'Duster one, airspeed. Nose down, wings level.', 'urgent'),
  call('tower-11', 'TOWER', 'divert', 'Divert approved. Neighbour strip, runway two-seven, grass.', 'plain'),
  call('tower-12', 'TOWER', 'complete', 'Contract closed. Logbook is waiting on the counter.', 'warm'),

  // Farmers: the people whose fields these are.
  call('farmer-01', 'FARMER', 'spray', 'That is my wheat under you. The striped bit is the neighbour.', 'dry'),
  call('farmer-02', 'FARMER', 'spray', 'Pests are worst along the ditch line, if you can favour it.', 'plain'),
  call('farmer-03', 'FARMER', 'gate', 'Saw you thread the ring. My kid is impressed, I am pretending not to be.', 'warm'),
  call('farmer-04', 'FARMER', 'wind', 'Dust is lifting off the plough. Drift is real today.', 'plain'),
  call('farmer-05', 'FARMER', 'farmer', 'Elevator crew says stay east of the bins, they are loading.', 'plain'),
  call('farmer-06', 'FARMER', 'farmer', 'Bees are out by the alfalfa. Short passes would be kind.', 'plain'),
  call('farmer-07', 'FARMER', 'complete', 'Coverage looks even from the road. Cheque is in the mailbox.', 'warm'),
  call('farmer-08', 'FARMER', 'complete', 'You missed a strip by the pivot, but the rest is textbook.', 'dry'),
  call('farmer-09', 'FARMER', 'landing', 'You came over the house low enough to rattle the good plates.', 'dry'),
  call('farmer-10', 'FARMER', 'dusk', 'Sky is doing its painting trick. Get down safe.', 'warm'),
  call('farmer-11', 'FARMER', 'damage', 'Heard the thump from the yard. You all right in there?', 'plain'),
  call('farmer-12', 'FARMER', 'startup', 'Morning. Fields are wet, pests are awake, so are we.', 'warm'),
]);

export const RADIO_CONTEXTS = Object.freeze(
  [...new Set(RADIO_SCRIPTS.map((entry) => entry.context))],
);

export const RADIO_SPEAKERS = Object.freeze(
  [...new Set(RADIO_SCRIPTS.map((entry) => entry.speaker))],
);

function roll(rng) {
  if (typeof rng === 'function') {
    const value = Number(rng());
    if (Number.isFinite(value)) return Math.max(0, Math.min(0.999999, value));
  }
  return Math.random();
}

/**
 * Pick a call for a situation. `context` may name a context ('landing'),
 * a speaker ('TOWER'), or an object like { context, speaker, avoidId }.
 * Falls back to the whole table rather than returning nothing mid-flight.
 */
export function pickRadioCall(context = 'spray', rng) {
  let wantedContext = null;
  let wantedSpeaker = null;
  let avoidId = null;
  if (context && typeof context === 'object') {
    wantedContext = context.context || null;
    wantedSpeaker = context.speaker || null;
    avoidId = context.avoidId || null;
  } else if (typeof context === 'string') {
    if (RADIO_SPEAKERS.includes(context.toUpperCase())) wantedSpeaker = context.toUpperCase();
    else wantedContext = context;
  }
  let pool = RADIO_SCRIPTS.filter((entry) =>
    (!wantedContext || entry.context === wantedContext) &&
    (!wantedSpeaker || entry.speaker === wantedSpeaker));
  if (pool.length === 0 && wantedContext) {
    // A quiet context still gets traffic: same speaker family, any moment.
    pool = RADIO_SCRIPTS.filter((entry) => entry.context === 'spray' || entry.context === 'ground');
  }
  if (pool.length === 0) pool = [...RADIO_SCRIPTS];
  const fresh = avoidId ? pool.filter((entry) => entry.id !== avoidId) : pool;
  const choices = fresh.length > 0 ? fresh : pool;
  return choices[Math.floor(roll(rng) * choices.length)];
}

export function formatRadioCall(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  const speaker = entry.speaker || 'RADIO';
  const text = entry.text || '';
  return `${speaker}: ${text}`;
}

/** Context the radio should be talking about, given live flight state. */
export function radioContextForState(state = {}) {
  if (state.stalled || state.stallWarning) return 'stall';
  if (state.diverting) return 'divert';
  if (state.landed && state.contractComplete) return 'complete';
  if (state.landed) return 'landing';
  if (state.onFinal || state.approach) return 'landing';
  if (typeof state.fuel01 === 'number' && state.fuel01 < 0.18) return 'lowFuel';
  if (typeof state.light01 === 'number' && state.light01 < 0.22) return 'dusk';
  if (state.spraying || state.sprayOn) return 'spray';
  if (state.airborne) return 'wind';
  if (state.loading) return 'loading';
  return 'startup';
}

export function callsForSpeaker(speaker) {
  const wanted = String(speaker || '').toUpperCase();
  return RADIO_SCRIPTS.filter((entry) => entry.speaker === wanted);
}
