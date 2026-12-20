// hud.js — in-flight heads-up display for THE LONG FURROW.
// Huge alt / speed / heading numerals readable at thumbnail size, plus
// acres, gallons and wind. Plain objects in, canvas 2D out, no imports.
//
// plane:    { altFt, speedKt, headingDeg, vsFpm, bankDeg, throttle01,
//             fuel01, heat01, chemicalGal, sprayOn, stall, gearDown, damage01 }
//             (aliases alt / speed / heading / throttle / fuel also accepted)
// contract: { name, passesDone, passesTotal, acresDone, acres, windKt,
//             windDirDeg, lightMinLeft, gateLabel }   (may be null)
// stats:    { acres, gallons, windKt, windDirDeg, bushels, score } (may be null)

export const HUD_PALETTE = {
  wheat: '#e8b13a', alfalfa: '#5d9c46', umber: '#7a4a2b', teal: '#2e7f86',
  sky: '#7fc4e8', ink: '#1d2733', paper: '#f6ecd7', red: '#c0392b',
};

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const pad3 = (v) => String(Math.round(((num(v) % 360) + 360) % 360)).padStart(3, '0');

function panel(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(String(str), x, y);
}

// One huge instrument tile: small caps label over a giant numeral + unit.
function tile(ctx, x, y, w, h, label, value, unit, accent, warn) {
  panel(ctx, x, y, w, h, 14, 'rgba(29,39,51,0.82)', warn ? HUD_PALETTE.red : accent);
  ctx.fillStyle = warn ? HUD_PALETTE.red : accent;
  ctx.fillRect(x, y, w, 8);
  text(ctx, label, x + w / 2, y + 30, 19, HUD_PALETTE.paper, 'center', 700);
  const size = String(value).length > 4 ? 56 : 68;
  text(ctx, value, x + w / 2 - 14, y + h / 2 + 18, size, warn ? '#ffb3a7' : '#ffffff', 'center', 900);
  text(ctx, unit, x + w - 16, y + h - 24, 20, accent, 'right', 800);
}

function bar(ctx, x, y, w, h, frac, color, label, valueLabel) {
  text(ctx, label, x, y + h / 2, 17, HUD_PALETTE.paper, 'left', 700);
  const bx = x + 92, bw = w - 92 - 64;
  panel(ctx, bx, y, bw, h, h / 2, 'rgba(246,236,215,0.25)', null);
  if (frac > 0) panel(ctx, bx, y, Math.max(h, bw * clamp01(frac)), h, h / 2, color, null);
  text(ctx, valueLabel, x + w, y + h / 2, 18, '#ffffff', 'right', 800);
}

function compass(ctx, cx, cy, r, headingDeg) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(29,39,51,0.82)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = HUD_PALETTE.wheat; ctx.stroke();
  const pts = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
  for (const [letter, deg] of pts) {
    const a = (deg - headingDeg - 90) * Math.PI / 180;
    text(ctx, letter, cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18), 20,
      letter === 'N' ? HUD_PALETTE.wheat : HUD_PALETTE.paper, 'center', 900);
  }
  for (let d = 0; d < 360; d += 30) {
    const a = (d - headingDeg - 90) * Math.PI / 180;
    ctx.strokeStyle = 'rgba(246,236,215,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
    ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  // Fixed lubber triangle at top: the nose always points up on this dial.
  ctx.fillStyle = HUD_PALETTE.wheat;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r + 4); ctx.lineTo(cx - 9, cy - r - 12); ctx.lineTo(cx + 9, cy - r - 12);
  ctx.closePath(); ctx.fill();
  text(ctx, `${pad3(headingDeg)}°`, cx, cy + 2, 30, '#ffffff', 'center', 900);
  ctx.restore();
}

