// Flight model for a loaded crop duster: throttle, bank and pitch discipline,
// stall that deepens with bank and chemical load, engine heat at full power,
// fuel burn, ground effect on the flare, and wind drift over the ground.
// Pure simulation — no rendering, no input devices. main.js feeds it a stick
// each fixed step and reads the derived dial values back off the state.
//
// input = {
//   throttle: 0..1 target lever position (optional),
//   throttleDelta: lever movement this step if no target is given,
//   pitch: -1..1, positive = nose up / climb,
//   roll: -1..1, positive = bank right,
//   spray: boolean, brake: boolean (ground only),
// }
// env = {
//   windKt, windDirRad (compass direction the wind blows FROM),
//   loadGal (chemical aboard; synced onto the state when provided),
//   refitMods: { power, drag, cooling, fuelBurn, stall } multipliers, 1 = stock,
// }
// stepFlight mutates and returns the state; state.events lists what happened
// this step ('stall', 'stall-recover', 'heat-warning', 'overheat',
// 'touchdown', 'hard-touchdown', 'crash', 'liftoff', 'fuel-empty').

import { CONVERT, FLIGHT, clamp, damp, headingDeg, wrapAngle } from './config.js';

export function createPlaneState(overrides = {}) {
  const state = {
    x: 0, // metres east
    z: 0, // metres north
    altM: 42, // metres above the field plane
    headingRad: 0, // compass: 0 north, PI/2 east
    speedKt: 84,
    throttle: 0.62,
    pitchRad: 0.02,
    bankRad: 0,
    verticalSpeedMs: 0,
    fuelGal: FLIGHT.fuelCapacityGal,
    loadGal: 240, // chemical in the hopper; bends climb and stall
    heat: 0.32, // 0 cold .. 1 redline
    damage: 0, // 0 pristine .. 1 written off
    onGround: false,
    stalled: false,
    sprayOn: false,
    timeS: 0,
    events: [],
    // Derived each step for HUD/dials; seeded so first paint is sane.
    speedMs: 84 * CONVERT.ktToMs,
    groundSpeedKt: 84,
    altFt: 42 * CONVERT.mToFt,
    headingDeg: 0,
    verticalSpeedFpm: 0,
    stallSpeedKt: FLIGHT.stallKtClean,
    gLoad: 1,
    turnRateDegS: 0,
    inGroundEffect: false,
  };
  Object.assign(state, overrides);
  refreshDerived(state, 0, 0);
  return state;
}

// Stall speed right now: bank loads the wing, chemical load loads it more,
// a stall-strip refit (mods.stall < 1) buys margin back.
export function stallSpeedKt(state, refitMods = {}) {
  const bankLoad = 1 / Math.sqrt(Math.max(Math.cos(state.bankRad), 0.35));
  const loadFactor = 1 + state.loadGal * FLIGHT.loadStallPerGal;
  return FLIGHT.stallKtClean * bankLoad * loadFactor * (refitMods.stall ?? 1);
}

// Wind vector in world metres/sec. windDirRad is where it blows FROM, the
// way a windsock report reads: a north wind pushes the plane south.
export function windVectorMs(windKt = 0, windDirRad = 0) {
  const ms = windKt * CONVERT.ktToMs;
  return { east: -Math.sin(windDirRad) * ms, north: -Math.cos(windDirRad) * ms };
}

function refreshDerived(state, windEastMs, windNorthMs) {
  state.speedMs = state.speedKt * CONVERT.ktToMs;
  const groundEast = Math.sin(state.headingRad) * state.speedMs + windEastMs;
  const groundNorth = Math.cos(state.headingRad) * state.speedMs + windNorthMs;
  state.groundSpeedKt = Math.hypot(groundEast, groundNorth) * CONVERT.msToKt;
  state.altFt = state.altM * CONVERT.mToFt;
  state.headingDeg = headingDeg(state.headingRad);
  state.verticalSpeedFpm = state.verticalSpeedMs * CONVERT.mToFt * 60;
  state.gLoad = 1 / Math.max(Math.cos(state.bankRad), 0.35);
}

function updateThrottle(state, input, dt) {
  if (typeof input.throttle === 'number') {
    // The lever moves fast but not instantly; slamming it is a heat decision.
    state.throttle = damp(state.throttle, clamp(input.throttle, 0, 1), 0.12, dt);
  } else if (typeof input.throttleDelta === 'number') {
    state.throttle = clamp(state.throttle + input.throttleDelta, 0, 1);
  }
  if (state.fuelGal <= 0) return 0;
  // An overheated engine is derated by its own protection until it cools.
  const derate = state.heat >= 1 ? 0.55 : state.heat > 0.92 ? 0.8 : 1;
  return state.throttle * derate;
}

