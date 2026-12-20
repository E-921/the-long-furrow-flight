// contract-board.js — the season board: 24 contracts / 72 passes /
// 24 refits / 24 feats as huge fractions over a 6x4 contract grid, with a
// forecast strip and refit shelf. Dense but legible: nothing under 15px,
// selected card and fractions readable at thumbnail size. No imports.
//
// drawContractBoard(ctx, w, h, {
//   contracts: [{ id, name, fieldName, crop, acres, gallons, payBushels,
//                 passes, done, grade, front, windKt, locked, difficulty }],
//   selected: index (or contract id),
//   save: { bushels, contractsDone, passesDone, refitsOwned, featsDone, rank },
//   forecastRows: [{ label, windKt, windDirDeg, tempF, note }],
//   refits: [{ name, owned, cost }],
//   featsDone: number | array })

const P = {
  wheat: '#e8b13a', alfalfa: '#5d9c46', umber: '#7a4a2b', teal: '#2e7f86',
  sky: '#7fc4e8', ink: '#1d2733', paper: '#f6ecd7', red: '#c0392b',
};
const FRONT_COLORS = [P.alfalfa, P.wheat, P.teal, '#b45a32'];
const FRONT_NAMES = ['SPRING FRONT', 'SUMMER FRONT', 'HARVEST FRONT', 'DUSK FRONT'];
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
// Shrink (then ellipsis) so a string always fits maxW — no clipped text.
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
  return sz;
}
// Wrap a card name onto at most two lines, shrinking before truncating.
function wrapName(ctx, s, x, y, maxW, color) {
  const words = String(s).split(/\s+/);
  for (let size = 16; size >= 13; size -= 1) {
    ctx.font = `800 ${size}px system-ui, "Segoe UI", sans-serif`;
    const lines = [''];
    for (const word of words) {
      const trial = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (ctx.measureText(trial).width <= maxW || !lines[lines.length - 1]) {
        lines[lines.length - 1] = trial;
      } else lines.push(word);
    }
    if (lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= maxW)) {
      lines.forEach((l, i) => text(ctx, l, x, y + i * (size + 3), size, color, 'left', 800));
      return;
    }
  }
  fitText(ctx, s, x, y, maxW, 14, color, 'left', 800, 13);
}
function fraction(ctx, x, y, done, total, label, color) {
  text(ctx, `${done}/${total}`, x, y, 58, color, 'left', 900);
  ctx.font = '900 58px system-ui, sans-serif';
  const wdt = ctx.measureText(`${done}/${total}`).width;
  text(ctx, label, x + wdt + 14, y + 12, 21, P.paper, 'left', 800);
  return wdt + 14 + ctx.measureText(label).width;
}

