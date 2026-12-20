// brief-screen.js — pre-flight brief: the contract, the field, the
// chemical and the forecast on one card before the engine starts.
// Huge acres / gallons / wind numerals, drift warning in plain words.
// No imports.
//
// drawBrief(ctx, w, h, {
//   contract: { name, payBushels, passes, gateAltFt, front, bestGrade },
//   field:    { name, crop, acres, soil, pestPressure01, obstacles },
//   chemical: { name, rateGalPerAcre, totalGal, driftNote, hopperGal },
//   forecast: { windKt, windDirDeg, tempF, lightMin, summary } })

const P = {
  wheat: '#e8b13a', alfalfa: '#5d9c46', umber: '#7a4a2b', teal: '#2e7f86',
  sky: '#7fc4e8', ink: '#1d2733', paper: '#f6ecd7', red: '#c0392b',
};
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const pad3 = (v) => String(Math.round(((num(v) % 360) + 360) % 360)).padStart(3, '0');

function panel(ctx, x, y, w, h, r, fill, stroke, lw = 2) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function text(ctx, s, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.fillText(String(s), x, y);
}
function bigStat(ctx, x, y, w, value, unit, label, color) {
  panel(ctx, x, y, w, 132, 16, '#fffaf0', color, 3);
  ctx.fillStyle = color; ctx.fillRect(x, y, w, 10);
  text(ctx, value, x + w / 2 - 16, y + 58, 64, P.ink, 'center', 900);
  text(ctx, unit, x + w - 18, y + 88, 22, color, 'right', 900);
  text(ctx, label, x + w / 2, y + 110, 19, P.umber, 'center', 800);
}
function row(ctx, x, y, w, label, value, valueColor = P.ink) {
  text(ctx, label, x, y, 19, P.umber, 'left', 700);
  text(ctx, value, x + w, y, 22, valueColor, 'right', 800);
  ctx.strokeStyle = 'rgba(122,74,43,0.25)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y + 20); ctx.lineTo(x + w, y + 20); ctx.stroke();
}

export function driftAdvice(windKt) {
  const kt = num(windKt);
  if (kt < 4) return { level: 'calm', text: 'Calm — plume falls where you put it.' };
  if (kt < 9) return { level: 'light', text: 'Light drift — offset half a swath upwind.' };
  if (kt < 15) return { level: 'working', text: 'Working wind — start each pass a full swath upwind.' };
  if (kt < 22) return { level: 'strong', text: 'Strong drift — fly low, spray late, watch the plume bend.' };
  return { level: 'gale', text: 'Near gale — chemical will travel. Consider the divert strip.' };
}

