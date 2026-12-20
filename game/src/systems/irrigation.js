// Irrigation for THE LONG FURROW.
//
// The patchwork is centre-pivot country: long sprinkler arms crawl around
// circular fields, and spraying through a running pivot wastes chemical
// into the water curtain and risks clipping the arm at boom height. A
// field's pivot state is a pure function of time, so the board, the
// renderer and the spray rules all see the same arm in the same place.
//
// Field fields read (all optional):
//   irrigation | type     'pivot' | 'drip' | 'flood' | 'dry'
//   pivot: { radiusM, periodMin, phaseDeg, laneDeg, wedgeDeg,
//            runMin, restMin, flowLps }
//   or the same names flat on the field object.
// Times are seconds from the start of the flying day.

export const IRRIGATION_TYPES = Object.freeze({
  pivot: { label: 'Centre pivot', blocksSpray: true },
  drip: { label: 'Drip lines', blocksSpray: false },
  flood: { label: 'Flood bays', blocksSpray: false },
  dry: { label: 'Dryland', blocksSpray: false },
});

export const PIVOT_DEFAULTS = Object.freeze({
  radiusM: 400,
  periodMin: 720, // a full turn takes most of a day at working speed
  phaseDeg: 0,
  laneDeg: 90, // bearing of the spray lane the passes fly along
  wedgeDeg: 26, // half-angle around the lane where the arm blocks spraying
  runMin: 52, // pump runs 52 minutes, rests 8, all day
  restMin: 8,
  flowLps: 55,
});