function updateAttitude(state, input, dt) {
  const roll = clamp(input.roll ?? 0, -1, 1);
  const pitch = clamp(input.pitch ?? 0, -1, 1);
  // Elevator authority fades as the wing approaches the stall.
  const authority = clamp((state.speedKt - 30) / 45, 0.25, 1);
  const bankTarget = state.onGround ? 0 : roll * FLIGHT.maxBankRad;
  const pitchTarget = pitch >= 0
    ? pitch * FLIGHT.maxPitchRad * authority
    : pitch * -FLIGHT.minPitchRad;
  const bankStep = FLIGHT.bankRateRadS * dt;
  const pitchStep = FLIGHT.pitchRateRadS * dt;
  state.bankRad += clamp(bankTarget - state.bankRad, -bankStep, bankStep);
  state.pitchRad += clamp(pitchTarget - state.pitchRad, -pitchStep, pitchStep);
  if (state.stalled && !state.onGround) {
    // The nose drops on its own; holding back-stick only deepens the sink.
    state.pitchRad = damp(state.pitchRad, -0.16, 0.35, dt);
    state.bankRad = damp(state.bankRad, state.bankRad * 1.15, 0.8, dt);
  }
}

function updateSpeed(state, effectiveThrottle, refitMods, dt) {
  const power = refitMods.power ?? 1;
  const dragScale = refitMods.drag ?? 1;
  const loadDrag = 1 + state.loadGal * 0.00035;
  const thrust = effectiveThrottle * FLIGHT.thrustAccelKtS * power
    * clamp(1 - state.speedKt / (FLIGHT.maxSpeedKt * 1.8), 0.2, 1);
  const drag = (FLIGHT.parasiteKtS + FLIGHT.dragKtS * state.speedKt * state.speedKt)
    * dragScale * loadDrag;
  const gravityTrade = Math.sin(state.pitchRad) * FLIGHT.climbPenaltyKtS;
  let accel = thrust - drag - gravityTrade;
  if (state.onGround) {
    accel -= FLIGHT.rollingFrictionKtS * Math.sign(state.speedKt);
  }
  state.speedKt = clamp(state.speedKt + accel * dt, 0, FLIGHT.maxSpeedKt);
}

function updateHeatAndFuel(state, effectiveThrottle, refitMods, dt) {
  const airflow = clamp(state.speedKt / FLIGHT.cruiseKt, 0.25, 1.3);
  if (effectiveThrottle > FLIGHT.heatThrottleFloor) {
    const excess = (effectiveThrottle - FLIGHT.heatThrottleFloor)
      / (1 - FLIGHT.heatThrottleFloor);
    state.heat += FLIGHT.heatRisePerS * excess * dt;
  }
  state.heat -= FLIGHT.heatCoolPerS * airflow * (refitMods.cooling ?? 1) * dt;
  const wasWarning = state.heat > 0.88;
  state.heat = clamp(state.heat, 0, 1.08);
  if (!wasWarning && state.heat > 0.88 && state.heat < 1) state.events.push('heat-warning');
  if (state.heat >= 1) {
    state.events.push('overheat');
    state.damage = clamp(state.damage + 0.004 * dt, 0, 1);
  }
  const burn = (FLIGHT.fuelBurnIdleGalS
    + (FLIGHT.fuelBurnFullGalS - FLIGHT.fuelBurnIdleGalS) * effectiveThrottle ** 1.5)
    * (refitMods.fuelBurn ?? 1);
  const hadFuel = state.fuelGal > 0;
  state.fuelGal = Math.max(0, state.fuelGal - burn * dt);
  if (hadFuel && state.fuelGal <= 0) state.events.push('fuel-empty');
}

function updateVertical(state, dt) {
  const loadClimb = 1 - state.loadGal * FLIGHT.loadClimbPerGal;
  let climbMs = state.speedMs * Math.sin(state.pitchRad) * Math.max(loadClimb, 0.45);
  // Below best-climb speed the wing settles even nose-high: the mush.
  const mushKt = state.stallSpeedKt * 1.25;
  if (state.speedKt < mushKt && !state.onGround) {
    climbMs -= (mushKt - state.speedKt) * 0.055;
  }
  if (state.stalled && !state.onGround) climbMs = Math.min(climbMs, -4.5);
  // Ground effect: the cushion that lets a heavy duster float the last metres
  // of a spray pass — and balloon if the flare is greedy.
  state.inGroundEffect = state.altM < FLIGHT.groundEffectM && !state.onGround;
  if (state.inGroundEffect && climbMs < 0) {
    const cushion = 1 - state.altM / FLIGHT.groundEffectM;
    climbMs *= 1 - FLIGHT.groundEffectLift * cushion
      * clamp(state.speedKt / FLIGHT.sprayKt, 0, 1);
  }
  state.verticalSpeedMs = damp(state.verticalSpeedMs, climbMs, 0.28, dt);
  state.altM += state.verticalSpeedMs * dt;
}

