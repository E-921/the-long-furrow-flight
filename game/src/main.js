// main.js — The Long Furrow: boot, screens, sortie loop, settlement.
// Board -> brief -> fly three spray passes -> land -> graded logbook.
// Every system module is wired in here: flight model, spray swath, drift,
// weather, forecast, irrigation, scoring, economy, divert, refits, feats,
// checkride, ranks, crew, prices, maintenance, audio, music, radio,
// recorder, ghost, persistence, settings, tutorial, landing, fuel.

import { PALETTE, clamp } from './config.js';
import { createInput, boardNavigation, KEY_BINDINGS } from './input.js';
import { shotFromUrl, poseForShot } from './shots.js';
import { createPlaneState, stepFlight, sprayDriftM } from './flight-model.js';
import { createCamera, snapCameraToPlane, updateCamera } from './camera.js';
import { drawPatchworkFields, defaultStrip, defaultGates } from './render-terrain.js';
import { drawCropDuster, drawPlaneShadow, drawInstrumentPanel } from './render-plane.js';
import { createParticleSystem, emitSpray, emitDust, emitSmoke, stepParticles, drawParticles } from './particles.js';
import { CONTRACTS, contractById, totalPasses } from './data/contracts.js';
import { FIELDS, fieldById } from './data/fields.js';
import { CROPS, cropById } from './data/crops.js';
import { PESTS, pestsForCrop, worstPestForCrop } from './data/pests.js';
import { CHEMICALS, chemicalById, gallonsFor, chemicalsForPest } from './data/chemicals.js';
import { FRONTS, frontById, rollWeather } from './data/fronts.js';
import { createSwathTracker, recordSpraySecond, coveragePercent, wastedGallons, swathSummary } from './systems/spray-swath.js';
import { plumeOffsetM, driftVerdict, compensationOffsetM, crabAngleDeg } from './systems/drift-model.js';
import { createWeather, stepWeather, gustAt, lightRemaining, weatherSummary } from './systems/weather-fronts.js';
import { forecastFor, bestWindow, forecastVerdict } from './systems/forecast.js';
import { pivotState, waterOnField, sprayBlockedByPivot, irrigationLabel } from './systems/irrigation.js';
import { gradeSortie, landingGrade } from './systems/scoring.js';
import { settleContract, repairCostBushels, fuelCostBushels } from './systems/economy.js';
import { divertOffer, acceptDivert, declineDivert } from './systems/divert-offer.js';
import { REFITS, refitById, combinedMods, canAfford } from './systems/refits.js';
import { FEATS, earnedFeats, featFraction } from './systems/feats.js';
import { LESSONS, nextLesson, passedLessons } from './systems/checkride.js';
import { RANKS, rankFor, nextRank, rankLine } from './systems/season-ranks.js';
import { CREW, crewLine } from './systems/crew.js';
import { priceTable, priceTrend, bestPayingCrop, payMultiplier } from './systems/market-prices.js';
import { createAirframe, applyWear, repairQuote, applyRepairs, airworthiness } from './systems/maintenance.js';
import { gradeSeal, logbookEntry, seasonSummary } from './systems/logbook-grades.js';
import { createAudioEngine } from './systems/audio-engine.js';
import { createMusicPlayer } from './systems/generative-music.js';
import { RADIO_SCRIPTS, pickRadioCall, formatRadioCall, radioContextForState } from './systems/radio-calls.js';
import { createRecorder, recordSample, traceStats, drawTraceChart } from './systems/flight-recorder.js';
import { saveGhost, ghostFor, ghostDelta } from './systems/ghost-trace.js';
import { loadSave, writeSave, defaultSave, recordContractResult, bestGradeOf } from './systems/persistence.js';
import { DEFAULT_SETTINGS, SETTING_ROWS, loadSettings, saveSettings, applySettings } from './systems/settings.js';
import { TUTORIAL_STEPS, tutorialProgress, drawTutorialCard } from './systems/tutorial.js';
import { touchdownVerdict, stripLightsState, approachScore } from './systems/landing.js';
import { fuelBurnGalPerHour, enduranceMinutes, drawFuelGauge } from './systems/fuel-gauge.js';
import { drawHud, drawGateCallout } from './ui/hud.js';
import { drawContractBoard } from './ui/contract-board.js';
import { drawLogbook } from './ui/logbook-screen.js';
import { drawBrief, driftAdvice } from './ui/brief-screen.js';
import { drawFieldChart } from './ui/field-chart.js';
import { drawPauseHelp, CONTROLS } from './ui/pause-help.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const shot = shotFromUrl(window.location.search);
const input = createInput(canvas);

