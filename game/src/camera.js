// Chase camera and pseudo-3D projection for the patchwork fields.
// The camera trails behind and above the duster, easing its heading so a
// steep turn over the headland sweeps the field grid instead of snapping it.
// World: x east, z north, y up (metres). Heading is compass radians.
//
// cam = { x, y, z, headingRad, pitchRad, fovRad, rollRad }
//   pitchRad positive = looking down toward the fields.
// projectPoint returns { x, y, scale, depth, visible } in canvas pixels,
// where scale is pixels per metre at that depth (size sprites with it),
// or null when the point is behind the near plane.

import { VIEW, clamp, damp, dampAngle, wrapAngle } from './config.js';

export function createCamera(overrides = {}) {
  return {
    x: 0,
    y: VIEW.chaseUpM + 42,
    z: -VIEW.chaseBackM,
    headingRad: 0,
    pitchRad: 0.18,
    rollRad: 0,
    fovRad: VIEW.fovRad,
    shake: 0, // 0..1, set by impacts/stall buffet; decays in updateCamera
    timeS: 0,
    ...overrides,
  };
}

// Place the camera for a posed shot (cover/approach screenshots) without
// waiting for the smoothing to settle: snap, then updateCamera takes over.
export function snapCameraToPlane(cam, plane, opts = {}) {
  const backM = opts.backM ?? VIEW.chaseBackM;
  const upM = opts.upM ?? VIEW.chaseUpM;
  cam.headingRad = plane.headingRad;
  cam.x = plane.x - Math.sin(plane.headingRad) * backM;
  cam.z = plane.z - Math.cos(plane.headingRad) * backM;
  cam.y = plane.altM + upM;
  cam.pitchRad = Math.atan2(upM, backM + VIEW.lookAheadM * 0.35);
  cam.rollRad = (plane.bankRad ?? 0) * 0.35;
  return cam;
}

// Follow the plane. opts: { backM, upM, lookAheadM, stiffness } — a tighter
// stiffness for the landing approach, looser for the wide contract board.
export function updateCamera(cam, plane, dt = 1 / 60, opts = {}) {
  const backM = opts.backM ?? VIEW.chaseBackM;
  const upM = opts.upM ?? VIEW.chaseUpM;
  const lookAheadM = opts.lookAheadM ?? VIEW.lookAheadM;
  const tau = opts.stiffness ?? 0.32;
  cam.timeS += dt;

  // Heading lags the plane in a turn, then catches up on the next pass;
  // the lag is what makes the field grid swing like a board being turned.
  cam.headingRad = dampAngle(cam.headingRad, plane.headingRad, tau * 1.15, dt);
  const targetX = plane.x - Math.sin(cam.headingRad) * backM;
  const targetZ = plane.z - Math.cos(cam.headingRad) * backM;
  const targetY = Math.max(plane.altM + upM, 4.5); // never bury the lens in wheat
  cam.x = damp(cam.x, targetX, tau, dt);
  cam.z = damp(cam.z, targetZ, tau, dt);
  cam.y = damp(cam.y, targetY, tau * 1.3, dt);

  // Pitch aims past the plane at the field ahead; climbing shallows it,
  // a steep descent on approach steepens it so the strip stays in frame.
  const aimY = plane.altM + Math.sin(plane.pitchRad ?? 0) * lookAheadM * 0.4;
  const pitchTarget = clamp(
    Math.atan2(cam.y - aimY, backM + lookAheadM), -0.12, 0.62,
  );
  cam.pitchRad = damp(cam.pitchRad, pitchTarget, tau * 1.4, dt);
  // Partial roll with the bank: the horizon tilts, but never fully, or the
  // patchwork stops reading as a board.
  cam.rollRad = damp(cam.rollRad, (plane.bankRad ?? 0) * 0.38, tau, dt);
  cam.shake = Math.max(0, cam.shake - dt * 1.8);
  return cam;
}

