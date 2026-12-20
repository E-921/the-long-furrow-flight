// Particle pool for the spray plume, strip dust and engine smoke.
// One fixed pool, allocated once: a spray pass at 60 fps must not churn
// garbage while the field grid is being painted. Particles live in world
// metres (x east, y up, z north) so wind drift is honest — the plume lands
// where the wind puts it, which is the whole scoring problem of the game.
//
// Emitters take the plane state plus opts { count, windKt, windDirRad, heat }.
// drawParticles(ctx, cam, width, height, system) paints far-to-near.

import { CONVERT, PALETTE, clamp } from './config.js';
import { projectPoint } from './camera.js';

export const PARTICLE_KIND = { spray: 0, dust: 1, smoke: 2 };

const KIND_STYLE = [
  { colour: PALETTE.sprayMist, gravityMs2: -2.6, dragPerS: 0.55, growPerS: 2.6 },
  { colour: PALETTE.dust, gravityMs2: -0.7, dragPerS: 0.8, growPerS: 1.8 },
  { colour: PALETTE.smoke, gravityMs2: 1.1, dragPerS: 0.45, growPerS: 2.2 },
];

export function createParticleSystem(capacity = 900) {
  const pool = [];
  for (let i = 0; i < capacity; i += 1) {
    pool.push({
      active: false, kind: 0,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      lifeS: 0, maxLifeS: 1, sizeM: 1, alpha: 0.5, seed: i * 0.6180339887 % 1,
    });
  }
  return { pool, capacity, cursor: 0, activeCount: 0, emitAccumulator: 0 };
}

function spawn(system, kind, x, y, z, vx, vy, vz, lifeS, sizeM, alpha) {
  // Round-robin reuse: the oldest slot is overwritten first, so a long
  // spray pass thins its own tail instead of dropping new droplets.
  for (let tries = 0; tries < system.capacity; tries += 1) {
    const p = system.pool[system.cursor];
    system.cursor = (system.cursor + 1) % system.capacity;
    if (!p.active) {
      p.active = true;
      p.kind = kind;
      p.x = x; p.y = y; p.z = z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.lifeS = 0;
      p.maxLifeS = lifeS;
      p.sizeM = sizeM;
      p.alpha = alpha;
      system.activeCount += 1;
      return p;
    }
  }
  return null;
}