export function drawContractBoard(ctx, w, h, data = {}) {
  const contracts = Array.isArray(data.contracts) ? data.contracts : [];
  const save = data.save || {};
  const forecast = Array.isArray(data.forecastRows) ? data.forecastRows : [];
  const refits = Array.isArray(data.refits) ? data.refits : [];
  const featsDone = Array.isArray(data.featsDone) ? data.featsDone.length
    : num(data.featsDone ?? save.featsDone);
  const contractsDone = num(save.contractsDone,
    contracts.filter((c) => c && c.done).length);
  const passesDone = num(save.passesDone,
    contracts.reduce((sum, c) => sum + (c?.done ? num(c.passes, 3) : 0), 0));
  const refitsOwned = num(save.refitsOwned, refits.filter((r) => r?.owned).length);
  let selected = num(data.selected, 0);
  if (typeof data.selected === 'string') {
    selected = Math.max(0, contracts.findIndex((c) => c && c.id === data.selected));
  }
  selected = Math.max(0, Math.min(contracts.length - 1, selected));

  ctx.save();
  // Sky-to-paper backdrop with a patchwork band along the bottom edge.
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, P.sky); grad.addColorStop(0.32, '#cfe8f2');
  grad.addColorStop(0.34, P.paper); grad.addColorStop(1, '#efe0c2');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  const band = [P.wheat, P.alfalfa, P.umber, P.teal, '#7fae3f', P.wheat, P.alfalfa, P.umber];
  band.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect((w / band.length) * i, h - 22, w / band.length, 22);
  });

  // Header: title, rank, bushels.
  text(ctx, 'THE LONG FURROW', 34, 36, 46, P.ink, 'left', 900);
  fitText(ctx, 'CONTRACT BOARD — pick a field, fly three passes, land before dark',
    36, 72, w - 500, 20, P.umber, 'left', 700, 15);
  panel(ctx, w - 430, 16, 396, 76, 14, P.ink, P.wheat, 3);
  fitText(ctx, String(save.rank || 'SEASON RANK').toUpperCase(),
    w - 404, 38, 344, 19, P.wheat, 'left', 800, 13);
  text(ctx, `${Math.round(num(save.bushels))} bu`, w - 404, 70, 36, '#ffffff', 'left', 900);
  text(ctx, 'BUSHELS BANKED', w - 58, 70, 17, P.sky, 'right', 700);

  // Huge fractions row — the board's headline numbers.
  panel(ctx, 34, 88, w - 68, 84, 16, P.ink, null);
  let fx = 62;
  fx += fraction(ctx, fx, 130, contractsDone, 24, 'CONTRACTS', P.wheat) + 44;
  fx += fraction(ctx, fx, 130, passesDone, 72, 'PASSES', P.sky) + 44;
  fx += fraction(ctx, fx, 130, refitsOwned, 24, 'REFITS', '#9ed08a') + 44;
  fraction(ctx, fx, 130, featsDone, 24, 'FEATS', '#f2c94c');

  // 6 x 4 contract grid.
  const gridX = 34, gridY = 184, gridW = w - 68 - 330, gridH = h - 144 - gridY - 10;
  const cols = 6, rows = 4, gap = 10;
  const cw = (gridW - gap * (cols - 1)) / cols;
  const ch = (gridH - gap * (rows - 1)) / rows;
  contracts.slice(0, 24).forEach((c, i) => {
    const cx = gridX + (i % cols) * (cw + gap);
    const cy = gridY + Math.floor(i / cols) * (ch + gap);
    const front = Math.max(0, Math.min(3, num(c.front, Math.floor(i / 6))));
    const isSel = i === selected;
    panel(ctx, cx, cy, cw, ch, 12, c.locked ? '#d8cdb2' : '#fffaf0',
      isSel ? P.red : FRONT_COLORS[front], isSel ? 5 : 3);
    ctx.fillStyle = FRONT_COLORS[front];
    ctx.fillRect(cx, cy, cw, 10);
    text(ctx, `#${i + 1}`, cx + 11, cy + 25, 18, P.umber, 'left', 900);
    if (c.grade) text(ctx, c.grade, cx + cw - 12, cy + 26, 28,
      c.grade === 'S' ? P.wheat : P.teal, 'right', 900);
    else if (c.done) text(ctx, 'DONE', cx + cw - 12, cy + 25, 14, P.alfalfa, 'right', 900);
    else if (c.locked) text(ctx, 'LOCKED', cx + cw - 12, cy + 25, 13, P.umber, 'right', 900);
    const name = String(c.name || c.fieldName || `Field ${i + 1}`);
    wrapName(ctx, name, cx + 11, cy + 44, cw - 22, P.ink);
    fitText(ctx, `${String(c.crop || 'crop').replace('-', ' ').toUpperCase()} · ${Math.round(num(c.acres))} AC`,
      cx + 11, cy + ch - 29, cw - 22, 13, P.umber, 'left', 700, 11);
    // Pass pips + pay.
    const passes = Math.max(1, num(c.passes, 3));
    for (let p = 0; p < passes; p++) {
      ctx.beginPath(); ctx.arc(cx + 18 + p * 21, cy + ch - 13, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = c.done || p < num(c.passesDone) ? P.alfalfa : '#ddd2b8'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = P.umber; ctx.stroke();
    }
    text(ctx, `${Math.round(num(c.payBushels))} bu`, cx + cw - 11, cy + ch - 13,
      18, P.alfalfa, 'right', 900);
  });

  // Selected contract detail rail.
  const sel = contracts[selected] || {};
  const rx = gridX + gridW + 18, rw = 312;
  panel(ctx, rx, gridY, rw, gridH, 16, P.ink, P.wheat, 3);
  const front = Math.max(0, Math.min(3, num(sel.front, Math.floor(selected / 6))));
  text(ctx, FRONT_NAMES[front], rx + 24, gridY + 34, 20, FRONT_COLORS[front], 'left', 900);
  fitText(ctx, String(sel.name || '—'), rx + 24, gridY + 76, rw - 48, 34, '#ffffff', 'left', 900, 20);
  fitText(ctx, String(sel.fieldName || ''), rx + 24, gridY + 112, rw - 48, 20, P.sky, 'left', 700, 14);
  const rowsDetail = [
    ['ACRES', `${Math.round(num(sel.acres))}`],
    ['CHEMICAL', `${Math.round(num(sel.gallons))} gal`],
    ['PASSES', `${num(sel.passes, 3)} through the gates`],
    ['WIND', `${Math.round(num(sel.windKt))} kt`],
    ['PAYS', `${Math.round(num(sel.payBushels))} bushels`],
    ['BEST GRADE', sel.grade || (sel.done ? 'done' : 'not flown')],
  ];
  rowsDetail.forEach(([k, v], i) => {
    const yy = gridY + 152 + i * 40;
    text(ctx, k, rx + 24, yy, 16, 'rgba(246,236,215,0.75)', 'left', 700);
    ctx.font = '700 16px system-ui, sans-serif';
    const labelW = ctx.measureText(k).width;
    fitText(ctx, v, rx + rw - 24, yy, rw - 60 - labelW, 22, '#ffffff', 'right', 800, 14);
  });
  const btnY = gridY + gridH - 74;
  panel(ctx, rx + 24, btnY, rw - 48, 54, 12, sel.locked ? '#8a7a5c' : P.wheat, null);
  fitText(ctx, sel.locked ? 'LOCKED — FLY EARLIER FRONTS' : '▶  FLY THIS CONTRACT',
    rx + rw / 2, btnY + 28, rw - 64, 21, P.ink, 'center', 900, 14);

  // Bottom strip: forecast left, refit shelf right.
  const by = h - 144;
  panel(ctx, 34, by, gridW, 92, 14, 'rgba(29,39,51,0.92)', P.teal, 2);
  text(ctx, 'FORECAST', 58, by + 24, 19, P.sky, 'left', 900);
  const shown = forecast.slice(0, 4);
  if (!shown.length) text(ctx, 'clear, light wind, long evening', 58, by + 62, 21, P.paper, 'left', 700);
  shown.forEach((f, i) => {
    const fx2 = 58 + i * (gridW / 4);
    fitText(ctx, String(f.label || `Day ${i + 1}`).toUpperCase(),
      fx2, by + 52, gridW / 4 - 28, 18, P.wheat, 'left', 800, 13);
    fitText(ctx, `${Math.round(num(f.windKt))}kt ${f.tempF != null ? `${Math.round(f.tempF)}°F` : ''}`,
      fx2, by + 76, gridW / 4 - 28, 19, '#ffffff', 'left', 700, 13);
  });
  panel(ctx, rx, by, rw, 92, 14, 'rgba(122,74,43,0.95)', P.wheat, 2);
  text(ctx, `REFIT SHELF ${refitsOwned}/24`, rx + 22, by + 24, 19, P.wheat, 'left', 900);
  const shelf = refits.slice(0, 6);
  if (!shelf.length) {
    text(ctx, 'spend bushels between contracts', rx + 22, by + 62, 19, P.paper, 'left', 700);
  }
  shelf.forEach((r, i) => {
    const sx = rx + 22 + (i % 2) * 140, sy = by + 46 + Math.floor(i / 2) * 17;
    // Drawn mark, not a glyph: the check character renders as tofu here.
    ctx.strokeStyle = r.owned ? '#9ed08a' : 'rgba(246,236,215,0.55)';
    ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (r.owned) {
      ctx.moveTo(sx, sy); ctx.lineTo(sx + 4, sy + 4); ctx.lineTo(sx + 10, sy - 5);
    } else {
      ctx.arc(sx + 5, sy, 4, 0, Math.PI * 2);
    }
    ctx.stroke();
    const short = String(r.name || '').split(/\s+/).slice(0, 2).join(' ').replace(/,$/, '');
    fitText(ctx, short, sx + 16, sy, 118, 15, r.owned ? '#9ed08a' : P.paper, 'left', 700, 11);
  });
  ctx.restore();
}
