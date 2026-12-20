// The duster itself and its instrument panel.
// drawCropDuster paints the big yellow biplane from behind-above — the
// chase view the cover shot is built on: upper and lower wings with struts,
// hopper and canopy ahead, tailplane and fin behind, spray boom under the
// lower wing trailing a translucent plume when the pump is on.
// drawInstrumentPanel is the lit gauge strip along the bottom of the frame:
// airspeed, altimeter, heading, vertical speed, throttle, fuel, chemical
// and heat, with stall/heat/spray lamps. Both are pure Canvas 2D.

import { CONVERT, FONT, PALETTE, clamp } from './config.js';

function wing(ctx, halfSpan, chord, y, colour, tipColour) {
  // Tapered wing with rounded tips, slight dihedral drawn into the shape.
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-halfSpan, y - chord * 0.18);
  ctx.quadraticCurveTo(-halfSpan * 0.55, y - chord * 0.62, 0, y - chord * 0.58);
  ctx.quadraticCurveTo(halfSpan * 0.55, y - chord * 0.62, halfSpan, y - chord * 0.18);
  ctx.quadraticCurveTo(halfSpan * 1.01, y + chord * 0.28, halfSpan * 0.9, y + chord * 0.42);
  ctx.quadraticCurveTo(0, y + chord * 0.72, -halfSpan * 0.9, y + chord * 0.42);
  ctx.quadraticCurveTo(-halfSpan * 1.01, y + chord * 0.28, -halfSpan, y - chord * 0.18);
  ctx.closePath();
  ctx.fill();
  // Navy tip bands, the operator's colours, readable at cover size.
  ctx.fillStyle = tipColour;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * halfSpan * 0.82, y - chord * 0.34);
    ctx.lineTo(side * halfSpan, y - chord * 0.18);
    ctx.quadraticCurveTo(side * halfSpan * 1.01, y + chord * 0.28, side * halfSpan * 0.9, y + chord * 0.42);
    ctx.lineTo(side * halfSpan * 0.8, y + chord * 0.46);
    ctx.closePath();
    ctx.fill();
  }
}