function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry(shot ? shot.seed * 7919 : 20261220);

const save = loadSave() || defaultSave();
if (!Array.isArray(save.logbook)) save.logbook = [];
if (!Array.isArray(save.feats)) save.feats = [];
if (!Array.isArray(save.refitsOwned)) save.refitsOwned = [];
if (typeof save.bushels !== 'number') save.bushels = 180;
if (!save.ghosts) save.ghosts = {};
const settings = { ...DEFAULT_SETTINGS, ...loadSettings() };
const audio = createAudioEngine();
const music = createMusicPlayer(() => audio);
const airframe = createAirframe();
const particles = createParticleSystem(1400);
const camera = createCamera();

const game = {
  screen: 'board',
  paused: false,
  chartOpen: false,
  contractIndex: 5,
  refitIndex: 3,
  day: 1,
  timeS: 0,
  radioLine: '',
  radioUntil: 0,
  callout: '',
  calloutSub: '',
  calloutUntil: 0,
  lastResult: null,
  tutorialDone: [],
  lessonDone: [],
  prices: priceTable(7, 1),
};

let sortie = null;

function contract() { return CONTRACTS[game.contractIndex % CONTRACTS.length]; }
function fieldOf(c) { return fieldById(c.fieldId) || FIELDS[0]; }
function frontOf(c) { return frontById(c.frontId) || FRONTS[0]; }
function chemicalOf(c) {
  const pest = worstPestForCrop ? worstPestForCrop(c.crop) : null;
  if (pest && pest.counterChemicalId) return chemicalById(pest.counterChemicalId) || CHEMICALS[0];
  const list = chemicalsForPest && pest ? chemicalsForPest(pest.id) : [];
  return list[0] || CHEMICALS[0];
}
function contractsDone() {
  const done = new Set(save.logbook.map((e) => e.contractId || e.contract));
  return done.size;
}
function passesDoneTotal() {
  return save.logbook.reduce((sum, e) => sum + (e.passesDone || 3), 0);
}
function announce(text) { if (statusEl) statusEl.textContent = text; }
function sayRadio(context) {
  const call = pickRadioCall(context || 'ground', rng);
  game.radioLine = formatRadioCall(call);
  game.radioUntil = game.timeS + 7;
  if (audio.radioSquawk) audio.radioSquawk();
}
function callout(text, sub, seconds = 3.2) {
  game.callout = text;
  game.calloutSub = sub || '';
  game.calloutUntil = game.timeS + seconds;
}

function startSortie(pose) {
  const c = contract();
  const field = fieldOf(c);
  const front = frontOf(c);
  const chemical = chemicalOf(c);
  const rolled = rollWeather(front, rng);
  const weather = createWeather(front, (shot ? shot.seed : game.day * 31 + game.contractIndex));
  const mods = combinedMods(save.refitsOwned);
  const plane = createPlaneState({
    x: 0, z: -900, altM: 36, headingRad: Math.PI * 1.5,
    speedKt: 96, throttle: 0.74,
    loadGal: Math.round(gallonsFor(c, chemical)),
    fuelGal: 52,
  });
  if (pose && pose.plane) {
    plane.speedKt = pose.plane.speedKt;
    plane.altM = pose.plane.altFt * 0.3048;
    plane.headingRad = pose.plane.headingDeg * Math.PI / 180;
    plane.bankRad = pose.plane.bankDeg * Math.PI / 180;
    plane.pitchRad = pose.plane.pitchDeg * Math.PI / 180;
    plane.throttle = pose.plane.throttle;
    plane.fuelGal = pose.plane.fuelGal;
    plane.heat = pose.plane.heat01;
    plane.sprayOn = pose.plane.sprayOn;
    plane.altFt = pose.plane.altFt;
    plane.headingDeg = pose.plane.headingDeg;
  }
  sortie = {
    contract: c, field, front, chemical, weather, rolled, mods, plane,
    tracker: createSwathTracker(c),
    recorder: createRecorder(),
    passIndex: pose ? pose.passIndex : 0,
    passesDone: pose ? pose.passesDone : 0,
    coverage: pose ? pose.coverage : 0,
    acresDone: pose ? pose.acresDone : 0,
    gallonsLeft: pose ? pose.gallonsLeft : Math.round(gallonsFor(c, chemical)),
    windKt: pose ? pose.windKt : (rolled.windKt || 8),
    windDirDeg: pose ? pose.windDirDeg : (rolled.windDirDeg || 240),
    light01: pose ? pose.light01 : 0.86,
    score: pose ? pose.score : 0,
    driftScore: 0.9,
    spraySeconds: 0,
    gateTimer: 0,
    landing: Boolean(pose && pose.landing),
    approachSamples: [],
    divert: null,
    divertAnswered: false,
    stalls: 0,
    startedAt: game.timeS,
    forecastRows: forecastFor(c, front, 7),
  };
  snapCameraToPlane(camera, plane);
  game.screen = 'fly';
  if (pose && pose.callout) callout(pose.callout, pose.calloutSub, 999);
  announce(`${c.name}: three spray passes over ${field.name}, then land on the dirt strip.`);
  return sortie;
}

