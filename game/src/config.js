// THE LONG FURROW — shared tuning, palette and unit helpers.
// World convention used by every module in src/:
//   x = metres east, z = metres north, y / altM = metres above the field plane.
//   headingRad is a compass heading in radians: 0 = north (+z), PI/2 = east (+x),
//   increasing clockwise seen from above. HUD code converts to knots/feet/degrees.

export const VIEW = {
  width: 1280,
  height: 800,
  fovRad: 1.12, // horizontal field of view of the chase camera
  horizonRatio: 0.42, // where level flight puts the horizon, fraction of height
  nearM: 6, // camera-space clipping plane for ground polygons
  farM: 5200, // terrain draw distance; fields fade into haze before this
  chaseBackM: 34, // camera sits this far behind the duster
  chaseUpM: 11, // ...and this far above it, looking down the furrow
  lookAheadM: 160, // aim point ahead of the plane the camera pitches toward
};

export const PALETTE = {
  skyTop: '#2e7fc2',
  skyMid: '#79b8dd',
  skyHorizon: '#dcefe8',
  skyDuskTop: '#33456e',
  skyDuskMid: '#b4626a',
  skyDuskHorizon: '#f2a65a',
  sun: '#fff3c4',
  cloud: '#ffffff',
  haze: '#cfe4dd',
  wheat: '#e3b341',
  wheatDark: '#c9962e',
  alfalfa: '#5d9c46',
  alfalfaDark: '#477a35',
  umber: '#7a4a2b',
  umberDark: '#5f3820',
  irrigationTeal: '#2f8f83',
  irrigationTealDark: '#227066',
  fallow: '#b98d5a',
  fallowDark: '#9c7346',
  hedgerow: '#3c5f2e',
  road: '#8d8578',
  roadLine: '#e8e2d2',
  dirtStrip: '#a9805a',
  dirtStripEdge: '#7d5c3d',
  stripMarking: '#f4ecd8',
  stripLight: '#ffd76a',
  papiRed: '#e5483c',
  papiWhite: '#fff6e0',
  elevatorWall: '#c9c2b4',
  elevatorRoof: '#8a4b38',
  elevatorShade: '#9d968a',
  silo: '#d8d5cc',
  siloShade: '#a9a69c',
  gateActive: '#37e08b',
  gateNext: '#ffd23e',
  gateDone: '#7fb7a5',
  gateLocked: '#9fb4ad',
  dusterYellow: '#f7b500',
  dusterYellowDark: '#d98e00',
  dusterYellowLight: '#ffd23e',
  dusterStripe: '#1d4e6b',
  canopy: '#9fd4e8',
  canopyShade: '#4a7d99',
  tyre: '#26221f',
  boomMetal: '#5a6068',
  sprayMist: '#dff5ee',
  dust: '#c9a877',
  smoke: '#4c4c4c',
  panel: '#22262b',
  panelEdge: '#3a4048',
  dialFace: '#f2ecd9',
  dialInk: '#23272c',
  dialNeedle: '#c93a2e',
  dialArcGreen: '#3f9e57',
  dialArcAmber: '#e0a11c',
  dialArcRed: '#c93a2e',
  lampRed: '#ff4b3e',
  lampAmber: '#ffb02e',
  lampGreen: '#43e08a',
  lampOff: '#4a5058',
  ink: '#1d232a',
  paper: '#f7f1de',
};

export const FONT = {
  display: '"Arial Black", "Helvetica Neue", Arial, sans-serif',
  body: '"Helvetica Neue", Arial, sans-serif',
  mono: '"SF Mono", Consolas, "Liberation Mono", monospace',
};