function strut(ctx, x1, y1, x2, y2, widthPx) {
  ctx.strokeStyle = PALETTE.boomMetal;
  ctx.lineWidth = widthPx;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// x/y: centre of the airframe on canvas. scale: wingspan is ~340*scale px.
// bank rolls the whole drawing; pitch foreshortens it (nose up shows more
// belly and tail, nose down shows the top wing). t drives prop and plume.
export function drawCropDuster(ctx, x, y, scale, bank = 0, pitch = 0, sprayOn = false, t = 0) {
  const s = scale;
  const squash = clamp(1 - pitch * 0.55, 0.78, 1.18);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  ctx.scale(s, s * squash);

  if (sprayOn) drawSprayPlume(ctx, t);

  // Tail first: tailplane, fin and rudder sit nearest the chase camera.
  wing(ctx, 62, 30, 58, PALETTE.dusterYellowDark, PALETTE.dusterStripe);
  ctx.fillStyle = PALETTE.dusterStripe;
  ctx.beginPath();
  ctx.moveTo(-7, 66);
  ctx.quadraticCurveTo(-6, 18, 0, 8);
  ctx.quadraticCurveTo(7, 20, 8, 66);
  ctx.quadraticCurveTo(0, 74, -7, 66);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.dusterYellowLight;
  ctx.font = `900 17px ${FONT.display}`;
  ctx.textAlign = 'center';
  ctx.fillText('7', 0, 52);

  // Fuselage: fat hopper shoulders tapering to the tail post.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, PALETTE.dusterYellowDark);
  body.addColorStop(0.42, PALETTE.dusterYellowLight);
  body.addColorStop(0.62, PALETTE.dusterYellow);
  body.addColorStop(1, PALETTE.dusterYellowDark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, 68);
  ctx.quadraticCurveTo(-30, 30, -33, -18);
  ctx.quadraticCurveTo(-32, -58, -17, -82);
  ctx.quadraticCurveTo(0, -94, 17, -82);
  ctx.quadraticCurveTo(32, -58, 33, -18);
  ctx.quadraticCurveTo(30, 30, 13, 68);
  ctx.quadraticCurveTo(0, 76, -13, 68);
  ctx.closePath();
  ctx.fill();
  // Navy cheatline along the hopper.
  ctx.strokeStyle = PALETTE.dusterStripe;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-31, -6);
  ctx.quadraticCurveTo(0, 6, 31, -6);
  ctx.stroke();

  // Lower wing and spray boom beneath it, nozzles ticked along the pipe.
  wing(ctx, 148, 42, 16, PALETTE.dusterYellow, PALETTE.dusterStripe);
  ctx.strokeStyle = PALETTE.boomMetal;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-142, 40);
  ctx.lineTo(142, 40);
  ctx.stroke();
  ctx.fillStyle = PALETTE.boomMetal;
  for (let nx = -136; nx <= 136; nx += 17) {
    ctx.fillRect(nx - 1.6, 40, 3.2, 7);
  }
  strut(ctx, -96, 34, -88, 40, 3);
  strut(ctx, 96, 34, 88, 40, 3);
  strut(ctx, -30, 30, -34, 40, 3);
  strut(ctx, 30, 30, 34, 40, 3);

  // Fixed gear with wheel spats, tucked under the lower wing.
  for (const side of [-1, 1]) {
    strut(ctx, side * 18, 8, side * 44, 44, 6);
    ctx.fillStyle = PALETTE.dusterYellowDark;
    ctx.beginPath();
    ctx.ellipse(side * 48, 52, 13, 19, side * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.tyre;
    ctx.beginPath();
    ctx.ellipse(side * 48, 62, 10, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cabane and interplane struts up to the top wing.
  for (const side of [-1, 1]) {
    strut(ctx, side * 14, -34, side * 30, -66, 4.5);
    strut(ctx, side * 96, 2, side * 104, -52, 4);
    strut(ctx, side * 96, 26, side * 104, -30, 3.4);
    strut(ctx, side * 132, 6, side * 138, -44, 3.4);
  }

  // Canopy bubble and hopper lid between the wings.
  ctx.fillStyle = PALETTE.canopyShade;
  ctx.beginPath();
  ctx.ellipse(0, -38, 19, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.canopy;
  ctx.beginPath();
  ctx.ellipse(-4, -46, 12, 20, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-8, -54, 5, 10, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.dusterYellowDark;
  ctx.beginPath();
  ctx.ellipse(0, -4, 17, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Upper wing last, biggest shape in frame, registration on the top surface.
  wing(ctx, 172, 50, -58, PALETTE.dusterYellow, PALETTE.dusterStripe);
  ctx.fillStyle = 'rgba(29,78,107,0.88)';
  ctx.font = `900 25px ${FONT.display}`;
  ctx.textAlign = 'center';
  ctx.fillText('C-FURW', 0, -48);

  // Prop blur at the nose: a translucent disc with two ghost blades.
  ctx.save();
  ctx.translate(0, -96);
  ctx.fillStyle = 'rgba(38,34,31,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 58, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(Math.sin(t * 47) * 0.14);
  ctx.fillStyle = 'rgba(38,34,31,0.4)';
  ctx.beginPath();
  ctx.ellipse(-30, 0, 30, 4.6, 0.1, 0, Math.PI * 2);
  ctx.ellipse(30, 0, 30, 4.6, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.dusterStripe;
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

// The plume: a widening translucent sheet falling behind the boom, denser
// at the nozzles, feathering out where it meets the crop.
function drawSprayPlume(ctx, t) {
  const wobble = Math.sin(t * 9) * 4;
  const gradient = ctx.createLinearGradient(0, 44, 0, 190);
  gradient.addColorStop(0, 'rgba(223,245,238,0.62)');
  gradient.addColorStop(0.45, 'rgba(223,245,238,0.34)');
  gradient.addColorStop(1, 'rgba(223,245,238,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(-140, 44);
  ctx.quadraticCurveTo(-168 + wobble, 120, -196 + wobble, 196);
  ctx.quadraticCurveTo(0, 222, 196 - wobble, 196);
  ctx.quadraticCurveTo(168 - wobble, 120, 140, 44);
  ctx.closePath();
  ctx.fill();
  // Nozzle streaks inside the sheet.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  for (let nx = -128; nx <= 128; nx += 32) {
    ctx.beginPath();
    ctx.moveTo(nx, 48);
    ctx.quadraticCurveTo(nx * 1.18 + wobble * 0.5, 118, nx * 1.42, 188);
    ctx.stroke();
  }
}

// Soft shadow blob on the crop below; alpha and size from height, so a low
// pass reads low even before the altimeter is consulted.
export function drawPlaneShadow(ctx, x, y, scale, altM) {
  const spread = clamp(1 + altM / 90, 1, 2.1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * spread, scale * spread * 0.34);
  ctx.fillStyle = `rgba(34,44,26,${clamp(0.42 - altM / 320, 0.08, 0.42)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 150, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 34, 62, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function gauge(ctx, cx, cy, radius, label, valueText, fraction, arcs = []) {
  ctx.fillStyle = PALETTE.dialFace;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  for (const arc of arcs) {
    ctx.strokeStyle = arc.colour;
    ctx.lineWidth = radius * 0.14;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.84, start + sweep * arc.from, start + sweep * arc.to);
    ctx.stroke();
  }
  ctx.strokeStyle = PALETTE.dialInk;
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 10; i += 1) {
    const a = start + (sweep * i) / 10;
    const inner = i % 5 === 0 ? radius * 0.66 : radius * 0.74;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * radius * 0.8, cy + Math.sin(a) * radius * 0.8);
    ctx.stroke();
  }
  const needleAngle = start + sweep * clamp(fraction, 0, 1);
  ctx.strokeStyle = PALETTE.dialNeedle;
  ctx.lineWidth = Math.max(2.4, radius * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleAngle) * radius * 0.16, cy - Math.sin(needleAngle) * radius * 0.16);
  ctx.lineTo(cx + Math.cos(needleAngle) * radius * 0.72, cy + Math.sin(needleAngle) * radius * 0.72);
  ctx.stroke();
  ctx.fillStyle = PALETTE.dialInk;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `700 ${Math.max(9, radius * 0.3)}px ${FONT.body}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + radius * 0.52);
  ctx.font = `900 ${Math.max(11, radius * 0.42)}px ${FONT.mono}`;
  ctx.fillText(valueText, cx, cy - radius * 0.34);
}

function lamp(ctx, cx, cy, radius, label, colour, lit) {
  ctx.fillStyle = lit ? colour : PALETTE.lampOff;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (lit) {
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(cx - radius * 0.3, cy - radius * 0.3, radius * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.paper;
  ctx.font = `800 ${Math.max(10, radius * 1.25)}px ${FONT.body}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx + radius + 5, cy + 1);
}

// Bottom instrument strip. Reads the flight-model state fields directly
// (speedKt, altM/altFt, headingDeg, throttle, fuelGal, loadGal, heat,
// stalled, sprayOn) and tolerates a partially-populated posed state.
export function drawInstrumentPanel(ctx, width, height, plane) {
  const panelH = clamp(height * 0.155, 92, 132);
  const top = height - panelH;
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, top, width, panelH);
  ctx.fillStyle = PALETTE.dusterYellow;
  ctx.fillRect(0, top, width, 4);
  // Rivet line and a soft top shadow so the panel sits in the cockpit.
  const shadow = ctx.createLinearGradient(0, top, 0, top + 26);
  shadow.addColorStop(0, 'rgba(0,0,0,0.4)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, top + 4, width, 26);
  ctx.fillStyle = PALETTE.panelEdge;
  for (let rx = 18; rx < width; rx += 46) {
    ctx.beginPath();
    ctx.arc(rx, top + 13, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const cy = top + panelH * 0.56;
  const r = panelH * 0.36;
  const speedKt = plane.speedKt ?? 0;
  const altFt = plane.altFt ?? (plane.altM ?? 0) * CONVERT.mToFt;
  const heading = plane.headingDeg ?? ((plane.headingRad ?? 0) * CONVERT.radToDeg + 360) % 360;
  const stallKt = plane.stallSpeedKt ?? 47;
  const slots = 8;
  const slotX = (i) => (width / slots) * (i + 0.5);

  gauge(ctx, slotX(0), cy, r, 'KNOTS', String(Math.round(speedKt)),
    speedKt / 160, [
      { from: 0, to: stallKt / 160, colour: PALETTE.dialArcRed },
      { from: stallKt / 160, to: 0.72, colour: PALETTE.dialArcGreen },
      { from: 0.72, to: 1, colour: PALETTE.dialArcAmber },
    ]);
  gauge(ctx, slotX(1), cy, r, 'FEET', String(Math.round(altFt)),
    (altFt % 1000) / 1000, [
      { from: 0, to: 0.12, colour: PALETTE.dialArcRed },
    ]);
  drawCompass(ctx, slotX(2), cy, r, heading);
  gauge(ctx, slotX(3), cy, r, 'VERT FPM', String(Math.round((plane.verticalSpeedFpm ?? 0) / 10) * 10),
    0.5 + clamp((plane.verticalSpeedFpm ?? 0) / 2400, -0.5, 0.5), [
      { from: 0.46, to: 0.54, colour: PALETTE.dialArcGreen },
    ]);
  gauge(ctx, slotX(4), cy, r, 'THROTTLE', `${Math.round((plane.throttle ?? 0) * 100)}%`,
    plane.throttle ?? 0, [
      { from: 0.85, to: 1, colour: PALETTE.dialArcRed },
    ]);
  gauge(ctx, slotX(5), cy, r, 'FUEL GAL', String(Math.round(plane.fuelGal ?? 0)),
    (plane.fuelGal ?? 0) / 46, [
      { from: 0, to: 0.18, colour: PALETTE.dialArcRed },
    ]);
  gauge(ctx, slotX(6), cy, r, 'CHEM GAL', String(Math.round(plane.loadGal ?? plane.chemicalGal ?? 0)),
    (plane.loadGal ?? plane.chemicalGal ?? 0) / 400, [
      { from: 0.55, to: 1, colour: PALETTE.dialArcGreen },
    ]);
  gauge(ctx, slotX(7), cy, r, 'HEAT', `${Math.round((plane.heat ?? 0) * 100)}%`,
    plane.heat ?? 0, [
      { from: 0.62, to: 0.85, colour: PALETTE.dialArcAmber },
      { from: 0.85, to: 1, colour: PALETTE.dialArcRed },
    ]);

  // Warning lamps ride above the dials, where a glance catches them.
  const lampY = top + 15;
  const lampR = clamp(panelH * 0.06, 6, 8);
  lamp(ctx, width * 0.375, lampY, lampR, 'STALL', PALETTE.lampRed, Boolean(plane.stalled));
  lamp(ctx, width * 0.455, lampY, lampR, 'HEAT', PALETTE.lampAmber, (plane.heat ?? 0) > 0.85);
  lamp(ctx, width * 0.525, lampY, lampR, 'SPRAY', PALETTE.lampGreen, Boolean(plane.sprayOn));
  lamp(ctx, width * 0.605, lampY, lampR, 'FUEL', PALETTE.lampAmber, (plane.fuelGal ?? 99) < 8);
  ctx.restore();
}

function drawCompass(ctx, cx, cy, radius, headingDegValue) {
  ctx.fillStyle = PALETTE.dialFace;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const points = ['N', 'E', 'S', 'W'];
  ctx.fillStyle = PALETTE.dialInk;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 - (headingDegValue * CONVERT.degToRad) - Math.PI / 2;
    if (i % 3 === 0) {
      ctx.font = `900 ${radius * 0.33}px ${FONT.body}`;
      ctx.fillText(points[i / 3], cx + Math.cos(a) * radius * 0.63, cy + Math.sin(a) * radius * 0.63);
    } else {
      ctx.strokeStyle = PALETTE.dialInk;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * radius * 0.78, cy + Math.sin(a) * radius * 0.78);
      ctx.lineTo(cx + Math.cos(a) * radius * 0.88, cy + Math.sin(a) * radius * 0.88);
      ctx.stroke();
    }
  }
  // Fixed lubber line at the top: the heading the nose actually holds.
  ctx.fillStyle = PALETTE.dialNeedle;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - radius + 3);
  ctx.lineTo(cx + 6, cy - radius + 3);
  ctx.lineTo(cx, cy - radius + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.dialInk;
  ctx.font = `900 ${radius * 0.38}px ${FONT.mono}`;
  ctx.fillText(String(Math.round(headingDegValue)).padStart(3, '0'), cx, cy + radius * 0.1);
  ctx.font = `700 ${radius * 0.25}px ${FONT.body}`;
  ctx.fillText('HDG', cx, cy + radius * 0.42);
  ctx.textBaseline = 'alphabetic';
}

// Artificial-horizon mini dial for the approach screen, where bank and
// pitch need reading at a glance against the strip lights.
export function drawAttitudeDial(ctx, cx, cy, radius, bankRad, pitchRad) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-bankRad);
  const pitchPx = clamp(pitchRad, -0.5, 0.5) * radius * 1.5;
  ctx.fillStyle = PALETTE.skyMid;
  ctx.fillRect(-radius * 1.5, -radius * 1.5 + pitchPx, radius * 3, radius * 1.5);
  ctx.fillStyle = PALETTE.alfalfa;
  ctx.fillRect(-radius * 1.5, pitchPx, radius * 3, radius * 1.5);
  ctx.fillStyle = PALETTE.paper;
  ctx.fillRect(-radius * 1.5, pitchPx - 1.5, radius * 3, 3);
  ctx.restore();
  ctx.strokeStyle = PALETTE.dusterYellow;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.62, cy);
  ctx.lineTo(cx - radius * 0.2, cy);
  ctx.lineTo(cx, cy + radius * 0.14);
  ctx.lineTo(cx + radius * 0.2, cy);
  ctx.lineTo(cx + radius * 0.62, cy);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
}
