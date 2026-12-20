// Terrain rendering: the patchwork IS the board. Rectangular wheat, alfalfa,
// umber and irrigation-teal fields on a 400 m grid, centre-pivot circles,
// gravel section roads, grain elevators for scale, the dirt strip with edge
// and PAPI lights, and lit spray gate rings ahead of the plane.
// Everything is projected from world metres through camera.js; ground
// polygons are clipped at the near plane so banking low never smears.
//
// state = {
//   plane, timeS, dusk (0 midday .. 1 last light),
//   gates: [{ x, z, altM, radiusM, headingRad, status, label }],
//   strip: { x, z, headingRad, lengthM, widthM },
//   targetCell: { cellX, cellZ }  // contract field, outlined in gold
// }
// Gates and strip fall back to sensible defaults ahead of / under the plane.

import {
  PALETTE, VIEW, WORLD, clamp, hashCell, lerp, mixColour,
} from './config.js';
import {
  horizonLine, projectCameraSpace, projectPoint, projectPolygon, toCameraSpace,
} from './camera.js';

export const FIELD_CROPS = [
  { id: 'wheat', fill: PALETTE.wheat, furrow: PALETTE.wheatDark, weight: 0.3 },
  { id: 'alfalfa', fill: PALETTE.alfalfa, furrow: PALETTE.alfalfaDark, weight: 0.27 },
  { id: 'umber', fill: PALETTE.umber, furrow: PALETTE.umberDark, weight: 0.18 },
  { id: 'irrigation', fill: PALETTE.irrigationTeal, furrow: PALETTE.irrigationTealDark, weight: 0.15 },
  { id: 'fallow', fill: PALETTE.fallow, furrow: PALETTE.fallowDark, weight: 0.1 },
];

export function cropForCell(cellX, cellZ) {
  let roll = hashCell(cellX, cellZ, 11);
  for (const crop of FIELD_CROPS) {
    if (roll < crop.weight) return crop;
    roll -= crop.weight;
  }
  return FIELD_CROPS[0];
}

export function cellHasPivot(cellX, cellZ) {
  return hashCell(cellX, cellZ, 23) < WORLD.pivotChance;
}