function windArrow(ctx, x, y, windDirDeg, headingDeg) {
  // Arrow shows where the wind pushes the plume, relative to the nose.
  const a = (num(windDirDeg) - num(headingDeg) - 90) * Math.PI / 180;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(a);
  ctx.strokeStyle = HUD_PALETTE.teal; ctx.fillStyle = HUD_PALETTE.teal; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(16, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(12, -11); ctx.lineTo(12, 11); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawHud(ctx, w, h, plane = {}, contract = null, stats = null) {
  const alt = num(plane.altFt ?? plane.alt);
  const speed = num(plane.speedKt ?? plane.speed);
  const heading = num(plane.headingDeg ?? plane.heading);
  const vs = num(plane.vsFpm);
  const fuel = clamp01(plane.fuel01 ?? plane.fuel ?? 1);
  const heat = clamp01(plane.heat01 ?? plane.heat);
  const throttle = clamp01(plane.throttle01 ?? plane.throttle);
  const chem = num(plane.chemicalGal ?? plane.gallons);
  const acres = num(stats?.acres ?? contract?.acresDone);
  const gallons = num(stats?.gallons ?? chem);
  const windKt = num(stats?.windKt ?? contract?.windKt);
  const windDir = num(stats?.windDirDeg ?? contract?.windDirDeg);
  const lowAlt = alt > 0 && alt < 60;
  const stalling = Boolean(plane.stall) || (speed > 0 && speed < 55);

  ctx.save();
  // Top-left: the three huge flight numerals.
  const tw = Math.min(196, w * 0.16), th = 118, gap = 12, x0 = 18, y0 = 16;
  tile(ctx, x0, y0, tw, th, 'ALTITUDE', Math.round(alt), 'FT', HUD_PALETTE.sky, lowAlt);
  tile(ctx, x0 + (tw + gap), y0, tw, th, 'AIRSPEED', Math.round(speed), 'KT', HUD_PALETTE.wheat, stalling);
  tile(ctx, x0 + 2 * (tw + gap), y0, tw, th, 'HEADING', pad3(heading), '°', HUD_PALETTE.alfalfa, false);
  // Vertical speed chip under altitude.
  const vsLabel = `${vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(vs))} FPM`;
  panel(ctx, x0, y0 + th + 8, tw, 40, 10, 'rgba(29,39,51,0.75)', null);
  text(ctx, vsLabel, x0 + tw / 2, y0 + th + 29, 21, vs < -700 ? '#ffb3a7' : HUD_PALETTE.paper, 'center', 800);

  // Top-right: compass + wind.
  compass(ctx, w - 92, 96, 68, heading);
  panel(ctx, w - 300, 176, 282, 58, 12, 'rgba(29,39,51,0.82)', HUD_PALETTE.teal);
  windArrow(ctx, w - 262, 205, windDir, heading);
  text(ctx, `WIND ${pad3(windDir)}°`, w - 222, 192, 19, HUD_PALETTE.paper, 'left', 700);
  text(ctx, `${Math.round(windKt)} KT`, w - 222, 220, 30, '#ffffff', 'left', 900);
  if (contract?.lightMinLeft != null) {
    text(ctx, `☀ ${Math.max(0, Math.round(contract.lightMinLeft))} MIN LIGHT`,
      w - 34, 220, 19, HUD_PALETTE.wheat, 'right', 800);
  }

  // Bottom-left: acres / gallons counters, the cover numerals.
  const bw = 300, bh = 104, by = h - bh - 18;
  panel(ctx, 18, by, bw, bh, 14, 'rgba(246,236,215,0.94)', HUD_PALETTE.umber);
  text(ctx, 'ACRES DONE', 38, by + 26, 18, HUD_PALETTE.umber, 'left', 800);
  text(ctx, Math.round(acres), 38, by + 68, 54, HUD_PALETTE.ink, 'left', 900);
  text(ctx, 'GALLONS LEFT', 176, by + 26, 18, HUD_PALETTE.umber, 'left', 800);
  text(ctx, Math.round(gallons), 176, by + 68, 54,
    gallons < 40 ? HUD_PALETTE.red : HUD_PALETTE.teal, 'left', 900);
  if (stats?.bushels != null) {
    text(ctx, `${Math.round(stats.bushels)} bu`, 298, by + 26, 19, HUD_PALETTE.alfalfa, 'right', 800);
  }

  // Bottom-centre: throttle / fuel / heat bars + spray and gear lamps.
  const cx = w / 2 - 230, cy = h - 132;
  panel(ctx, cx - 18, cy - 14, 496, 128, 14, 'rgba(29,39,51,0.82)', null);
  bar(ctx, cx, cy, 460, 22, throttle, HUD_PALETTE.wheat, 'THROTTLE', `${Math.round(throttle * 100)}%`);
  bar(ctx, cx, cy + 34, 460, 22, fuel, fuel < 0.2 ? HUD_PALETTE.red : HUD_PALETTE.alfalfa,
    'FUEL', `${Math.round(fuel * 100)}%`);
  bar(ctx, cx, cy + 68, 460, 22, heat, heat > 0.85 ? HUD_PALETTE.red : HUD_PALETTE.umber,
    'HEAT', `${Math.round(heat * 100)}%`);
  const lamp = (lx, label, on, color) => {
    ctx.beginPath(); ctx.arc(lx + 11, cy + 100, 9, 0, Math.PI * 2);
    ctx.fillStyle = on ? color : 'rgba(246,236,215,0.25)'; ctx.fill();
    text(ctx, label, lx + 27, cy + 101, 18, on ? '#ffffff' : 'rgba(246,236,215,0.6)', 'left', 800);
  };
  lamp(cx, 'SPRAY ON', Boolean(plane.sprayOn), HUD_PALETTE.teal);
  lamp(cx + 150, 'GEAR DOWN', Boolean(plane.gearDown), HUD_PALETTE.alfalfa);
  lamp(cx + 312, 'STALL', stalling, HUD_PALETTE.red);

  // Bottom-right: contract progress pips (3 passes) + name.
  if (contract) {
    const px = w - 318, py = h - 122;
    panel(ctx, px, py, 300, 104, 14, 'rgba(29,39,51,0.82)', HUD_PALETTE.wheat);
    text(ctx, String(contract.name || 'CONTRACT').toUpperCase().slice(0, 24),
      px + 20, py + 26, 20, HUD_PALETTE.wheat, 'left', 800);
    const total = Math.max(1, Math.round(num(contract.passesTotal, 3)));
    const done = Math.round(num(contract.passesDone));
    for (let i = 0; i < total; i++) {
      ctx.beginPath(); ctx.arc(px + 34 + i * 46, py + 66, 16, 0, Math.PI * 2);
      ctx.fillStyle = i < done ? HUD_PALETTE.alfalfa : 'rgba(246,236,215,0.2)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = HUD_PALETTE.paper; ctx.stroke();
      if (i < done) text(ctx, '✓', px + 34 + i * 46, py + 67, 20, '#ffffff', 'center', 900);
    }
    text(ctx, `PASS ${Math.min(done + 1, total)}/${total}`, px + 280, py + 66, 26, '#ffffff', 'right', 900);
    if (contract.gateLabel) {
      text(ctx, String(contract.gateLabel), px + 280, py + 26, 18, HUD_PALETTE.sky, 'right', 700);
    }
  }

  // Centre warnings: only the ones that kill you, huge.
  if (stalling) drawGateCallout(ctx, w, h, 'STALL', 'nose down — add power');
  else if (heat > 0.92) drawGateCallout(ctx, w, h, 'ENGINE HOT', 'throttle back');
  else if (fuel < 0.08) drawGateCallout(ctx, w, h, 'FUEL LOW', 'land on the strip');
  ctx.restore();
}

// Big centre-screen callout for gate hits, warnings and pass results.
export function drawGateCallout(ctx, w, h, textMain, sub = '') {
  ctx.save();
  const label = String(textMain || '').toUpperCase();
  ctx.font = '900 84px system-ui, "Segoe UI", sans-serif';
  const tw = Math.min(w - 80, ctx.measureText(label).width + 96);
  const x = (w - tw) / 2, y = h * 0.24;
  panel(ctx, x, y, tw, sub ? 150 : 118, 20, 'rgba(29,39,51,0.88)', HUD_PALETTE.wheat);
  ctx.fillStyle = HUD_PALETTE.wheat; ctx.fillRect(x, y, tw, 10);
  text(ctx, label, w / 2, y + 62, 76, '#ffffff', 'center', 900);
  if (sub) text(ctx, String(sub), w / 2, y + 118, 28, HUD_PALETTE.sky, 'center', 700);
  ctx.restore();
}