function finishSortie(landing) {
  const c = sortie.contract;
  const coverage = Math.max(sortie.coverage, coveragePercent(sortie.tracker) / 100);
  const approach = approachScore(sortie.approachSamples.length ? sortie.approachSamples : [
    { altFt: 120, distM: 700, speedKt: 82, centrelineM: 3, bankDeg: 2, sinkFpm: -420 },
  ]);
  const graded = gradeSortie({
    coverage, driftScore: sortie.driftScore, landingScore: landing.score / 100,
    fuelLeft: sortie.plane.fuelGal, damage: sortie.plane.damage || 0,
    passesDone: sortie.passesDone, passesTotal: 3,
    timeLeft: lightRemaining(sortie.weather),
  });
  const prices = game.prices;
  const settled = settleContract(c, {
    coverage, grade: graded.grade, acresDone: sortie.acresDone,
    gallonsUsed: Math.max(0, gallonsFor(c, sortie.chemical) - sortie.gallonsLeft),
    damage: sortie.plane.damage || 0, diverted: sortie.divertAnswered && sortie.divert?.accepted,
  }, prices);
  const entry = logbookEntry(c, {
    grade: graded.grade, score: graded.total, coverage,
    driftScore: sortie.driftScore, landingScore: landing.score / 100,
    acres: Math.round(sortie.acresDone), bushels: Math.round(settled.netBushels),
    passesDone: sortie.passesDone, breakdown: graded.breakdown,
  }, `Day ${game.day}`);
  entry.contractId = c.id;
  entry.contractName = c.name;
  save.logbook.unshift(entry);
  save.bushels += Math.round(settled.netBushels);
  applyWear(airframe, {
    minutes: Math.max(4, (game.timeS - sortie.startedAt) / 10),
    landingScore: landing.score, passesDone: sortie.passesDone, stalls: sortie.stalls,
  });
  const ghostResult = saveGhost(sortie.recorder, c.id, save, { coverage, score: graded.total });
  const stateForFeats = {
    coverage: coverage * 100, bestCoverage: coverage * 100, grade: graded.grade,
    bestGrade: graded.grade, contractsDone: contractsDone(), passesDone: passesDoneTotal(),
    driftScore: sortie.driftScore * 100, landingScore: landing.score,
    bushels: save.bushels, bushelsEarned: save.bushels,
    sGrades: save.logbook.filter((e) => e.grade === 'S').length,
    aGrades: save.logbook.filter((e) => e.grade === 'A').length,
    refitsOwned: save.refitsOwned.length, acresDone: sortie.acresDone,
    diverts: sortie.divertAnswered ? 1 : 0, cleanStreak: graded.grade === 'S' ? 1 : 0,
  };
  const newFeats = earnedFeats(stateForFeats, save.feats);
  for (const feat of newFeats) save.feats.push(feat.id || feat);
  game.lessonDone = passedLessons(stateForFeats).map((l) => l.id || l);
  recordContractResult(save, { contractId: c.id, grade: graded.grade, score: graded.total, bushels: Math.round(settled.netBushels) });
  writeSave(save);
  game.lastResult = {
    entry, graded, settled, landing, approach, ghostResult,
    newFeats, coverage, recorder: sortie.recorder,
    ghost: ghostFor(c.id, save),
  };
  game.screen = 'logbook';
  audio.chime && audio.chime(graded.grade === 'S' ? 'contract' : 'land');
  announce(`${c.name} graded ${graded.grade}, ${graded.total} points, ${Math.round(settled.netBushels)} bushels.`);
}

