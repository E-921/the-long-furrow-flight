// logbook-screen.js — graded logbook: S seal, score breakdown, recorder
// trace chart, feats fraction and season rank. Paper-and-ink, huge grade,
// legible at thumbnail size. No imports.
//
// drawLogbook(ctx, w, h, {
//   entries: [{ contractName, grade, score, acres, gallons, date, passes }],
//   feats: { done, total, recent: [names] } | array of done feat names,
//   rank: { title, season, bushels, nextAt } | string,
//   recorder: { grade, score, breakdown: [{ label, points, max }],
//               samples: [...] },
//   ghost: { grade, score, delta } | null,
//   drawTrace: (ctx, x, y, w, h, samples) => void   // optional callback
// }, drawTrace?)   // callback may also be the 5th argument
// Without a callback a built-in altitude/speed trace is drawn from
// recorder.samples ([{ altFt, speedKt }] or plain numbers).

const P = {
  wheat: '#e8b13a', alfalfa: '#5d9c46', umber: '#7a4a2b', teal: '#2e7f86',
  sky: '#7fc4e8', ink: '#1d2733', paper: '#f6ecd7', red: '#c0392b',
};
const GRADE_COLORS = { S: P.wheat, A: P.alfalfa, B: P.teal, C: P.umber, D: P.red };
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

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

function fitText(ctx, s, x, y, maxW, size, color, align = 'left', weight = 800, minSize = 12) {
  let str = String(s); let sz = size;
  ctx.font = `${weight} ${sz}px system-ui, "Segoe UI", sans-serif`;
  while (sz > minSize && ctx.measureText(str).width > maxW) {
    sz -= 1; ctx.font = `${weight} ${sz}px system-ui, "Segoe UI", sans-serif`;
  }
  while (str.length > 1 && ctx.measureText(str).width > maxW) {
    str = `${str.slice(0, -2).trimEnd()}…`;
  }
  text(ctx, str, x, y, sz, color, align, weight);
}
function seal(ctx, cx, cy, r, grade) {
  const color = GRADE_COLORS[grade] || P.teal;
  ctx.save();
  // Rosette edge.
  ctx.beginPath();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rr = r * (i % 2 ? 0.94 : 1.0);
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = P.ink; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
  ctx.fillStyle = P.paper; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
  text(ctx, grade || '—', cx, cy - r * 0.08, r * 1.05, color, 'center', 900);
  text(ctx, 'GRADE', cx, cy + r * 0.52, Math.max(15, r * 0.24), P.umber, 'center', 900);
  ctx.restore();
}