// Flight tuning for a loaded agricultural duster: slow, draggy, honest.
// Speeds in knots, altitudes in metres internally (feet only on the dials).
export const FLIGHT = {
  stallKtClean: 47, // wings-level stall, empty hopper
  maxBankRad: 0.96, // 55 degrees; beyond this the spray pattern is useless anyway
  maxPitchRad: 0.42, // 24 degrees nose up at full elevator
  minPitchRad: -0.34,
  bankRateRadS: 1.9, // how fast the airframe rolls toward the stick
  pitchRateRadS: 1.35,
  thrustAccelKtS: 20, // full-throttle acceleration at spray speed, empty
  dragKtS: 0.00095, // quadratic drag term: drag = dragKtS * speedKt^2
  parasiteKtS: 1.1, // flat drag from boom, gear and struts
  climbPenaltyKtS: 19.1, // g in knots/sec: speed traded for height via sin(pitch)
  maxSpeedKt: 118,
  cruiseKt: 92,
  sprayKt: 78,
  heatRisePerS: 0.055, // cylinder-head heat above 85% throttle
  heatCoolPerS: 0.045, // cooling at cruise airflow, scaled by speed
  heatThrottleFloor: 0.85,
  fuelBurnIdleGalS: 0.0016,
  fuelBurnFullGalS: 0.0095, // ~34 gal/h at full power, radial-engine thirst
  fuelCapacityGal: 46,
  hopperCapacityGal: 400,
  loadStallPerGal: 0.00042, // each gallon aboard raises stall speed this fraction
  loadClimbPerGal: 0.0011, // ...and steals this fraction of climb
  groundEffectM: 13, // roughly one wingspan: float lives below this
  groundEffectLift: 0.32, // sink reduction inside ground effect at spray speed
  hardTouchdownMs: 3.4, // sink rate that bends gear
  crashTouchdownMs: 6.5,
  rollingFrictionKtS: 4.2,
  brakeKtS: 9.5,
};

export const WORLD = {
  fieldSizeM: 400, // one patchwork cell; the board geometry of the whole game
  roadEveryCells: 4, // gravel section roads on every fourth grid line
  roadWidthM: 11,
  stripLengthM: 720,
  stripWidthM: 30,
  gateRadiusM: 26, // spray gate rings are generous; the swath is the hard part
  elevatorEveryCells: 5, // grain elevator clusters near some section corners
  pivotChance: 0.3, // share of cells carrying a centre-pivot circle
};

export const CONVERT = {
  ktToMs: 0.514444,
  msToKt: 1.94384,
  mToFt: 3.28084,
  ftToM: 0.3048,
  radToDeg: 180 / Math.PI,
  degToRad: Math.PI / 180,
};

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Frame-rate independent approach: returns a moved toward b with time constant tau.
export function damp(a, b, tau, dt) {
  return lerp(a, b, 1 - Math.exp(-dt / Math.max(tau, 0.0001)));
}

export function wrapAngle(rad) {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a, b, t) {
  return a + wrapAngle(b - a) * t;
}

export function dampAngle(a, b, tau, dt) {
  return lerpAngle(a, b, 1 - Math.exp(-dt / Math.max(tau, 0.0001)));
}

export function headingDeg(headingRad) {
  const deg = (headingRad * CONVERT.radToDeg) % 360;
  return deg < 0 ? deg + 360 : deg;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Deterministic 0..1 hash of a field cell, so the patchwork is the same
// every visit and every screenshot without storing a map.
export function hashCell(cellX, cellZ, salt = 0) {
  let h = Math.imul(cellX, 374761393) ^ Math.imul(cellZ, 668265263)
    ^ Math.imul(salt + 1, 974711);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Blend two colours (#rrggbb or rgb(r,g,b)); t=0 gives a, t=1 gives b.
// Used for dusk shifts and distance haze so terrain code never hand-mixes.
function parseColour(colour) {
  if (colour.startsWith('#')) {
    const packed = parseInt(colour.slice(1), 16);
    return [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255];
  }
  return colour.match(/\d+/g).slice(0, 3).map(Number);
}

export function mixColour(a, b, t) {
  const ca = parseColour(a);
  const cb = parseColour(b);
  const r = Math.round(lerp(ca[0], cb[0], t));
  const g = Math.round(lerp(ca[1], cb[1], t));
  const bl = Math.round(lerp(ca[2], cb[2], t));
  return `rgb(${r},${g},${bl})`;
}