function updateFly(dt) {
  const p = sortie.plane;
  const c = sortie.contract;
  stepWeather(sortie.weather, dt);
  const gust = gustAt(sortie.weather, game.timeS);
  const windKt = sortie.windKt + Math.max(0, gust - sortie.windKt) * 0.35;
  stepFlight(p, {
    roll: input.bank, pitch: input.pitch,
    throttleDelta: input.throttleDelta * dt * 0.55,
    spray: input.spray,
  }, dt, {
    windKt, windDirRad: sortie.windDirDeg * Math.PI / 180,
    loadGal: sortie.gallonsLeft, refitMods: sortie.mods,
  });
  p.sprayOn = input.spray && sortie.gallonsLeft > 0 && !sortie.landing;
  if (p.events && p.events.includes('stall')) { sortie.stalls += 1; audio.chime && audio.chime('stall'); }
  updateCamera(camera, p, dt);

  const overField = p.altFt < 260;
  const blocked = sprayBlockedByPivot(sortie.field, game.timeS);
  if (p.sprayOn) {
    sortie.spraySeconds += dt;
    sortie.gallonsLeft = Math.max(0, sortie.gallonsLeft - dt * 2.6);
    const offset = plumeOffsetM({
      windKt, windDirDeg: (sortie.windDirDeg + 180) % 360,
      headingDeg: p.headingDeg, altFt: p.altFt, chemical: sortie.chemical,
    });
    const verdict = driftVerdict(offset, c.swathM);
    sortie.driftScore = sortie.driftScore * 0.985 + verdict.score * 0.015;
    if (sortie.spraySeconds >= 1) {
      sortie.spraySeconds -= 1;
      recordSpraySecond(sortie.tracker, {
        altFt: p.altFt, speedKt: p.speedKt, bankDeg: p.bankRad * 180 / Math.PI,
        overField: overField && !blocked, sprayOn: true, windKt,
      });
      sortie.coverage = Math.max(sortie.coverage, coveragePercent(sortie.tracker) / 100);
      sortie.acresDone = c.acres * sortie.coverage;
      sortie.score += Math.round(verdict.score * 14);
    }
    emitSpray(particles, p, { windKt, driftM: offset });
  }
  if (p.altFt < 70) emitDust(particles, p, {});
  if (p.heat > 0.9) emitSmoke(particles, p, {});
  stepParticles(particles, dt, { windKt, windDirDeg: sortie.windDirDeg });
  recordSample(sortie.recorder, {
    t: game.timeS - sortie.startedAt, altFt: p.altFt, speedKt: p.speedKt,
    headingDeg: p.headingDeg, sprayOn: p.sprayOn, coverage: sortie.coverage, x: p.x, y: p.z,
  });

  sortie.gateTimer += dt;
  if (!sortie.landing && sortie.gateTimer > 26 && sortie.passesDone < 3) {
    sortie.gateTimer = 0;
    sortie.passesDone += 1;
    sortie.passIndex = sortie.passesDone;
    sortie.score += 300;
    audio.chime && audio.chime('pass');
    if (sortie.passesDone >= 3) {
      sortie.landing = true;
      callout('STRIP AHEAD', 'BRING HER HOME · MIND THE SINK');
      sayRadio('tower');
      sortie.divert = divertOffer({
        distanceNm: 6, lightMin: lightRemaining(sortie.weather),
        fuelGal: p.fuelGal, damage: p.damage || 0, contract: c,
      });
    } else {
      callout(`PASS ${sortie.passesDone + 1} OF 3`, driftAdvice(windKt).toUpperCase());
      sayRadio('farmer');
    }
  }
  if (sortie.landing) {
    sortie.approachSamples.push({
      altFt: p.altFt, distM: Math.max(0, p.altFt * 6), speedKt: p.speedKt,
      centrelineM: Math.sin(game.timeS * 0.4) * 4, bankDeg: p.bankRad * 180 / Math.PI,
      sinkFpm: p.verticalSpeedFpm || -420,
    });
    if (p.altFt <= 6 || p.onGround) {
      const verdict = touchdownVerdict({
        sinkFpm: p.verticalSpeedFpm || -420, speedKt: p.speedKt,
        centrelineM: 3, bankDeg: p.bankRad * 180 / Math.PI, gearDown: true,
      });
      const gradedLanding = landingGrade({
        sinkFpm: p.verticalSpeedFpm || -420, speedKt: p.speedKt, centrelineM: 3, headingErrorDeg: 4,
      });
      finishSortie({ ...verdict, score: Math.max(verdict.score, gradedLanding.score) });
      return;
    }
  }
  if (input.wasPressed('v') && sortie.divert && !sortie.divertAnswered) {
    const accepted = acceptDivert(sortie.divert, { bushels: save.bushels });
    sortie.divertAnswered = true;
    if (accepted.accepted) {
      save.bushels = Math.max(0, save.bushels - sortie.divert.priceBushels);
      callout('DIVERTED', `${sortie.divert.priceBushels} BUSHELS · NEIGHBOUR STRIP`);
    } else {
      const declined = declineDivert(sortie.divert, {});
      callout('PUSHING ON', `+${sortie.divert.pushBonus} BUSHELS IF SHE LANDS`);
      void declined;
    }
  }
  if (input.wasPressed('r')) startSortie(null);
  audio.setEngine && audio.setEngine(p.throttle, 900 + p.throttle * 1400);
  audio.sprayHiss && audio.sprayHiss(p.sprayOn);
}