// World point -> camera space: right / up / forward in metres.
// Terrain clipping works in this space before any perspective divide.
export function toCameraSpace(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const sinH = Math.sin(cam.headingRad);
  const cosH = Math.cos(cam.headingRad);
  const right = dx * cosH - dz * sinH;
  const forwardFlat = dx * sinH + dz * cosH;
  const cosP = Math.cos(cam.pitchRad);
  const sinP = Math.sin(cam.pitchRad);
  // Pitch down rotates the forward axis toward the ground.
  const forward = forwardFlat * cosP - dy * sinP;
  const up = forwardFlat * sinP + dy * cosP;
  return { right, up, forward };
}

export function focalPx(cam, width) {
  return (width / 2) / Math.tan(cam.fovRad / 2);
}

// Camera-space point -> canvas pixels. Caller guarantees forward > near.
export function projectCameraSpace(cam, point, width, height) {
  const focal = focalPx(cam, width);
  const scale = focal / point.forward;
  let sx = width / 2 + point.right * scale;
  let sy = height * VIEW.horizonRatio - point.up * scale;
  if (cam.rollRad) {
    const cx = width / 2;
    const cy = height * VIEW.horizonRatio;
    const cosR = Math.cos(-cam.rollRad);
    const sinR = Math.sin(-cam.rollRad);
    const ox = sx - cx;
    const oy = sy - cy;
    sx = cx + ox * cosR - oy * sinR;
    sy = cy + ox * sinR + oy * cosR;
  }
  if (cam.shake > 0) {
    // Deterministic buffet, not random jitter: screenshots stay reproducible.
    sx += Math.sin(cam.timeS * 61) * cam.shake * 5;
    sy += Math.cos(cam.timeS * 53) * cam.shake * 4;
  }
  return { x: sx, y: sy, scale, depth: point.forward, visible: true };
}

export function projectPoint(cam, x, y, z, width, height) {
  const point = toCameraSpace(cam, x, y, z);
  if (point.forward < VIEW.nearM) return null;
  const projected = projectCameraSpace(cam, point, width, height);
  projected.visible = projected.x > -width * 0.35 && projected.x < width * 1.35
    && projected.y > -height * 0.35 && projected.y < height * 1.35;
  return projected;
}

// Clip a world-space polygon (array of [x, y, z]) against the near plane in
// camera space, then project. Returns canvas points or null if nothing is
// in front — this is what stops field quads smearing across the screen
// when the plane banks low over a grid line.
export function projectPolygon(cam, corners, width, height) {
  let poly = corners.map(([x, y, z]) => toCameraSpace(cam, x, y, z));
  const clipped = [];
  for (let i = 0; i < poly.length; i += 1) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = cur.forward >= VIEW.nearM;
    const prevIn = prev.forward >= VIEW.nearM;
    if (curIn !== prevIn) {
      const t = (VIEW.nearM - prev.forward) / (cur.forward - prev.forward);
      clipped.push({
        right: prev.right + (cur.right - prev.right) * t,
        up: prev.up + (cur.up - prev.up) * t,
        forward: VIEW.nearM,
      });
    }
    if (curIn) clipped.push(cur);
  }
  poly = clipped;
  if (poly.length < 3) return null;
  return poly.map((point) => projectCameraSpace(cam, point, width, height));
}

// Mean depth of a world point, for painter sorting without a full project.
export function depthOf(cam, x, y, z) {
  return toCameraSpace(cam, x, y, z).forward;
}

// Screen-space horizon line for sky painting: where level ground vanishes,
// given camera pitch and roll. Returns y at the left and right edges.
export function horizonLine(cam, width, height) {
  const focal = focalPx(cam, width);
  // Matches projectCameraSpace at infinite depth: pitching down lifts the
  // horizon toward the top of the frame.
  const centreY = height * VIEW.horizonRatio - Math.tan(cam.pitchRad) * focal;
  const tilt = Math.tan(-cam.rollRad) * (width / 2);
  return { leftY: centreY + tilt, rightY: centreY - tilt, centreY };
}

// Bearing from the plane to a world target, relative to its nose:
// 0 dead ahead, positive to the right. Drives gate arrows and PAPI logic.
export function relativeBearingRad(plane, x, z) {
  const worldBearing = Math.atan2(x - plane.x, z - plane.z);
  return wrapAngle(worldBearing - plane.headingRad);
}

export function distanceM(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}
