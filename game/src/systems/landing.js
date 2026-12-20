// landing.js — touchdown grading, PAPI-style strip lights, approach score.
// The dirt strip is where a contract is won or bent: sink rate and speed
// decide damage, centreline and bank decide the grade. No imports.
//
// touchdownVerdict({ sinkFpm, speedKt, centrelineM, bankDeg, gearDown })
//   -> { grade, label, score, damage01, safe, goAround, reasons[] }
// stripLightsState(plane, strip)
//   plane { altFt, distM, speedKt, headingDeg, centrelineM }
//   strip { headingDeg, elevationFt, glideDeg, lengthM }
//   -> { lights:[{color,on} x4], state, label, onGlide, deviationDeg, ... }
// approachScore(samples)  samples: [{ altFt, distM, speedKt, centrelineM,
//   bankDeg, sinkFpm }] -> { score, grade, stable01, ... }

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v) => clamp(num(v), 0, 1);

export const TOUCHDOWN = {
  greaserSinkFpm: 120,   // at or under: nobody feels it
  firmSinkFpm: 320,      // honest arrival on dirt
  hardSinkFpm: 560,      // gear and spine complain
  bentSinkFpm: 850,      // airframe damage territory
  targetSpeedKt: 62,     // over the fence, hopper near empty
  fastSpeedKt: 84,
  stripHalfWidthM: 14,   // dirt strip half-width
};

export function touchdownVerdict(input = {}) {
  const sink = Math.abs(num(input.sinkFpm));
  const speed = num(input.speedKt, TOUCHDOWN.targetSpeedKt);
  const centre = Math.abs(num(input.centrelineM));
  const bank = Math.abs(num(input.bankDeg));
  const gearDown = input.gearDown !== false;
  const reasons = [];
  let score = 100;
  let damage01 = 0;

  // Sink rate is the spine of the grade.
  if (sink <= TOUCHDOWN.greaserSinkFpm) reasons.push('greased it on');
  else if (sink <= TOUCHDOWN.firmSinkFpm) { score -= 12; reasons.push('firm arrival'); }
  else if (sink <= TOUCHDOWN.hardSinkFpm) { score -= 34; damage01 += 0.18; reasons.push('hard touchdown'); }
  else if (sink <= TOUCHDOWN.bentSinkFpm) { score -= 58; damage01 += 0.45; reasons.push('dropped it in'); }
  else { score -= 82; damage01 += 0.8; reasons.push('arrived like a fence post'); }

  // Speed: fast floats long and eats strip; slow risks the stall drop.
  const speedErr = speed - TOUCHDOWN.targetSpeedKt;
  if (speedErr > 22) { score -= 26; reasons.push('way fast over the fence'); }
  else if (speedErr > 10) { score -= 13; reasons.push('fast — floated long'); }
  else if (speedErr < -14) { score -= 22; damage01 += 0.12; reasons.push('slow — dropped the last feet'); }
  else if (Math.abs(speedErr) <= 5) reasons.push('on speed');

  // Centreline: the strip is narrow and the ditches are honest.
  if (centre > TOUCHDOWN.stripHalfWidthM) {
    score -= 40; damage01 += 0.35; reasons.push('off the strip in the rough');
  } else if (centre > 8) { score -= 16; reasons.push('near the edge markers'); }
  else if (centre <= 3) reasons.push('on the centreline');

  // Bank at touchdown loads one gear leg.
  if (bank > 14) { score -= 24; damage01 += 0.22; reasons.push('wing down at touchdown'); }
  else if (bank > 7) { score -= 10; reasons.push('a little bank on'); }

  if (!gearDown) {
    score = Math.min(score, 18);
    damage01 = Math.max(damage01, 0.65);
    reasons.push('gear up — belly on the dirt');
  }

  score = Math.round(clamp(score, 0, 100));
  damage01 = clamp01(damage01);
  const grade = score >= 92 ? 'S' : score >= 80 ? 'A' : score >= 62 ? 'B' : score >= 42 ? 'C' : 'D';
  const label = {
    S: 'GREASER', A: 'SMOOTH', B: 'FIRM BUT FINE', C: 'ROUGH ARRIVAL', D: 'BENT METAL',
  }[grade];
  return {
    grade, label, score, damage01,
    safe: damage01 < 0.3 && gearDown,
    goAround: !gearDown || sink > TOUCHDOWN.bentSinkFpm || centre > TOUCHDOWN.stripHalfWidthM * 1.6,
    reasons,
    sinkFpm: sink, speedKt: speed, centrelineM: centre, bankDeg: bank, gearDown,
  };
}