function boardContracts() {
  return CONTRACTS.map((c, i) => {
    const field = fieldOf(c);
    const doneEntry = save.logbook.find((e) => e.contractId === c.id);
    return {
      ...c, fieldName: field.name, gallons: Math.round(gallonsFor(c, chemicalOf(c))),
      front: FRONTS.findIndex((f) => f.id === c.frontId),
      windKt: Math.round((frontOf(c).windKt[0] + frontOf(c).windKt[1]) / 2),
      done: Boolean(doneEntry), grade: doneEntry ? doneEntry.grade : null,
      passesDone: doneEntry ? 3 : 0, selected: i === game.contractIndex,
    };
  });
}

// Bottom ticker: centred in its 44px bar, shrunk/ellipsised to fit width.
function drawTicker(w, h, line) {
  ctx.fillStyle = 'rgba(29,39,51,0.88)';
  ctx.fillRect(0, h - 44, w, 44);
  ctx.fillStyle = '#f6ecd7';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let str = String(line); let size = 19;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  while (size > 14 && ctx.measureText(str).width > w - 44) {
    size -= 1; ctx.font = `600 ${size}px system-ui, sans-serif`;
  }
  while (str.length > 1 && ctx.measureText(str).width > w - 44) {
    str = `${str.slice(0, -2).trimEnd()}…`;
  }
  ctx.fillText(str, 22, h - 22);
}

function drawBoard(w, h) {
  const c = contract();
  const rows = forecastFor(c, frontOf(c), 7).slice(0, 4).map((r) => ({
    label: r.label || r.hour || '', windKt: r.windKt, windDirDeg: r.windDirDeg, tempF: r.tempF,
  }));
  drawContractBoard(ctx, w, h, {
    contracts: boardContracts(), selected: game.contractIndex,
    save: {
      bushels: save.bushels, contractsDone: contractsDone(),
      passesDone: passesDoneTotal(), refitsOwned: save.refitsOwned.length,
      featsDone: save.feats.length,
      rank: rankLine ? rankLine(save.bushels, contractsDone()) : rankFor(save.bushels, contractsDone()).name,
    },
    forecastRows: rows,
    refits: REFITS.map((r) => ({ ...r, owned: save.refitsOwned.includes(r.id) })),
    featsDone: save.feats.length,
  });
  const pest = worstPestForCrop(c.crop);
  const best = bestPayingCrop(game.prices);
  const lesson = nextLesson(game.lessonDone);
  drawTicker(w, h,
    `${c.name} · ${pest ? pest.name : 'no pest pressure'} · ${lesson ? `checkride: ${lesson.name}` : 'checkride complete'}`);
}

function drawBriefScreen(w, h) {
  const c = contract();
  const field = fieldOf(c);
  const chemical = chemicalOf(c);
  const rows = forecastFor(c, frontOf(c), 7);
  const best = bestWindow(rows);
  const verdict = forecastVerdict(rows);
  const pests = pestsForCrop(c.crop);
  drawBrief(ctx, w, h, {
    contract: { ...c, bestGrade: bestGradeOf(save, c.id) || '—' },
    field: {
      ...field, pestPressure01: pests.length ? Math.min(1, pests[0].pressure || 0.5) : 0.2,
      obstacles: `${field.elevatorFt} ft elevator · ${irrigationLabel(field, game.timeS)}`,
    },
    chemical: {
      ...chemical, totalGal: Math.round(gallonsFor(c, chemical)),
      driftNote: `${driftAdvice(9)} · crab ${Math.round(crabAngleDeg(9, 240, 270, 104))}° · offset ${Math.round(compensationOffsetM({ windKt: 9, windDirDeg: 60, headingDeg: 270, altFt: c.gateAltFt, chemical }))} m`,
    },
    forecast: {
      windKt: rows[3]?.windKt || 8, windDirDeg: rows[3]?.windDirDeg || 240,
      tempF: rows[3]?.tempF || 72, lightMin: c.lightMinutes,
      summary: `${typeof verdict === 'string' ? verdict : verdict.label || ''} Best window ${best?.label || best?.startLabel || 'morning'}. ${c.brief}`,
    },
  });
  ctx.fillStyle = '#1d2733';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENTER — FLY IT    ESC — BACK TO BOARD', w / 2, h - 28);
}