export function drawBrief(ctx, w, h, data = {}) {
  const contract = data.contract || {};
  const field = data.field || {};
  const chemical = data.chemical || {};
  const forecast = data.forecast || {};
  const acres = num(field.acres ?? contract.acres);
  const totalGal = num(chemical.totalGal,
    Math.round(acres * num(chemical.rateGalPerAcre, 2)));
  const windKt = num(forecast.windKt ?? contract.windKt);
  const drift = driftAdvice(windKt);
  const pest = Math.max(0, Math.min(1, num(field.pestPressure01)));

  ctx.save();
  // Dawn sky over a patchwork horizon band.
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, P.sky); grad.addColorStop(0.55, '#dceef5');
  grad.addColorStop(0.56, P.paper); grad.addColorStop(1, P.paper);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  const band = [P.wheat, P.alfalfa, P.teal, P.umber, '#7fae3f', P.wheat, P.alfalfa, P.teal];
  band.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect((w / band.length) * i, h * 0.56 - 14, w / band.length, 14);
  });

  text(ctx, 'PRE-FLIGHT BRIEF', 40, 48, 30, P.teal, 'left', 900);
  text(ctx, String(contract.name || 'CONTRACT').toUpperCase().slice(0, 34),
    40, 104, 58, P.ink, 'left', 900);
  text(ctx, `${String(field.name || 'the home field')} · ${String(field.crop || 'crop').toUpperCase()}`,
    42, 150, 26, P.umber, 'left', 700);
  panel(ctx, w - 360, 34, 320, 118, 16, P.ink, P.wheat, 3);
  text(ctx, 'PAYS ON LANDING', w - 200, 62, 19, P.wheat, 'center', 800);
  text(ctx, `${Math.round(num(contract.payBushels))} bu`, w - 200, 108, 54, '#ffffff', 'center', 900);

  // The three cover numerals.
  const sy = 190, sw = (w - 80 - 32) / 3;
  bigStat(ctx, 40, sy, sw, Math.round(acres), 'AC', 'ACRES TO COVER', P.alfalfa);
  bigStat(ctx, 56 + sw, sy, sw, Math.round(totalGal), 'GAL', 'CHEMICAL IN HOPPER', P.teal);
  bigStat(ctx, 72 + sw * 2, sy, sw, Math.round(windKt), 'KT',
    `WIND FROM ${pad3(forecast.windDirDeg)}°`, windKt >= 15 ? P.red : P.wheat);

  // Left card: the job.
  const cy = 352, ch = h - cy - 118, cw = (w - 80 - 20) / 2;
  panel(ctx, 40, cy, cw, ch, 16, '#fffaf0', P.umber, 2);
  text(ctx, 'THE JOB', 68, cy + 36, 24, P.ink, 'left', 900);
  const jobRows = [
    ['Spray passes', `${num(contract.passes, 3)} through the lit gates`],
    ['Gate altitude', `${Math.round(num(contract.gateAltFt, 90))} ft — stay in the band`],
    ['Chemical', String(chemical.name || 'standard mix').slice(0, 26)],
    ['Rate', `${num(chemical.rateGalPerAcre, 2)} gal per acre`],
    ['Soil / surface', String(field.soil || 'dry, firm').slice(0, 26)],
    ['Obstacles', String(field.obstacles || 'elevator at the far corner').slice(0, 30)],
    ['Best grade so far', contract.bestGrade || 'not flown yet'],
  ];
  jobRows.forEach(([k, v], i) => row(ctx, 68, cy + 82 + i * 42, cw - 56, k, v));

  // Right card: weather, pest pressure, light.
  const rx = 60 + cw;
  panel(ctx, rx, cy, cw, ch, 16, P.ink, P.teal, 2);
  text(ctx, 'WEATHER & PRESSURE', rx + 28, cy + 36, 24, P.wheat, 'left', 900);
  const wxRows = [
    ['Wind', `${pad3(forecast.windDirDeg)}° at ${Math.round(windKt)} kt`],
    ['Temperature', forecast.tempF != null ? `${Math.round(forecast.tempF)}°F` : 'mild'],
    ['Light left', forecast.lightMin != null ? `${Math.round(forecast.lightMin)} minutes` : 'all evening'],
    ['Forecast', String(forecast.summary || 'clear over the patchwork').slice(0, 30)],
  ];
  wxRows.forEach(([k, v], i) => {
    const yy = cy + 82 + i * 42;
    text(ctx, k, rx + 28, yy, 19, 'rgba(246,236,215,0.75)', 'left', 700);
    text(ctx, v, rx + cw - 28, yy, 22, '#ffffff', 'right', 800);
  });
  const py = cy + 82 + wxRows.length * 42 + 14;
  text(ctx, 'PEST PRESSURE', rx + 28, py, 19, 'rgba(246,236,215,0.75)', 'left', 700);
  text(ctx, pest > 0.7 ? 'HEAVY — bonus for clean coverage'
    : pest > 0.4 ? 'MODERATE' : 'LIGHT', rx + cw - 28, py, 20,
    pest > 0.7 ? '#ffb3a7' : '#9ed08a', 'right', 900);
  panel(ctx, rx + 28, py + 22, cw - 56, 22, 11, 'rgba(246,236,215,0.2)', null);
  if (pest > 0) {
    panel(ctx, rx + 28, py + 22, Math.max(22, (cw - 56) * pest), 22, 11,
      pest > 0.7 ? P.red : pest > 0.4 ? P.wheat : P.alfalfa, null);
  }
  text(ctx, chemical.driftNote || drift.text, rx + 28, py + 74, 21, P.sky, 'left', 700);

  // Footer call to action.
  panel(ctx, 40, h - 92, w - 80, 62, 14, P.wheat, P.ink, 3);
  text(ctx, 'ENTER — START ENGINE      B — BACK TO BOARD      H — CONTROLS',
    w / 2, h - 60, 26, P.ink, 'center', 900);
  ctx.restore();
}