// PAPI-style: four lamps beside the threshold. Two white / two red is on
// the glide; more white = high, more red = low. Angles, not altitude
// alone, so it reads correctly all the way down final.
export function stripLightsState(plane = {}, strip = {}) {
  const altFt = num(plane.altFt);
  const distM = Math.max(1, num(plane.distM, 800));
  const elevFt = num(strip.elevationFt);
  const glideDeg = num(strip.glideDeg, 3.2);
  const heightM = Math.max(0, (altFt - elevFt) * 0.3048);
  const angleDeg = Math.atan2(heightM, distM) * 180 / Math.PI;
  const deviationDeg = angleDeg - glideDeg;

  // Each lamp flips at its own angle offset, like real PAPI units.
  const thresholds = [-0.55, -0.18, 0.18, 0.55]; // whites left, reds right
  const lights = thresholds.map((t) => ({
    color: deviationDeg >= t ? 'white' : 'red',
    on: true,
  }));
  const whites = lights.filter((l) => l.color === 'white').length;
  const state = whites === 4 ? 'high' : whites === 3 ? 'slightly-high'
    : whites === 2 ? 'on-glide' : whites === 1 ? 'slightly-low' : 'low';
  const label = {
    high: 'TOO HIGH — 4 WHITE', 'slightly-high': 'SLIGHTLY HIGH — 3 WHITE',
    'on-glide': 'ON GLIDE — 2 WHITE 2 RED', 'slightly-low': 'SLIGHTLY LOW — 3 RED',
    low: 'TOO LOW — 4 RED',
  }[state];

  const headingErr = ((num(plane.headingDeg) - num(strip.headingDeg) + 540) % 360) - 180;
  const centrelineM = num(plane.centrelineM ?? plane.offsetM);
  return {
    lights, whites, reds: 4 - whites, state, label,
    onGlide: state === 'on-glide',
    angleDeg: Math.round(angleDeg * 100) / 100,
    deviationDeg: Math.round(deviationDeg * 100) / 100,
    glideDeg, distM, heightM: Math.round(heightM),
    headingErrDeg: Math.round(headingErr),
    centrelineM,
    linedUp: Math.abs(headingErr) <= 12 && Math.abs(centrelineM) <= TOUCHDOWN.stripHalfWidthM,
    speedKt: num(plane.speedKt),
    // Rough seconds to threshold at current speed, for callouts.
    secondsToThreshold: num(plane.speedKt) > 5
      ? Math.round(distM / (num(plane.speedKt) * 0.5144)) : null,
  };
}

// Score a whole final approach from recorder samples. Stability (small
// corrections, on speed, on centreline) beats a heroic save at the fence.
export function approachScore(samples = []) {
  const list = Array.isArray(samples) ? samples.filter(Boolean) : [];
  if (!list.length) {
    return { score: 0, grade: '—', stable01: 0, samples: 0, label: 'NO APPROACH RECORDED' };
  }
  let penalty = 0, stable = 0, worstSink = 0, worstCentre = 0;
  let speedErrSum = 0, glideErrSum = 0;
  for (const s of list) {
    const sink = Math.abs(num(s.sinkFpm));
    const centre = Math.abs(num(s.centrelineM));
    const bank = Math.abs(num(s.bankDeg));
    const speedErr = Math.abs(num(s.speedKt, TOUCHDOWN.targetSpeedKt) - TOUCHDOWN.targetSpeedKt);
    worstSink = Math.max(worstSink, sink);
    worstCentre = Math.max(worstCentre, centre);
    speedErrSum += speedErr;
    if (s.distM != null && s.altFt != null) {
      const expectedFt = num(s.distM) * Math.tan(3.2 * Math.PI / 180) / 0.3048;
      glideErrSum += Math.abs(num(s.altFt) - expectedFt);
    }
    let p = 0;
    if (sink > 650) p += 14; else if (sink > 480) p += 7;
    if (centre > 14) p += 12; else if (centre > 8) p += 5;
    if (bank > 18) p += 8; else if (bank > 10) p += 3;
    if (speedErr > 18) p += 9; else if (speedErr > 10) p += 4;
    penalty += p;
    if (p === 0) stable++;
  }
  const meanPenalty = penalty / list.length;
  const stable01 = stable / list.length;
  const score = Math.round(clamp(100 - meanPenalty * 6 - (1 - stable01) * 22, 0, 100));
  const grade = score >= 92 ? 'S' : score >= 80 ? 'A' : score >= 62 ? 'B' : score >= 42 ? 'C' : 'D';
  return {
    score, grade, stable01: Math.round(stable01 * 100) / 100,
    samples: list.length,
    label: grade === 'S' ? 'RAILS' : grade === 'A' ? 'STEADY FINAL'
      : grade === 'B' ? 'WORKABLE FINAL' : grade === 'C' ? 'CHASED IT DOWN' : 'GO AROUND NEXT TIME',
    worstSinkFpm: Math.round(worstSink),
    worstCentrelineM: Math.round(worstCentre * 10) / 10,
    meanSpeedErrKt: Math.round((speedErrSum / list.length) * 10) / 10,
    meanGlideErrFt: Math.round(glideErrSum / list.length),
  };
}