function builtinTrace(ctx, x, y, w, h, samples) {
  panel(ctx, x, y, w, h, 12, '#fffaf0', P.umber, 2);
  text(ctx, 'RECORDER — ALTITUDE / SPEED', x + 18, y + 24, 18, P.umber, 'left', 900);
  const list = Array.isArray(samples) ? samples : [];
  if (list.length < 2) {
    text(ctx, 'no trace recorded yet — fly a contract', x + w / 2, y + h / 2 + 12,
      21, P.ink, 'center', 700);
    return;
  }
  const alt = list.map((s) => num(typeof s === 'number' ? s : s.altFt));
  const spd = list.map((s) => num(typeof s === 'number' ? 0 : s.speedKt));
  const plot = (series, color, label) => {
    const max = Math.max(...series, 1);
    ctx.beginPath();
    series.forEach((v, i) => {
      const px = x + 22 + (i / (series.length - 1)) * (w - 44);
      const py = y + h - 30 - (v / max) * (h - 84);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.lineWidth = 4; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.stroke();
    void label;
  };
  // Gate-altitude band the passes should live in.
  ctx.fillStyle = 'rgba(93,156,70,0.18)';
  ctx.fillRect(x + 22, y + h - 30 - 0.34 * (h - 84), w - 44, 0.2 * (h - 84));
  plot(alt, P.teal, 'ALT');
  if (spd.some((v) => v > 0)) plot(spd, P.wheat, 'KT');
  text(ctx, '— ALT FT', x + w - 150, y + 24, 17, P.teal, 'left', 900);
  text(ctx, '— SPEED KT', x + w - 150, y + 48, 17, '#b8860b', 'left', 900);
}

export function drawLogbook(ctx, w, h, data = {}, drawTraceArg = null) {
  const entries = Array.isArray(data.entries) ? data.entries : [];
  const recorder = data.recorder || {};
  const latest = entries[0] || {};
  const grade = String(recorder.grade || latest.grade || '—').toUpperCase();
  const score = num(recorder.score ?? latest.score);
  const feats = Array.isArray(data.feats)
    ? { done: data.feats.length, total: 24, recent: data.feats }
    : (data.feats || {});
  const rank = typeof data.rank === 'string' ? { title: data.rank } : (data.rank || {});
  const ghost = data.ghost || null;
  const drawTrace = drawTraceArg || data.drawTrace || null;
  const breakdown = Array.isArray(recorder.breakdown) ? recorder.breakdown : [];

  ctx.save();
  ctx.fillStyle = P.paper; ctx.fillRect(0, 0, w, h);
  // Ruled-paper lines + red margin, kept faint so text stays king.
  ctx.strokeStyle = 'rgba(46,127,134,0.16)'; ctx.lineWidth = 2;
  for (let ly = 150; ly < h - 30; ly += 44) {
    ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(w, ly); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(192,57,43,0.35)';
  ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(64, h); ctx.stroke();
  ctx.fillStyle = P.ink; ctx.fillRect(0, 0, w, 108);
  text(ctx, 'PILOT LOGBOOK', 92, 42, 50, '#ffffff', 'left', 900);
  text(ctx, `${String(rank.season || 'SEASON').toUpperCase()} · ${String(rank.title || 'AG PILOT').toUpperCase()}`,
    94, 84, 21, P.wheat, 'left', 800);
  fitText(ctx, `${num(feats.done)}/${num(feats.total, 24)} FEATS`, w - 40, 42, 420, 44, P.wheat, 'right', 900, 28);
  if (rank.bushels != null) {
    text(ctx, `${Math.round(num(rank.bushels))} bu banked${rank.nextAt ? ` · next rank at ${rank.nextAt}` : ''}`,
      w - 40, 84, 20, P.sky, 'right', 700);
  }

  // Left column: seal, score, ghost comparison.
  seal(ctx, 196, 268, 104, grade);
  fitText(ctx, String(latest.contractName || recorder.contractName || 'LAST CONTRACT'),
    196, 404, 330, 23, P.ink, 'center', 900, 15);
  fitText(ctx, `${Math.round(score)} PTS`, 196, 452, 330, 56, P.ink, 'center', 900, 34);
  if (ghost) {
    const delta = num(ghost.delta, score - num(ghost.score));
    panel(ctx, 76, 492, 240, 86, 14, P.ink, P.teal, 2);
    text(ctx, `GHOST BEST ${ghost.grade || ''} ${Math.round(num(ghost.score))}`,
      196, 518, 19, P.sky, 'center', 800);
    text(ctx, `${delta >= 0 ? '▲ +' : '▼ '}${Math.round(delta)} vs ghost`,
      196, 552, 26, delta >= 0 ? '#9ed08a' : '#ffb3a7', 'center', 900);
  }
  const totalAcres = entries.reduce((s, e) => s + num(e?.acres), 0);
  const totalGal = entries.reduce((s, e) => s + num(e?.gallons), 0);
  text(ctx, `${Math.round(totalAcres)} ACRES · ${Math.round(totalGal)} GAL ALL-TIME`,
    196, h - 72, 18, P.umber, 'center', 800);

  // Middle: breakdown bars.
  const bx = 356, bw = Math.min(430, w - bx - 420);
  text(ctx, 'SCORE BREAKDOWN', bx, 148, 24, P.ink, 'left', 900);
  const rows = breakdown.length ? breakdown : [
    { label: 'Gate passes', points: 0, max: 40 },
    { label: 'Swath coverage', points: 0, max: 30 },
    { label: 'Chemical economy', points: 0, max: 15 },
    { label: 'Landing', points: 0, max: 15 },
  ];
  rows.slice(0, 6).forEach((row, i) => {
    const yy = 196 + i * 62;
    const max = Math.max(1, num(row.max, 100));
    const frac = Math.max(0, Math.min(1, num(row.points) / max));
    text(ctx, String(row.label || '').slice(0, 24), bx, yy, 20, P.ink, 'left', 700);
    text(ctx, `${Math.round(num(row.points))}/${max}`, bx + bw, yy, 20, P.umber, 'right', 900);
    panel(ctx, bx, yy + 16, bw, 20, 10, 'rgba(29,39,51,0.14)', null);
    if (frac > 0) panel(ctx, bx, yy + 16, Math.max(20, bw * frac), 20, 10,
      frac > 0.85 ? P.alfalfa : frac > 0.55 ? P.wheat : P.teal, null);
  });

  // Right column: recent entries table.
  const ex = bx + bw + 36, ew = w - ex - 34;
  text(ctx, 'RECENT CONTRACTS', ex, 148, 24, P.ink, 'left', 900);
  if (!entries.length) {
    text(ctx, 'nothing logged yet', ex, 200, 21, P.umber, 'left', 700);
  }
  entries.slice(0, 7).forEach((e, i) => {
    const yy = 196 + i * 56;
    panel(ctx, ex, yy - 24, ew, 48, 10, i === 0 ? '#fff3d6' : 'rgba(255,250,240,0.8)',
      i === 0 ? P.wheat : 'rgba(122,74,43,0.4)', i === 0 ? 3 : 2);
    fitText(ctx, String(e.contractName || e.name || 'Contract'),
      ex + 16, yy, ew - 216, 20, P.ink, 'left', 800, 14);
    text(ctx, `${Math.round(num(e.acres))}ac`, ex + ew - 150, yy, 18, P.umber, 'right', 700);
    text(ctx, String(e.grade || '—').toUpperCase(), ex + ew - 112, yy, 26,
      GRADE_COLORS[String(e.grade || '').toUpperCase()] || P.teal, 'center', 900);
    text(ctx, `${Math.round(num(e.score))}`, ex + ew - 16, yy, 20, P.ink, 'right', 900);
  });
  const recentFeats = Array.isArray(feats.recent) ? feats.recent.slice(0, 3) : [];
  recentFeats.forEach((name, i) => {
    text(ctx, `★ ${String(name).slice(0, 30)}`, ex, 196 + 7 * 56 + i * 34,
      19, P.alfalfa, 'left', 800);
  });

  // Bottom: recorder trace chart (callback wins over built-in).
  const tx = 356, ty = h - 248, tw = w - tx - 34, th = 188;
  if (drawTrace) {
    panel(ctx, tx, ty, tw, th, 12, '#fffaf0', P.umber, 2);
    text(ctx, 'RECORDER TRACE', tx + 18, ty + 24, 18, P.umber, 'left', 900);
    drawTrace(ctx, tx + 14, ty + 40, tw - 28, th - 54, recorder.samples || []);
  } else {
    builtinTrace(ctx, tx, ty, tw, th, recorder.samples || []);
  }
  ctx.restore();
}