// Deterministic spread from the particle seed, so posed screenshots render
// the same plume every time instead of depending on Math.random.
function spread(seed, salt) {
  const v = Math.sin((seed + salt) * 127.1) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

function windMs(opts) {
  const ms = (opts.windKt ?? 0) * CONVERT.ktToMs;
  const dir = opts.windDirRad ?? 0;
  return { east: -Math.sin(dir) * ms, north: -Math.cos(dir) * ms };
}

// Spray off the boom: emitted along the full boom width behind the wing,
// thrown down and back, then surrendered to the wind. Call every step while
// spraying; opts.ratePerS (default 260) is integrated against opts.dt.
export function emitSpray(system, plane, opts = {}) {
  const dt = opts.dt ?? 1 / 60;
  system.emitAccumulator += (opts.ratePerS ?? 260) * dt;
  const count = Math.floor(system.emitAccumulator);
  system.emitAccumulator -= count;
  const wind = windMs(opts);
  const sinH = Math.sin(plane.headingRad);
  const cosH = Math.cos(plane.headingRad);
  const boomHalfM = opts.boomHalfM ?? 9.5; // tip to tip is the swath width
  const speedMs = plane.speedMs ?? (plane.speedKt ?? 78) * CONVERT.ktToMs;
  for (let i = 0; i < count; i += 1) {
    const slot = system.pool[system.cursor];
    const across = spread(slot.seed, i * 0.37) * boomHalfM;
    const jitter = spread(slot.seed, i * 1.13 + 4);
    const x = plane.x + cosH * across - sinH * 3.2;
    const z = plane.z - sinH * across - cosH * 3.2;
    const y = Math.max(plane.altM - 1.4, 0.4);
    spawn(
      system, PARTICLE_KIND.spray, x, y, z,
      sinH * speedMs * 0.42 + wind.east * 0.35 + jitter * 0.8,
      -3.4 - Math.abs(jitter) * 1.6,
      cosH * speedMs * 0.42 + wind.north * 0.35 + jitter * 0.8,
      1.5 + Math.abs(spread(slot.seed, i + 9)) * 0.9,
      0.85 + Math.abs(jitter) * 0.7,
      0.34,
    );
  }
  return count;
}

// Dust kicked up rolling on the dirt strip, or blasted off a low pass over
// a dry headland. opts.strength scales count and throw.
export function emitDust(system, plane, opts = {}) {
  const strength = clamp(opts.strength ?? 1, 0, 2);
  const count = Math.round((opts.count ?? 6) * strength);
  const wind = windMs(opts);
  const sinH = Math.sin(plane.headingRad);
  const cosH = Math.cos(plane.headingRad);
  for (let i = 0; i < count; i += 1) {
    const slot = system.pool[system.cursor];
    const side = spread(slot.seed, i * 0.71) * 2.6;
    spawn(
      system, PARTICLE_KIND.dust,
      plane.x + cosH * side - sinH * 4,
      0.5 + Math.abs(spread(slot.seed, i + 2)) * 1.2,
      plane.z - sinH * side - cosH * 4,
      -sinH * 3.5 * strength + wind.east * 0.6 + side * 0.4,
      1.1 + strength * 1.3,
      -cosH * 3.5 * strength + wind.north * 0.6,
      1.1 + Math.abs(spread(slot.seed, i + 5)) * 0.8,
      1.3, 0.3,
    );
  }
  return count;
}

// Exhaust smoke: a wisp at cruise, a dark trail when the heat gauge is in
// the red — the visible price of holding full throttle up the climb.
export function emitSmoke(system, plane, opts = {}) {
  const heat = clamp(opts.heat ?? plane.heat ?? 0.3, 0, 1.1);
  const dt = opts.dt ?? 1 / 60;
  const rate = heat > 0.88 ? 90 : heat > 0.65 ? 34 : 10;
  const count = Math.max(heat > 0.88 ? 1 : 0, Math.round(rate * dt));
  const wind = windMs(opts);
  const sinH = Math.sin(plane.headingRad);
  const cosH = Math.cos(plane.headingRad);
  const speedMs = plane.speedMs ?? (plane.speedKt ?? 78) * CONVERT.ktToMs;
  for (let i = 0; i < count; i += 1) {
    const slot = system.pool[system.cursor];
    const jitter = spread(slot.seed, i * 2.3 + 7);
    spawn(
      system, PARTICLE_KIND.smoke,
      plane.x + sinH * 4.6 + cosH * jitter * 0.5,
      plane.altM - 0.6,
      plane.z + cosH * 4.6 - sinH * jitter * 0.5,
      sinH * speedMs * 0.55 + wind.east * 0.3,
      0.6 + heat * 0.8,
      cosH * speedMs * 0.55 + wind.north * 0.3,
      0.9 + heat * 0.9,
      0.55 + heat * 0.5,
      heat > 0.88 ? 0.42 : 0.2,
    );
  }
  return count;
}

export function stepParticles(system, dt, opts = {}) {
  const wind = windMs(opts);
  let active = 0;
  for (const p of system.pool) {
    if (!p.active) continue;
    p.lifeS += dt;
    if (p.lifeS >= p.maxLifeS) {
      p.active = false;
      continue;
    }
    const style = KIND_STYLE[p.kind];
    const drag = Math.exp(-style.dragPerS * dt);
    // Airborne particles converge on the wind; that convergence IS drift.
    p.vx = wind.east + (p.vx - wind.east) * drag;
    p.vz = wind.north + (p.vz - wind.north) * drag;
    p.vy = p.vy * drag + style.gravityMs2 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.sizeM += style.growPerS * dt;
    if (p.y < 0.25) {
      // Spray that reaches the crop is done; dust and smoke hug the ground.
      if (p.kind === PARTICLE_KIND.spray) {
        p.lifeS = Math.max(p.lifeS, p.maxLifeS - 0.22);
      }
      p.y = 0.25;
      p.vy = Math.max(p.vy, 0);
    }
    active += 1;
  }
  system.activeCount = active;
  return system;
}

export function clearParticles(system) {
  for (const p of system.pool) p.active = false;
  system.activeCount = 0;
  system.emitAccumulator = 0;
  return system;
}

export function drawParticles(ctx, cam, width, height, system) {
  if (!system || system.activeCount === 0) return;
  const visible = [];
  for (const p of system.pool) {
    if (!p.active) continue;
    const projected = projectPoint(cam, p.x, p.y, p.z, width, height);
    if (projected && projected.visible) visible.push({ p, projected });
  }
  visible.sort((a, b) => b.projected.depth - a.projected.depth);
  ctx.save();
  for (const { p, projected } of visible) {
    const lifeT = p.lifeS / p.maxLifeS;
    const fade = lifeT < 0.15 ? lifeT / 0.15 : 1 - (lifeT - 0.15) / 0.85;
    const radius = Math.max(1.2, p.sizeM * projected.scale * 0.5);
    ctx.globalAlpha = clamp(p.alpha * fade, 0, 0.85);
    ctx.fillStyle = KIND_STYLE[p.kind].colour;
    ctx.beginPath();
    ctx.arc(projected.x, projected.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