function pick(obj, keys, fallback) {
  for (const key of keys) {
    const value = obj?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return fallback;
}

export function irrigationType(field = {}) {
  const raw = String(field.irrigation ?? field.type ?? (field.pivot ? 'pivot' : 'dry')).toLowerCase();
  return IRRIGATION_TYPES[raw] ? raw : 'dry';
}

function pivotConfig(field) {
  const pivot = field.pivot && typeof field.pivot === 'object' ? field.pivot : {};
  const from = (keys, fallback) => pick(pivot, keys, pick(field, keys, fallback));
  return {
    radiusM: Math.max(50, from(['radiusM', 'pivotRadiusM'], PIVOT_DEFAULTS.radiusM)),
    periodMin: Math.max(30, from(['periodMin', 'pivotPeriodMin'], PIVOT_DEFAULTS.periodMin)),
    phaseDeg: from(['phaseDeg', 'pivotPhaseDeg'], PIVOT_DEFAULTS.phaseDeg),
    laneDeg: from(['laneDeg', 'sprayLaneDeg'], PIVOT_DEFAULTS.laneDeg),
    wedgeDeg: Math.min(90, Math.max(4, from(['wedgeDeg', 'blockWedgeDeg'], PIVOT_DEFAULTS.wedgeDeg))),
    runMin: Math.max(1, from(['runMin', 'pumpRunMin'], PIVOT_DEFAULTS.runMin)),
    restMin: Math.max(0, from(['restMin', 'pumpRestMin'], PIVOT_DEFAULTS.restMin)),
    flowLps: Math.max(0, from(['flowLps', 'pivotFlowLps'], PIVOT_DEFAULTS.flowLps)),
  };
}

function angleGapDeg(a, b) {
  const gap = Math.abs(((a - b) % 360 + 360) % 360);
  return gap > 180 ? 360 - gap : gap;
}

// Is the pump in its running part of the run/rest cycle at time t?
function pumpRunning(config, t) {
  const cycleSec = (config.runMin + config.restMin) * 60;
  if (cycleSec <= 0 || config.restMin === 0) return true;
  return ((t % cycleSec) + cycleSec) % cycleSec < config.runMin * 60;
}

// Blocked check with no lookahead, so pivotState can scan forward for
// the clear time without recursing into itself.
function blockedAt(field, t) {
  if (irrigationType(field) !== 'pivot') return false;
  const config = pivotConfig(field);
  if (!pumpRunning(config, t)) return false;
  const cycleSec = (config.runMin + config.restMin) * 60;
  const wholeCycles = Math.floor(t / cycleSec);
  const inCycle = ((t % cycleSec) + cycleSec) % cycleSec;
  const runningSec = wholeCycles * config.runMin * 60 + Math.min(inCycle, config.runMin * 60);
  const angleDeg = (config.phaseDeg + (runningSec / (config.periodMin * 60)) * 360) % 360;
  return angleGapDeg(angleDeg, config.laneDeg) <= config.wedgeDeg;
}

function scanMinutesUntilClear(field, t) {
  if (!blockedAt(field, t)) return 0;
  for (let aheadSec = 30; aheadSec <= 3 * 3600; aheadSec += 30) {
    if (!blockedAt(field, t + aheadSec)) return aheadSec / 60;
  }
  return 180;
}

// Full pivot state at time t. The arm only advances while the pump runs
// (the towers drive off the same cycle), so its angle is a function of
// accumulated running time, not wall time — pausing the pump genuinely
// holds the arm where it is.
export function pivotState(field = {}, t = 0) {
  const type = irrigationType(field);
  const config = pivotConfig(field);
  if (type !== 'pivot') {
    return {
      type,
      label: IRRIGATION_TYPES[type].label,
      hasPivot: false,
      running: false,
      waterOn: type === 'flood' ? floodWaterOn(field, t) : false,
      angleDeg: null,
      radiusM: 0,
      blocked: false,
      minutesUntilClear: 0,
    };
  }

  const cycleSec = (config.runMin + config.restMin) * 60;
  const wholeCycles = Math.floor(t / cycleSec);
  const inCycle = ((t % cycleSec) + cycleSec) % cycleSec;
  const runningSec = wholeCycles * config.runMin * 60 + Math.min(inCycle, config.runMin * 60);
  const angleDeg = (config.phaseDeg + (runningSec / (config.periodMin * 60)) * 360) % 360;
  const running = pumpRunning(config, t);
  const gap = angleGapDeg(angleDeg, config.laneDeg);
  const blocked = running && gap <= config.wedgeDeg;

  return {
    type,
    label: IRRIGATION_TYPES.pivot.label,
    hasPivot: true,
    running,
    waterOn: running,
    angleDeg: Math.round(angleDeg * 10) / 10,
    radiusM: config.radiusM,
    laneDeg: config.laneDeg,
    wedgeDeg: config.wedgeDeg,
    laneGapDeg: Math.round(gap * 10) / 10,
    blocked,
    flowLps: running ? config.flowLps : 0,
    // Share of the circle the arm has watered since dawn, for the board.
    wateredFraction: Math.min(1, runningSec / (config.periodMin * 60)),
    minutesUntilClear: blocked ? scanMinutesUntilClear(field, t) : 0,
  };
}

// Flood bays are watered in long scheduled sets rather than continuously:
// on for the first part of each four-hour block, off while they soak.
function floodWaterOn(field, t) {
  const setMin = pick(field, ['floodSetMin'], 150);
  const blockSec = 4 * 3600;
  const phase = pick(field, ['phaseDeg', 'floodPhaseMin'], 0) * 60;
  const inBlock = (((t + phase) % blockSec) + blockSec) % blockSec;
  return inBlock < setMin * 60;
}

// Is water actually going onto this field right now?
export function waterOnField(field = {}, t = 0) {
  const type = irrigationType(field);
  if (type === 'pivot') return pumpRunning(pivotConfig(field), t);
  if (type === 'flood') return floodWaterOn(field, t);
  if (type === 'drip') return true; // drip lines run all day, below the crop
  return false;
}

// Spraying is blocked when a running pivot arm sits across the spray
// lane: the water curtain strips chemical out of the air and the arm
// itself is a boom-height obstacle. Drip and flood water never blocks.
export function sprayBlockedByPivot(field = {}, t = 0) {
  if (irrigationType(field) !== 'pivot') return false;
  return pivotState(field, t).blocked;
}

// How long until the lane clears, scanning forward in half-minute steps.
// Capped at three hours: past that the honest answer is "not this sortie".
export function minutesUntilClear(field = {}, t = 0) {
  return scanMinutesUntilClear(field, t);
}

// When the arm will next swing into the lane, for briefing warnings
// ("pivot crosses your lane in 22 minutes"). Null if clear for 3 hours.
export function minutesUntilBlocked(field = {}, t = 0) {
  if (irrigationType(field) !== 'pivot') return null;
  if (blockedAt(field, t)) return 0;
  for (let aheadSec = 60; aheadSec <= 3 * 3600; aheadSec += 60) {
    if (blockedAt(field, t + aheadSec)) return aheadSec / 60;
  }
  return null;
}

// Board-ready one-liner for a field at time t.
export function irrigationLabel(field = {}, t = 0) {
  const state = pivotState(field, t);
  if (!state.hasPivot) {
    return state.waterOn ? `${state.label}, water on` : state.label;
  }
  if (state.blocked) return `Pivot across the lane — clear in ${Math.ceil(state.minutesUntilClear)} min`;
  if (!state.running) return 'Pivot resting, lane clear';
  const until = minutesUntilBlocked(field, t);
  return until !== null && until <= 45
    ? `Pivot running, crosses lane in ${Math.round(until)} min`
    : 'Pivot running, lane clear';
}