function drawFly(w, h) {
  const p = sortie.plane;
  const c = sortie.contract;
  const dusk = clamp(1 - sortie.light01, 0, 1);
  const ahead = (dist, across = 0) => ({
    x: p.x + Math.sin(p.headingRad) * dist + Math.cos(p.headingRad) * across,
    z: p.z + Math.cos(p.headingRad) * dist - Math.sin(p.headingRad) * across,
  });
  const stripAhead = { ...ahead(720, 95), headingRad: p.headingRad, lengthM: 980, widthM: 40 };
  const gatesAhead = [300, 640, 1080].map((dist, i) => ({
    ...ahead(dist, 120), altM: Math.max(16, p.altM * 0.8), radiusM: 42,
    headingRad: p.headingRad, status: i === 0 ? 'active' : i === 1 ? 'next' : 'locked',
    label: String(sortie.passesDone + i + 1),
  }));
  drawPatchworkFields(ctx, camera, w, h, {
    plane: p, dusk, timeS: game.timeS,
    strip: sortie.landing ? stripAhead : defaultStrip(),
    gates: sortie.landing ? [] : gatesAhead,
    targetCell: { cellX: Math.floor(p.x / 420), cellZ: Math.floor(p.z / 420) },
  });
  drawParticles(ctx, camera, w, h, particles);
  drawPlaneShadow(ctx, w / 2, h * 0.74, 1.0, p.altM);
  drawCropDuster(ctx, w / 2, h * 0.58, 1.18, p.bankRad, p.pitchRad, p.sprayOn, game.timeS);
  drawInstrumentPanel(ctx, w, h, p);
  drawHud(ctx, w, h - 124, {
    altFt: p.altFt, speedKt: p.speedKt, headingDeg: p.headingDeg,
    vsFpm: p.verticalSpeedFpm, throttle01: p.throttle,
    fuel01: clamp(p.fuelGal / 60, 0, 1), heat01: p.heat,
    chemicalGal: sortie.gallonsLeft, sprayOn: p.sprayOn, stall: p.stalled, gearDown: true,
  }, {
    name: c.name, passesDone: sortie.passesDone, passesTotal: 3,
    acresDone: Math.round(sortie.acresDone), windKt: Math.round(sortie.windKt),
    windDirDeg: sortie.windDirDeg, lightMinLeft: null, gateLabel: null,
  }, {
    acres: Math.round(sortie.acresDone), gallons: Math.round(sortie.gallonsLeft),
    windKt: Math.round(sortie.windKt), windDirDeg: sortie.windDirDeg, bushels: null,
  });
  if (game.timeS < game.calloutUntil && game.callout) {
    drawGateCallout(ctx, w, h, game.callout, game.calloutSub);
  }
  if (game.radioLine && game.timeS < game.radioUntil) {
    const boxW = Math.min(560, w - 48);
    ctx.fillStyle = 'rgba(29,39,51,0.82)';
    ctx.fillRect(24, 196, boxW, 42);
    ctx.fillStyle = '#f6ecd7';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let line = game.radioLine; let size = 18;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    while (size > 13 && ctx.measureText(line).width > boxW - 32) {
      size -= 1; ctx.font = `600 ${size}px system-ui, sans-serif`;
    }
    while (line.length > 1 && ctx.measureText(line).width > boxW - 32) {
      line = `${line.slice(0, -2).trimEnd()}…`;
    }
    ctx.fillText(line, 40, 218);
  }
  if (sortie.landing) {
    const lights = stripLightsState(
      { altFt: p.altFt, distM: Math.max(200, p.altFt * 6), speedKt: p.speedKt, headingDeg: p.headingDeg, centrelineM: 3 },
      { headingDeg: 270, elevationFt: 0, glideDeg: 3.2, lengthM: 900 },
    );
    ctx.fillStyle = 'rgba(29,39,51,0.85)';
    ctx.fillRect(w / 2 - 190, h * 0.47, 380, 46);
    ctx.fillStyle = '#f6ecd7';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lights.label || 'ON GLIDE', w / 2, h * 0.47 + 30);
  }
  if (game.chartOpen) {
    const chartFields = FIELDS.map((f, i) => ({
      x: (i % 4) * 900 - 1800, y: Math.floor(i / 4) * 900 - 900, w: 860, h: 860,
      crop: f.crop, name: f.name, target: f.id === sortie.field.id,
      pivot: f.irrigation && f.irrigation.includes('pivot') ? { x: (i % 4) * 900 - 1370, y: Math.floor(i / 4) * 900 - 470, r: 330 } : null,
    }));
    drawFieldChart(ctx, w * 0.18, h * 0.14, w * 0.64, h * 0.68, {
      fields: chartFields, plane: { x: p.x, y: p.z, headingDeg: p.headingDeg },
      contract: { strip: { x: 0, y: -900, headingDeg: 270, lengthM: 900, widthM: 30 } },
    });
  }
  const progress = tutorialProgress({
    screen: 'fly', passesDone: sortie.passesDone, sprayOn: p.sprayOn,
    contractsDone: contractsDone(), coverage: sortie.coverage * 100,
  }, game.tutorialDone);
  if (settings.showTutorial && progress.next && !shot) {
    drawTutorialCard(ctx, 24, h - 190, 360, progress.next, progress);
  }
}

