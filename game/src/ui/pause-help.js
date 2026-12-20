// pause-help.js — pause overlay + controls table for THE LONG FURROW.
// One screen, big type: how to fly, how to spray, how to land, and the
// current settings. No imports.
//
// drawPauseHelp(ctx, w, h, settings)
// settings: { muted, volume01, invertY, quality, paused, showHelp,
//             reducedMotion }   (all optional)
// CONTROLS: [{ keys, action, note }] — main may render its own list from
// this table so the help text and the input map never drift apart.

const P = {
  wheat: '#e8b13a', alfalfa: '#5d9c46', umber: '#7a4a2b', teal: '#2e7f86',
  sky: '#7fc4e8', ink: '#1d2733', paper: '#f6ecd7', red: '#c0392b',
};

export const CONTROLS = [
  { keys: 'W / S or ↑ / ↓', action: 'Pitch', note: 'nose up climbs, nose down dives' },
  { keys: 'A / D or ← / →', action: 'Bank & turn', note: 'steep bank at low speed stalls' },
  { keys: 'SHIFT / CTRL', action: 'Throttle up / down', note: 'full throttle heats the engine' },
  { keys: 'SPACE (hold)', action: 'Spray', note: 'only counts inside the swath' },
  { keys: 'Mouse hold', action: 'Spray (alt)', note: 'same valve, other hand' },
  { keys: 'G', action: 'Gear up / down', note: 'down before the strip, always' },
  { keys: 'F', action: 'Flaps', note: 'slower, steadier on final' },
  { keys: 'R', action: 'Radio call', note: 'wind check from the elevator' },
  { keys: 'M', action: 'Field chart', note: 'patchwork minimap overlay' },
  { keys: 'P or ESC', action: 'Pause', note: 'this screen' },
  { keys: 'H', action: 'Help', note: 'controls, any time' },
  { keys: 'ENTER', action: 'Confirm / start', note: 'engine, contract, next screen' },
];

export const FLYING_NOTES = [
  'Fly the lit gates low over the target field — three passes finish a contract.',
  'Wind bends the plume sideways: start each pass upwind of the swath.',
  'A full hopper bends the climb. Heavy and slow and steep is a stall.',
  'Two white, two red on the strip lights means you are on the glide.',
  'Land before the light or the fuel runs out — the divert strip costs bushels.',
];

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
function keyCap(ctx, x, y, label) {
  ctx.font = '900 19px system-ui, sans-serif';
  const kw = Math.max(54, ctx.measureText(label).width + 26);
  panel(ctx, x, y - 19, kw, 38, 9, P.ink, P.wheat, 2);
  text(ctx, label, x + kw / 2, y + 1, 19, '#ffffff', 'center', 900);
  return kw;
}
function toggle(ctx, x, y, w, label, value, on) {
  text(ctx, label, x, y, 20, P.ink, 'left', 700);
  panel(ctx, x + w - 118, y - 18, 118, 36, 18, on ? P.alfalfa : '#d8cdb2', P.umber, 2);
  text(ctx, value, x + w - 59, y + 1, 18, on ? '#ffffff' : P.umber, 'center', 900);
}

export function drawPauseHelp(ctx, w, h, settings = {}) {
  const s = settings || {};
  ctx.save();
  // Dim the frozen field behind the card.
  ctx.fillStyle = 'rgba(29,39,51,0.62)';
  ctx.fillRect(0, 0, w, h);
  const cw = Math.min(1060, w - 64), ch = Math.min(700, h - 56);
  const cx = (w - cw) / 2, cy = (h - ch) / 2;
  panel(ctx, cx, cy, cw, ch, 22, P.paper, P.ink, 4);
  ctx.fillStyle = P.wheat; ctx.fillRect(cx, cy, cw, 14);

  text(ctx, s.paused === false ? 'CONTROLS' : 'PAUSED', cx + 44, cy + 62, 56, P.ink, 'left', 900);
  text(ctx, 'THE LONG FURROW — crop-duster over the patchwork',
    cx + 46, cy + 106, 21, P.umber, 'left', 700);
  panel(ctx, cx + cw - 300, cy + 34, 256, 62, 12, P.ink, null);
  text(ctx, 'ESC — BACK TO FLYING', cx + cw - 172, cy + 66, 20, P.wheat, 'center', 900);

  // Controls table, two columns of six.
  const colW = (cw - 88 - 36) / 2;
  CONTROLS.forEach((c, i) => {
    const col = Math.floor(i / 6), rowIdx = i % 6;
    const x = cx + 44 + col * (colW + 36);
    const y = cy + 162 + rowIdx * 56;
    const kw = keyCap(ctx, x, y, c.keys);
    text(ctx, c.action, x + kw + 16, y - 11, 21, P.ink, 'left', 900);
    text(ctx, c.note, x + kw + 16, y + 15, 16, P.umber, 'left', 600);
  });

  // Flying notes strip.
  const ny = cy + 162 + 6 * 56 + 6;
  panel(ctx, cx + 44, ny, cw - 88, 92, 14, 'rgba(46,127,134,0.14)', P.teal, 2);
  text(ctx, 'HOW A CONTRACT GOES', cx + 68, ny + 26, 19, P.teal, 'left', 900);
  FLYING_NOTES.slice(0, 2).forEach((note, i) => {
    text(ctx, `•  ${note}`, cx + 68, ny + 56 + i * 28, 19, P.ink, 'left', 600);
  });

  // Settings row: sound, invert, quality, motion.
  const sy = ny + 92 + 34;
  const sw = (cw - 88 - 36) / 2;
  toggle(ctx, cx + 44, sy, sw, 'Sound', s.muted ? 'MUTED' : 'ON', !s.muted);
  toggle(ctx, cx + 44 + sw + 36, sy, sw, 'Invert pitch (Y)',
    s.invertY ? 'INVERTED' : 'NORMAL', Boolean(s.invertY));
  toggle(ctx, cx + 44, sy + 48, sw, 'Quality',
    String(s.quality || 'HIGH').toUpperCase(), String(s.quality || 'high') !== 'low');
  toggle(ctx, cx + 44 + sw + 36, sy + 48, sw, 'Reduced motion',
    s.reducedMotion ? 'ON' : 'OFF', Boolean(s.reducedMotion));
  if (s.volume01 != null) {
    text(ctx, `Volume ${Math.round(Math.max(0, Math.min(1, Number(s.volume01) || 0)) * 100)}%`,
      cx + cw / 2, cy + ch - 26, 18, P.umber, 'center', 700);
  }
  ctx.restore();
}