function resolveGround(state, input) {
  if (state.altM > 0) {
    if (state.onGround && state.speedKt > state.stallSpeedKt * 1.05
      && state.pitchRad > 0.05) {
      state.onGround = false;
      state.events.push('liftoff');
    }
    return;
  }
  const sinkMs = -state.verticalSpeedMs;
  state.altM = 0;
  if (!state.onGround) {
    if (sinkMs > FLIGHT.crashTouchdownMs || Math.abs(state.bankRad) > 0.5) {
      state.damage = clamp(state.damage + 0.55, 0, 1);
      state.events.push('crash');
    } else if (sinkMs > FLIGHT.hardTouchdownMs) {
      state.damage = clamp(state.damage + 0.16, 0, 1);
      state.events.push('hard-touchdown');
    } else {
      state.events.push('touchdown');
    }
    state.touchdownSinkMs = sinkMs;
    state.touchdownSpeedKt = state.speedKt;
  }
  state.onGround = true;
  state.verticalSpeedMs = Math.max(state.verticalSpeedMs, 0);
  state.pitchRad = damp(state.pitchRad, 0.01, 0.2, 1 / 60);
  if (input.brake) {
    state.speedKt = Math.max(0, state.speedKt - FLIGHT.brakeKtS / 60);
  }
  // Rolling fast with the nose up lifts off again on the next step.
  if (state.speedKt > state.stallSpeedKt * 1.08 && state.pitchRad > 0.06) {
    state.altM = 0.4;
  }
}

export function stepFlight(state, input = {}, dt = 1 / 60, env = {}) {
  const step = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, 0.05);
  const refitMods = env.refitMods ?? {};
  if (typeof env.loadGal === 'number') state.loadGal = Math.max(0, env.loadGal);
  state.events = [];
  state.timeS += step;
  state.sprayOn = Boolean(input.spray) && !state.onGround && state.loadGal > 0;

  const effectiveThrottle = updateThrottle(state, input, step);
  state.effectiveThrottle = effectiveThrottle;
  state.stallSpeedKt = stallSpeedKt(state, refitMods);
  const wasStalled = state.stalled;
  state.stalled = !state.onGround && state.speedKt < state.stallSpeedKt;
  if (state.stalled && !wasStalled) state.events.push('stall');
  if (!state.stalled && wasStalled) state.events.push('stall-recover');

  updateAttitude(state, input, step);
  updateSpeed(state, effectiveThrottle, refitMods, step);
  updateHeatAndFuel(state, effectiveThrottle, refitMods, step);

  // Coordinated turn: heading rate from bank, capped so a slow steep turn
  // over the headland stays flyable instead of spinning the world.
  const turnRate = state.onGround
    ? clamp((input.roll ?? 0), -1, 1) * 0.22 * clamp(state.speedKt / 30, 0, 1)
    : clamp(9.81 * Math.tan(state.bankRad) / Math.max(state.speedMs, 18), -0.85, 0.85);
  state.turnRateDegS = turnRate * CONVERT.radToDeg;
  state.headingRad = wrapAngle(state.headingRad + turnRate * step);

  refreshDerived(state, 0, 0);
  updateVertical(state, step);
  resolveGround(state, input);

  const wind = windVectorMs(env.windKt ?? 0, env.windDirRad ?? 0);
  state.x += (Math.sin(state.headingRad) * state.speedMs + wind.east) * step;
  state.z += (Math.cos(state.headingRad) * state.speedMs + wind.north) * step;
  state.stallSpeedKt = stallSpeedKt(state, refitMods);
  refreshDerived(state, wind.east, wind.north);
  return state;
}

// Spray drift readout for the HUD and scoring: how far sideways the plume
// lands from the boom line, given wind across the track and release height.
// Positive = drifts to the right of the flight path.
export function sprayDriftM(state, env = {}) {
  const wind = windVectorMs(env.windKt ?? 0, env.windDirRad ?? 0);
  const rightEast = Math.cos(state.headingRad);
  const rightNorth = -Math.sin(state.headingRad);
  const crossMs = wind.east * rightEast + wind.north * rightNorth;
  const fallS = Math.sqrt(Math.max(state.altM, 0) / 4.9); // droplets, dragged
  return crossMs * fallS * 1.6;
}