function tracePoints(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function fillWorldPolygon(ctx, cam, width, height, corners, fillStyle) {
  const points = projectPolygon(cam, corners, width, height);
  if (!points) return false;
  tracePoints(ctx, points);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  return true;
}

// Segment stroke with near-plane clipping in camera space, so furrow and
// road lines survive right up to the moment they pass under the wing.
function strokeWorldSegment(ctx, cam, width, height, a, b, style, lineWidth) {
  let pa = toCameraSpace(cam, a[0], a[1], a[2]);
  let pb = toCameraSpace(cam, b[0], b[1], b[2]);
  if (pa.forward < VIEW.nearM && pb.forward < VIEW.nearM) return;
  if (pa.forward < VIEW.nearM || pb.forward < VIEW.nearM) {
    const t = (VIEW.nearM - pa.forward) / (pb.forward - pa.forward);
    const mid = {
      right: lerp(pa.right, pb.right, t),
      up: lerp(pa.up, pb.up, t),
      forward: VIEW.nearM,
    };
    if (pa.forward < VIEW.nearM) pa = mid; else pb = mid;
  }
  const sa = projectCameraSpace(cam, pa, width, height);
  const sb = projectCameraSpace(cam, pb, width, height);
  ctx.strokeStyle = style;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(sa.x, sa.y);
  ctx.lineTo(sb.x, sb.y);
  ctx.stroke();
}

export function drawSky(ctx, cam, width, height, dusk = 0, timeS = 0) {
  const horizon = horizonLine(cam, width, height);
  const top = mixColour(PALETTE.skyTop, PALETTE.skyDuskTop, dusk);
  const mid = mixColour(PALETTE.skyMid, PALETTE.skyDuskMid, dusk);
  const low = mixColour(PALETTE.skyHorizon, PALETTE.skyDuskHorizon, dusk);
  const gradient = ctx.createLinearGradient(0, 0, 0, Math.max(horizon.centreY, 1));
  gradient.addColorStop(0, top);
  gradient.addColorStop(0.62, mid);
  gradient.addColorStop(1, low);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // Sun in the west, sinking as dusk rises; it slides across the frame as
  // the plane turns, which sells heading better than any compass rose.
  const sunBearing = -Math.PI / 2 - cam.headingRad;
  const wrapped = Math.atan2(Math.sin(sunBearing), Math.cos(sunBearing));
  if (Math.abs(wrapped) < 1.25) {
    const sunX = width / 2 + Math.tan(wrapped) * (width / 2) / Math.tan(cam.fovRad / 2);
    const sunY = horizon.centreY - lerp(height * 0.34, height * 0.045, dusk);
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
    glow.addColorStop(0, 'rgba(255,243,196,0.95)');
    glow.addColorStop(0.18, 'rgba(255,214,120,0.55)');
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, lerp(24, 34, dusk), 0, Math.PI * 2);
    ctx.fill();
  }

  // Flat-bottomed prairie cumulus, parallaxed by heading, drifting slowly.
  ctx.fillStyle = PALETTE.cloud;
  for (let i = 0; i < 13; i += 1) {
    const seed = hashCell(i, 7, 41);
    const drift = ((seed + timeS * 0.0016 + cam.headingRad / (Math.PI * 2)) % 1 + 1) % 1;
    const cx = drift * (width + 360) - 180;
    const cy = height * (0.06 + hashCell(i, 3, 43) * 0.2);
    const w = 90 + seed * 170;
    const h = w * 0.24;
    ctx.globalAlpha = 0.5 + seed * 0.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - w * 0.24, cy + h * 0.16, w / 3.4, h / 2.4, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.26, cy + h * 0.12, w / 3.8, h / 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Haze band where the patchwork gives up and becomes distance.
  const haze = ctx.createLinearGradient(0, horizon.centreY - 46, 0, horizon.centreY + 30);
  haze.addColorStop(0, 'rgba(207,228,221,0)');
  haze.addColorStop(0.72, `rgba(207,228,221,${0.5 + dusk * 0.2})`);
  haze.addColorStop(1, 'rgba(207,228,221,0)');
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.moveTo(0, horizon.leftY - 46);
  ctx.lineTo(width, horizon.rightY - 46);
  ctx.lineTo(width, horizon.rightY + 30);
  ctx.lineTo(0, horizon.leftY + 30);
  ctx.closePath();
  ctx.fill();
}

function fieldCorners(cellX, cellZ) {
  const s = WORLD.fieldSizeM;
  const x0 = cellX * s;
  const z0 = cellZ * s;
  return [[x0, 0, z0], [x0 + s, 0, z0], [x0 + s, 0, z0 + s], [x0, 0, z0 + s]];
}

function drawFieldCell(ctx, cam, width, height, cellX, cellZ, depth, dusk, timeS) {
  const crop = cropForCell(cellX, cellZ);
  const corners = fieldCorners(cellX, cellZ);
  const hazeT = clamp((depth - 1500) / (VIEW.farM - 1500), 0, 0.78);
  const shade = 0.94 + hashCell(cellX, cellZ, 31) * 0.1 - dusk * 0.16;
  const shaded = shade < 1 ? mixColour(crop.fill, '#3a2c1c', (1 - shade) * 0.55) : crop.fill;
  const fill = mixColour(shaded, PALETTE.haze, hazeT);
  if (!fillWorldPolygon(ctx, cam, width, height, corners, fill)) return;

  if (depth < 1900) {
    const points = projectPolygon(cam, corners, width, height);
    if (points) {
      tracePoints(ctx, points);
      ctx.strokeStyle = 'rgba(60,95,46,0.55)';
      ctx.lineWidth = depth < 700 ? 2.4 : 1.2;
      ctx.stroke();
    }
  }
  // Furrows on near fields: the lines a spray pass actually follows.
  if (depth < 1500 && crop.id !== 'alfalfa') {
    const s = WORLD.fieldSizeM;
    const alongX = hashCell(cellX, cellZ, 37) < 0.5;
    ctx.globalAlpha = clamp(1 - depth / 1500, 0.15, 0.75);
    for (let i = 1; i < 8; i += 1) {
      const off = (i / 8) * s;
      const a = alongX ? [cellX * s, 0, cellZ * s + off] : [cellX * s + off, 0, cellZ * s];
      const b = alongX ? [(cellX + 1) * s, 0, cellZ * s + off] : [cellX * s + off, 0, (cellZ + 1) * s];
      strokeWorldSegment(ctx, cam, width, height, a, b, crop.furrow, depth < 600 ? 2 : 1.1);
    }
    ctx.globalAlpha = 1;
  }
  if (cellHasPivot(cellX, cellZ)) drawPivotCircle(ctx, cam, width, height, cellX, cellZ, depth, timeS);
}

function drawPivotCircle(ctx, cam, width, height, cellX, cellZ, depth, timeS) {
  const s = WORLD.fieldSizeM;
  const cx = (cellX + 0.5) * s;
  const cz = (cellZ + 0.5) * s;
  const radius = s * 0.42;
  const ring = [];
  for (let i = 0; i < 30; i += 1) {
    const a = (i / 30) * Math.PI * 2;
    ring.push([cx + Math.cos(a) * radius, 0.4, cz + Math.sin(a) * radius]);
  }
  const hazeT = clamp((depth - 1500) / (VIEW.farM - 1500), 0, 0.7);
  fillWorldPolygon(
    ctx, cam, width, height, ring,
    mixColour(PALETTE.irrigationTeal, PALETTE.haze, hazeT),
  );
  if (depth < 1700) {
    // The irrigation arm, creeping around at its real, glacial pace.
    const armAngle = hashCell(cellX, cellZ, 53) * Math.PI * 2 + timeS * 0.012;
    const tip = [cx + Math.cos(armAngle) * radius, 3.2, cz + Math.sin(armAngle) * radius];
    strokeWorldSegment(ctx, cam, width, height, [cx, 3.2, cz], tip, '#e8e4d8', depth < 700 ? 3 : 1.6);
    for (let i = 1; i <= 4; i += 1) {
      const t = i / 4;
      const px = lerp(cx, tip[0], t);
      const pz = lerp(cz, tip[2], t);
      strokeWorldSegment(ctx, cam, width, height, [px, 3.2, pz], [px, 0.2, pz], 'rgba(232,228,216,0.8)', 1.2);
    }
    const centre = projectPoint(cam, cx, 4, cz, width, height);
    if (centre) {
      ctx.fillStyle = '#f2ecd9';
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, Math.max(2, centre.scale * 1.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function collectRoads(items, cam, width, height, centreX, centreZ, radiusCells, dusk) {
  const s = WORLD.fieldSizeM;
  const step = WORLD.roadEveryCells;
  const minCellX = Math.floor(centreX / s) - radiusCells;
  const maxCellX = Math.floor(centreX / s) + radiusCells;
  const minCellZ = Math.floor(centreZ / s) - radiusCells;
  const maxCellZ = Math.floor(centreZ / s) + radiusCells;
  const half = WORLD.roadWidthM / 2;
  const roadFill = mixColour(PALETTE.road, PALETTE.haze, 0.12 + dusk * 0.1);
  const pushQuad = (corners, cx, cz) => {
    const depth = toCameraSpace(cam, cx, 0, cz).forward;
    if (depth < -s || depth > VIEW.farM) return;
    items.push({
      depth,
      draw: (ctx) => {
        fillWorldPolygon(ctx, cam, width, height, corners, roadFill);
        // Centre dashes on the near stretch of gravel.
        if (depth < 1100) {
          const a = [(corners[0][0] + corners[3][0]) / 2, 0.3, (corners[0][2] + corners[3][2]) / 2];
          const b = [(corners[1][0] + corners[2][0]) / 2, 0.3, (corners[1][2] + corners[2][2]) / 2];
          const mid = [(a[0] + b[0]) / 2, 0.3, (a[2] + b[2]) / 2];
          strokeWorldSegment(ctx, cam, width, height, a, mid, PALETTE.roadLine, 1.6);
        }
      },
    });
  };
  for (let gx = Math.ceil(minCellX / step) * step; gx <= maxCellX; gx += step) {
    for (let cz = minCellZ; cz < maxCellZ; cz += 1) {
      const x = gx * s;
      const z0 = cz * s;
      pushQuad(
        [[x - half, 0.2, z0], [x + half, 0.2, z0], [x + half, 0.2, z0 + s], [x - half, 0.2, z0 + s]],
        x, z0 + s / 2,
      );
    }
  }
  for (let gz = Math.ceil(minCellZ / step) * step; gz <= maxCellZ; gz += step) {
    for (let cx = minCellX; cx < maxCellX; cx += 1) {
      const z = gz * s;
      const x0 = cx * s;
      pushQuad(
        [[x0, 0.2, z - half], [x0 + s, 0.2, z - half], [x0 + s, 0.2, z + half], [x0, 0.2, z + half]],
        x0 + s / 2, z,
      );
    }
  }
}

function drawElevatorCluster(ctx, cam, width, height, x, z, seed, dusk, timeS = 0) {
  const base = projectPoint(cam, x, 0, z, width, height);
  if (!base || !base.visible || base.depth > VIEW.farM) return;
  const px = base.scale; // pixels per metre here
  if (px < 0.012) return;
  const siloH = (26 + seed * 8) * px;
  const siloW = 7.5 * px;
  const shade = dusk * 0.22;
  ctx.save();
  ctx.translate(base.x, base.y);
  // Three silos with domed caps, headhouse behind, annex shed at the foot:
  // the silhouette every prairie pilot navigates by.
  for (let i = -1; i <= 1; i += 1) {
    const sx = i * siloW * 1.06;
    ctx.fillStyle = mixColour(i === 0 ? PALETTE.silo : PALETTE.siloShade, '#4a3a30', shade);
    ctx.fillRect(sx - siloW / 2, -siloH, siloW, siloH);
    ctx.beginPath();
    ctx.ellipse(sx, -siloH, siloW / 2, siloW * 0.34, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(90,80,70,0.35)';
    ctx.fillRect(sx + siloW * 0.18, -siloH, siloW * 0.2, siloH);
  }
  const headW = siloW * 1.5;
  const headH = siloH * 1.28;
  ctx.fillStyle = mixColour(PALETTE.elevatorWall, '#4a3a30', shade);
  ctx.fillRect(-headW / 2, -headH, headW, headH - siloH * 0.55);
  ctx.fillStyle = mixColour(PALETTE.elevatorRoof, '#38281f', shade);
  ctx.beginPath();
  ctx.moveTo(-headW * 0.62, -headH);
  ctx.lineTo(0, -headH - siloW * 0.85);
  ctx.lineTo(headW * 0.62, -headH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = mixColour(PALETTE.elevatorShade, '#4a3a30', shade);
  ctx.fillRect(siloW * 1.7, -siloH * 0.34, siloW * 1.9, siloH * 0.34);
  ctx.beginPath();
  ctx.moveTo(siloW * 1.6, -siloH * 0.34);
  ctx.lineTo(siloW * 2.65, -siloH * 0.52);
  ctx.lineTo(siloW * 3.7, -siloH * 0.34);
  ctx.closePath();
  ctx.fill();
  // Red obstruction beacon, blinking on the headhouse roof.
  if (Math.sin(seed * 40 + timeS * 2.1) > 0.25 && px > 0.05) {
    ctx.fillStyle = PALETTE.lampRed;
    ctx.beginPath();
    ctx.arc(0, -headH - siloW * 0.95, Math.max(2, px * 1.1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function collectElevators(items, cam, centreX, centreZ, radiusCells, dusk, width, height, timeS = 0) {
  const s = WORLD.fieldSizeM;
  const step = WORLD.elevatorEveryCells;
  const minGX = Math.floor((centreX / s - radiusCells) / step);
  const maxGX = Math.ceil((centreX / s + radiusCells) / step);
  const minGZ = Math.floor((centreZ / s - radiusCells) / step);
  const maxGZ = Math.ceil((centreZ / s + radiusCells) / step);
  for (let gx = minGX; gx <= maxGX; gx += 1) {
    for (let gz = minGZ; gz <= maxGZ; gz += 1) {
      const seed = hashCell(gx, gz, 67);
      if (seed < 0.42) continue; // not every section corner earned an elevator
      const x = gx * step * s + 90;
      const z = gz * step * s + 70;
      const depth = toCameraSpace(cam, x, 0, z).forward;
      if (depth < 30 || depth > VIEW.farM) continue;
      items.push({
        depth,
        draw: (ctx) => drawElevatorCluster(ctx, cam, width, height, x, z, seed, dusk, timeS),
      });
    }
  }
}

export function defaultStrip() {
  return {
    x: 0, z: 0, headingRad: 0,
    lengthM: WORLD.stripLengthM, widthM: WORLD.stripWidthM,
  };
}

function stripFrame(strip) {
  const sinH = Math.sin(strip.headingRad);
  const cosH = Math.cos(strip.headingRad);
  return {
    sinH, cosH,
    point(alongM, acrossM, upM = 0) {
      return [
        strip.x + sinH * alongM + cosH * acrossM,
        upM,
        strip.z + cosH * alongM - sinH * acrossM,
      ];
    },
  };
}

export function drawDirtStrip(ctx, cam, width, height, strip, plane, dusk = 0, timeS = 0) {
  const frame = stripFrame(strip);
  const halfL = strip.lengthM / 2;
  const halfW = strip.widthM / 2;
  const corners = [
    frame.point(-halfL, -halfW, 0.25), frame.point(-halfL, halfW, 0.25),
    frame.point(halfL, halfW, 0.25), frame.point(halfL, -halfW, 0.25),
  ];
  fillWorldPolygon(ctx, cam, width, height, corners,
    mixColour(PALETTE.dirtStrip, PALETTE.haze, 0.08 + dusk * 0.12));
  // Worn wheel tracks down the middle, darker where every landing rolls.
  for (const track of [-3.4, 3.4]) {
    strokeWorldSegment(ctx, cam, width, height,
      frame.point(-halfL + 20, track, 0.35), frame.point(halfL - 20, track, 0.35),
      'rgba(90,64,40,0.55)', 3);
  }
  // Threshold piano keys and centreline dashes.
  for (let i = -2; i <= 2; i += 1) {
    const a = frame.point(-halfL + 14, i * 5.2 - 1.4, 0.4);
    const b = frame.point(-halfL + 44, i * 5.2 - 1.4, 0.4);
    const c = frame.point(-halfL + 44, i * 5.2 + 1.4, 0.4);
    const d = frame.point(-halfL + 14, i * 5.2 + 1.4, 0.4);
    fillWorldPolygon(ctx, cam, width, height, [a, b, c, d], PALETTE.stripMarking);
  }
  for (let along = -halfL + 90; along < halfL - 60; along += 84) {
    const a = frame.point(along, -0.9, 0.4);
    const b = frame.point(along + 38, -0.9, 0.4);
    const c = frame.point(along + 38, 0.9, 0.4);
    const d = frame.point(along, 0.9, 0.4);
    fillWorldPolygon(ctx, cam, width, height, [a, b, c, d], 'rgba(244,236,216,0.85)');
  }
  // Edge lights: amber globes that take over as the light fails.
  const glow = 0.35 + dusk * 0.65;
  for (let along = -halfL; along <= halfL; along += 72) {
    for (const side of [-halfW - 3, halfW + 3]) {
      const p = frame.point(along, side, 1.1);
      const projected = projectPoint(cam, p[0], p[1], p[2], width, height);
      if (!projected || !projected.visible) continue;
      const r = clamp(projected.scale * 0.85, 1.4, 7);
      ctx.globalAlpha = glow;
      ctx.fillStyle = PALETTE.stripLight;
      ctx.beginPath();
      ctx.arc(projected.x, projected.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = glow * 0.3;
      ctx.beginPath();
      ctx.arc(projected.x, projected.y, r * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  drawPapiLights(ctx, cam, width, height, strip, frame, plane);
}

// Four PAPI boxes left of the threshold: white/white/red/red is the 3-degree
// path home; all red and the duster is dragging it in through the wheat.
function drawPapiLights(ctx, cam, width, height, strip, frame, plane) {
  const threshold = frame.point(-strip.lengthM / 2 + 60, -strip.widthM / 2 - 16, 1.2);
  let whites = 2;
  if (plane) {
    const dist = Math.hypot(plane.x - threshold[0], plane.z - threshold[2]);
    const angleDeg = Math.atan2(Math.max(plane.altM, 0), Math.max(dist, 1)) * 180 / Math.PI;
    whites = angleDeg > 3.6 ? 4 : angleDeg > 3.2 ? 3 : angleDeg > 2.8 ? 2 : angleDeg > 2.4 ? 1 : 0;
  }
  for (let i = 0; i < 4; i += 1) {
    const p = frame.point(
      -strip.lengthM / 2 + 60, -strip.widthM / 2 - 10 - i * 4.5, 1.2,
    );
    const projected = projectPoint(cam, p[0], p[1], p[2], width, height);
    if (!projected || !projected.visible) continue;
    const r = clamp(projected.scale * 0.7, 1.6, 6);
    ctx.fillStyle = i < whites ? PALETTE.papiWhite : PALETTE.papiRed;
    ctx.strokeStyle = 'rgba(30,26,22,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(projected.x, projected.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function defaultGates(plane) {
  if (!plane) return [];
  const gates = [];
  for (let i = 0; i < 3; i += 1) {
    const dist = 380 + i * 420;
    gates.push({
      x: plane.x + Math.sin(plane.headingRad) * dist,
      z: plane.z + Math.cos(plane.headingRad) * dist,
      altM: Math.max(plane.altM, 16),
      radiusM: WORLD.gateRadiusM,
      headingRad: plane.headingRad,
      status: i === 0 ? 'active' : i === 1 ? 'next' : 'locked',
      label: String(i + 1),
    });
  }
  return gates;
}

export function drawGateRings(ctx, cam, width, height, gates, timeS = 0) {
  const sorted = [...gates].sort((a, b) => {
    const da = toCameraSpace(cam, a.x, a.altM ?? 20, a.z).forward;
    const db = toCameraSpace(cam, b.x, b.altM ?? 20, b.z).forward;
    return db - da;
  });
  for (const gate of sorted) {
    const radius = gate.radiusM ?? WORLD.gateRadiusM;
    const altM = gate.altM ?? 20;
    const heading = gate.headingRad ?? cam.headingRad;
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const colour = gate.status === 'active' ? PALETTE.gateActive
      : gate.status === 'next' ? PALETTE.gateNext
        : gate.status === 'done' ? PALETTE.gateDone : PALETTE.gateLocked;
    const centre = projectPoint(cam, gate.x, altM, gate.z, width, height);
    if (!centre || centre.depth > VIEW.farM) continue;
    const pulse = gate.status === 'active' ? 1 + Math.sin(timeS * 4.2) * 0.045 : 1;
    const points = [];
    for (let i = 0; i <= 44; i += 1) {
      const a = (i / 44) * Math.PI * 2;
      const px = gate.x + rightX * Math.cos(a) * radius * pulse;
      const pz = gate.z + rightZ * Math.cos(a) * radius * pulse;
      const py = altM + Math.sin(a) * radius * pulse;
      points.push(projectPoint(cam, px, py, pz, width, height));
    }
    ctx.save();
    if (gate.status === 'active') {
      ctx.shadowColor = colour;
      ctx.shadowBlur = 18;
    }
    ctx.globalAlpha = gate.status === 'locked' ? 0.5 : 0.96;
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(centre.scale * 0.85, 2, 13);
    ctx.lineCap = 'round';
    ctx.beginPath();
    let pen = false;
    for (const point of points) {
      if (!point) { pen = false; continue; }
      if (!pen) { ctx.moveTo(point.x, point.y); pen = true; } else ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Inner wash and chevrons at the bottom of the ring point the swath line.
    ctx.globalAlpha = gate.status === 'active' ? 0.1 : 0.05;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, radius * centre.scale, radius * centre.scale * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = colour;
    const chevronY = centre.y + radius * centre.scale * 0.78;
    const cw = clamp(centre.scale * 3.2, 4, 26);
    ctx.beginPath();
    ctx.moveTo(centre.x - cw, chevronY - cw * 0.5);
    ctx.lineTo(centre.x, chevronY + cw * 0.35);
    ctx.lineTo(centre.x + cw, chevronY - cw * 0.5);
    ctx.lineTo(centre.x, chevronY - cw * 0.05);
    ctx.closePath();
    ctx.fill();
    if (gate.label && centre.scale > 0.12) {
      ctx.font = `900 ${clamp(centre.scale * 9, 13, 54)}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(gate.label, centre.x, centre.y - radius * centre.scale - 8);
    }
    ctx.restore();
  }
}

export function drawPatchworkFields(ctx, cam, width, height, state = {}) {
  const plane = state.plane ?? null;
  const dusk = clamp(state.dusk ?? 0, 0, 1);
  const timeS = state.timeS ?? 0;
  drawSky(ctx, cam, width, height, dusk, timeS);

  const centreX = plane ? plane.x : cam.x;
  const centreZ = plane ? plane.z : cam.z;
  const s = WORLD.fieldSizeM;
  // Higher plane, wider board: radius grows with altitude, capped for cost.
  const radiusCells = Math.round(clamp(6 + (plane?.altM ?? 40) / 55, 6, 10));
  const centreCellX = Math.floor(centreX / s);
  const centreCellZ = Math.floor(centreZ / s);

  const ground = [];
  for (let cellX = centreCellX - radiusCells; cellX <= centreCellX + radiusCells; cellX += 1) {
    for (let cellZ = centreCellZ - radiusCells; cellZ <= centreCellZ + radiusCells; cellZ += 1) {
      const cx = (cellX + 0.5) * s;
      const cz = (cellZ + 0.5) * s;
      const space = toCameraSpace(cam, cx, 0, cz);
      if (space.forward < -s * 1.4 || space.forward > VIEW.farM) continue;
      if (Math.abs(space.right) > space.forward * 1.5 + 900) continue;
      ground.push({
        depth: space.forward,
        draw: (c) => drawFieldCell(c, cam, width, height, cellX, cellZ, space.forward, dusk, timeS),
      });
    }
  }
  collectRoads(ground, cam, width, height, centreX, centreZ, radiusCells, dusk);

  const strip = state.strip ?? defaultStrip();
  const stripDepth = toCameraSpace(cam, strip.x, 0, strip.z).forward;
  if (stripDepth > -strip.lengthM && stripDepth < VIEW.farM) {
    ground.push({
      depth: -1000000, // strip paints last among ground: it crosses the fields it sits on
      draw: (c) => drawDirtStrip(c, cam, width, height, strip, plane, dusk, timeS),
    });
  }
  if (state.targetCell) {
    const { cellX, cellZ } = state.targetCell;
    const corners = fieldCorners(cellX, cellZ).map(([x, , z]) => [x, 0.6, z]);
    const depth = toCameraSpace(cam, (cellX + 0.5) * s, 0, (cellZ + 0.5) * s).forward;
    ground.push({
      depth: depth - 1, // outline sits on its field, under anything nearer
      draw: (c) => {
        const points = projectPolygon(cam, corners, width, height);
        if (!points) return;
        tracePoints(c, points);
        c.strokeStyle = PALETTE.gateNext;
        c.lineWidth = 3 + Math.sin(timeS * 3.4) * 1.1;
        c.setLineDash([16, 10]);
        c.stroke();
        c.setLineDash([]);
      },
    });
  }

  // Painter's algorithm over the whole board: far fields first.
  ground.sort((a, b) => b.depth - a.depth);
  for (const item of ground) item.draw(ctx);

  const structures = [];
  collectElevators(structures, cam, centreX, centreZ, radiusCells, dusk, width, height, timeS);
  structures.sort((a, b) => b.depth - a.depth);
  for (const item of structures) item.draw(ctx);

  drawGateRings(ctx, cam, width, height, state.gates ?? defaultGates(plane), timeS);
}