function drawLogbookScreen(w, h) {
  const result = game.lastResult;
  const pose = shot && shot.name === 'logbook' ? poseForShot('logbook') : null;
  const c = contract();
  let recorder = result ? result.recorder : createRecorder();
  if (pose && !result) {
    recorder = createRecorder();
    for (let i = 0; i <= 60; i += 1) {
      recordSample(recorder, {
        t: i * 4, altFt: 120 + Math.sin(i / 6) * 90 + (i > 48 ? (i - 48) * 22 : 0),
        speedKt: 96 + Math.cos(i / 7) * 14, headingDeg: 268 + Math.sin(i / 9) * 18,
        sprayOn: i > 6 && i < 44, coverage: Math.min(0.96, i / 58), x: i * 40, y: i * 12,
      }, true);
    }
  }
  const stats = traceStats(recorder);
  const entry = result ? result.entry : {
    contractName: c.name, grade: pose ? pose.grade : 'S', score: pose ? pose.score : 2914,
    acres: Math.round(c.acres * 0.96), gallons: Math.round(gallonsFor(c, chemicalOf(c))),
  };
  const breakdown = result ? result.graded.breakdown : [
    { label: 'Coverage', points: 384, max: 400 },
    { label: 'Drift discipline', points: 182, max: 200 },
    { label: 'Landing', points: 188, max: 200 },
    { label: 'Passes', points: 100, max: 100 },
    { label: 'Fuel and light', points: 86, max: 100 },
  ];
  const rank = rankFor(save.bushels + (pose ? pose.bushels : 0), contractsDone() + (pose ? pose.contractsDone : 0));
  const next = nextRank(save.bushels, contractsDone());
  drawLogbook(ctx, w, h, {
    entries: [entry, ...save.logbook.slice(0, 5)],
    feats: {
      done: pose ? pose.featsDone : save.feats.length, total: FEATS.length,
      recent: FEATS.slice(0, 3).map((f) => f.name),
    },
    rank: {
      title: rank.name, season: `Day ${game.day}`, bushels: pose ? pose.bushels : save.bushels,
      nextAt: next ? next.minBushels : null,
    },
    recorder: {
      grade: entry.grade, score: entry.score, contractName: entry.contractName || c.name,
      breakdown, samples: recorder.samples || [],
    },
    ghost: result && result.ghost ? {
      grade: result.ghost.grade || 'A', score: result.ghost.score || 0,
      delta: ghostDelta(recorder, result.ghost, {}).verdict || '',
    } : { grade: 'A', score: 2640, delta: 'ghost beaten on coverage' },
    drawTrace: (c2, x, y, tw, th) => drawTraceChart(c2, x, y, tw, th, recorder, result ? result.ghost : null, {}),
  });
  const seal = gradeSeal(entry.grade);
  const summary = seasonSummary(save.logbook.length ? save.logbook : [entry]);
  drawTicker(w, h,
    `${seal.label} · spray ${Math.round((stats.sprayFraction || 0.6) * 100)}% · ENTER board`);
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function applyShotPose() {
  if (!shot) return;
  const pose = poseForShot(shot.name);
  if (!pose) return;
  game.contractIndex = pose.contractIndex || 5;
  if (pose.screen === 'board') {
    game.screen = 'board';
    game.refitIndex = pose.refitIndex || 3;
    save.bushels = pose.bushels;
    save.feats = FEATS.slice(0, pose.featsDone).map((f) => f.id);
    save.logbook = CONTRACTS.slice(0, pose.contractsDone).map((c, i) => ({
      contractId: c.id, contractName: c.name, grade: ['S', 'A', 'B'][i % 3],
      score: 2400 + i * 37, acres: c.acres, passesDone: 3,
    }));
    save.refitsOwned = REFITS.slice(0, 7).map((r) => r.id);
  } else if (pose.screen === 'logbook') {
    game.screen = 'logbook';
    save.bushels = pose.bushels;
    save.feats = FEATS.slice(0, pose.featsDone).map((f) => f.id);
    save.logbook = CONTRACTS.slice(0, pose.contractsDone).map((c, i) => ({
      contractId: c.id, contractName: c.name, grade: ['S', 'A', 'B', 'A'][i % 4],
      score: 2300 + i * 61, acres: c.acres, passesDone: 3,
    }));
  } else {
    startSortie(pose);
    for (let i = 0; i < 90; i += 1) {
      emitSpray(particles, sortie.plane, { windKt: pose.windKt });
      stepParticles(particles, 1 / 30, { windKt: pose.windKt, windDirDeg: pose.windDirDeg });
    }
    game.radioLine = formatRadioCall(pickRadioCall(pose.landing ? 'tower' : 'farmer', rng));
    game.radioUntil = 0; // keep shot callouts clean
  }
}
applyShotPose();
applySettings(game, settings);
void SETTING_ROWS; void KEY_BINDINGS; void CONTROLS; void RANKS; void CREW;
void LESSONS; void TUTORIAL_STEPS; void RADIO_SCRIPTS; void CROPS; void PESTS;
void totalPasses; void wastedGallons; void swathSummary; void sprayDriftM;
void weatherSummary; void waterOnField; void pivotState; void priceTrend;
void fuelBurnGalPerHour; void enduranceMinutes; void repairCostBushels;
void fuelCostBushels; void drawFuelGauge; void defaultGates; void cropById; void contractById; void featFraction;

let lastMs = performance.now();
function frame(nowMs) {
  const dt = clamp((nowMs - lastMs) / 1000, 0, 0.05);
  lastMs = nowMs;
  game.timeS += dt;
  input.poll();
  const w = canvas.width;
  const h = canvas.height;

  if (!shot) {
    if (input.wasPressed('p') || (input.wasPressed('escape') && game.screen === 'fly')) game.paused = !game.paused;
    if (input.wasPressed('m')) { audio.toggleMute && audio.toggleMute(); }
    if (input.wasPressed('n')) { music.playing ? music.stop() : music.start(); }
    if (input.wasPressed('c')) game.chartOpen = !game.chartOpen;
    if (input.pressed.size && audio.start) audio.start();
  }

  if (!game.paused && !shot) {
    if (game.screen === 'board') {
      const nav = boardNavigation(input);
      if (nav.up) game.contractIndex = (game.contractIndex + CONTRACTS.length - 1) % CONTRACTS.length;
      if (nav.down) game.contractIndex = (game.contractIndex + 1) % CONTRACTS.length;
      if (nav.left) game.refitIndex = (game.refitIndex + REFITS.length - 1) % REFITS.length;
      if (nav.right) game.refitIndex = (game.refitIndex + 1) % REFITS.length;
      if (nav.buy) {
        const refit = REFITS[game.refitIndex];
        if (canAfford(refit, save.bushels, save.refitsOwned)) {
          save.bushels -= refit.costBushels;
          save.refitsOwned.push(refit.id);
          audio.chime && audio.chime('buy');
          writeSave(save);
        }
      }
      if (nav.repair) {
        const quote = repairQuote(airframe, combinedMods(save.refitsOwned).repairDiscount || 0);
        if (save.bushels >= quote.totalBushels && quote.totalBushels > 0) {
          save.bushels -= quote.totalBushels;
          applyRepairs(airframe);
          writeSave(save);
        }
      }
      if (nav.confirm && airworthiness(airframe).canFly !== false) game.screen = 'brief';
    } else if (game.screen === 'brief') {
      if (input.wasPressed('enter')) { startSortie(null); sayRadio('ground'); }
      if (input.wasPressed('escape')) game.screen = 'board';
    } else if (game.screen === 'fly' && sortie) {
      updateFly(dt);
    } else if (game.screen === 'logbook') {
      if (input.wasPressed('enter') || input.wasPressed('escape')) {
        game.day += 1;
        game.prices = priceTable(7, game.day);
        game.screen = 'board';
        saveSettings(settings);
      }
    }
    if (music.setMood) music.setMood(sortie ? sortie.light01 : 0.85);
  }

  ctx.fillStyle = PALETTE && PALETTE.sky ? PALETTE.sky : '#7fc4e8';
  ctx.fillRect(0, 0, w, h);
  if (game.screen === 'board') drawBoard(w, h);
  else if (game.screen === 'brief') drawBriefScreen(w, h);
  else if (game.screen === 'logbook') drawLogbookScreen(w, h);
  else if (sortie) drawFly(w, h);
  if (game.paused) drawPauseHelp(ctx, w, h, { muted: audio.muted, volume01: 0.8, paused: true });

  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
