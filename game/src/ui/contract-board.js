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
  text(ctx, 'THE LONG FURROW', 34, 44, 52, P.ink, 'left', 900);
  text(ctx, 'CONTRACT BOARD — pick a field, fly three passes, land before dark',
    36, 88, 22, P.umber, 'left', 700);
  panel(ctx, w - 430, 22, 396, 86, 14, P.ink, P.wheat, 3);
  text(ctx, String(save.rank || 'SEASON RANK').toUpperCase().slice(0, 22),
    w - 404, 48, 21, P.wheat, 'left', 800);
  text(ctx, `${Math.round(num(save.bushels))} bu`, w - 404, 84, 40, '#ffffff', 'left', 900);
  text(ctx, 'BUSHELS BANKED', w - 58, 84, 18, P.sky, 'right', 700);

  // Huge fractions row — the board's headline numbers.
  panel(ctx, 34, 116, w - 68, 96, 16, P.ink, null);
  let fx = 62;
  fx += fraction(ctx, fx, 164, contractsDone, 24, 'CONTRACTS', P.wheat) + 44;
  fx += fraction(ctx, fx, 164, passesDone, 72, 'PASSES', P.sky) + 44;
  fx += fraction(ctx, fx, 164, refitsOwned, 24, 'REFITS', '#9ed08a') + 44;
  fraction(ctx, fx, 164, featsDone, 24, 'FEATS', '#f2c94c');

  // 6 x 4 contract grid.
  const gridX = 34, gridY = 228, gridW = w - 68 - 330, gridH = h - gridY - 150;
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
    text(ctx, `#${i + 1}`, cx + 12, cy + 30, 19, P.umber, 'left', 900);
    if (c.grade) text(ctx, c.grade, cx + cw - 14, cy + 32, 30,
      c.grade === 'S' ? P.wheat : P.teal, 'right', 900);
    else if (c.done) text(ctx, '✓', cx + cw - 14, cy + 30, 26, P.alfalfa, 'right', 900);
    else if (c.locked) text(ctx, '🔒', cx + cw - 14, cy + 30, 20, P.umber, 'right', 800);
    const name = String(c.name || c.fieldName || `Field ${i + 1}`);
    text(ctx, name.length > 15 ? `${name.slice(0, 14)}…` : name,
      cx + 12, cy + 58, 20, P.ink, 'left', 800);
    text(ctx, `${String(c.crop || 'crop').toUpperCase()} · ${Math.round(num(c.acres))} AC`,
      cx + 12, cy + 84, 16, P.umber, 'left', 700);
    // Pass pips + pay.
    const passes = Math.max(1, num(c.passes, 3));
    for (let p = 0; p < passes; p++) {
      ctx.beginPath(); ctx.arc(cx + 20 + p * 24, cy + ch - 22, 8, 0, Math.PI * 2);
      ctx.fillStyle = c.done || p < num(c.passesDone) ? P.alfalfa : '#ddd2b8'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = P.umber; ctx.stroke();
    }
    text(ctx, `${Math.round(num(c.payBushels))} bu`, cx + cw - 12, cy + ch - 22,
      19, P.alfalfa, 'right', 900);
  });

  // Selected contract detail rail.
  const sel = contracts[selected] || {};
  const rx = gridX + gridW + 18, rw = 312;
  panel(ctx, rx, gridY, rw, gridH, 16, P.ink, P.wheat, 3);
  const front = Math.max(0, Math.min(3, num(sel.front, Math.floor(selected / 6))));
  text(ctx, FRONT_NAMES[front], rx + 24, gridY + 34, 20, FRONT_COLORS[front], 'left', 900);
  text(ctx, String(sel.name || '—').slice(0, 20), rx + 24, gridY + 76, 34, '#ffffff', 'left', 900);
  text(ctx, String(sel.fieldName || '').slice(0, 26), rx + 24, gridY + 112, 20, P.sky, 'left', 700);
  const rowsDetail = [
    ['ACRES', `${Math.round(num(sel.acres))}`],
    ['CHEMICAL', `${Math.round(num(sel.gallons))} gal`],
    ['PASSES', `${num(sel.passes, 3)} through the gates`],
    ['WIND', `${Math.round(num(sel.windKt))} kt`],
    ['PAYS', `${Math.round(num(sel.payBushels))} bushels`],
    ['BEST GRADE', sel.grade || (sel.done ? 'done' : 'not flown')],
  ];
  rowsDetail.forEach(([k, v], i) => {
    const yy = gridY + 156 + i * 44;
    text(ctx, k, rx + 24, yy, 17, 'rgba(246,236,215,0.75)', 'left', 700);
    text(ctx, v, rx + rw - 24, yy, 22, '#ffffff', 'right', 800);
  });
  const btnY = gridY + gridH - 74;
  panel(ctx, rx + 24, btnY, rw - 48, 54, 12, sel.locked ? '#8a7a5c' : P.wheat, null);
  text(ctx, sel.locked ? 'LOCKED — FLY EARLIER FRONTS' : '▶  FLY THIS CONTRACT',
    rx + rw / 2, btnY + 28, 21, P.ink, 'center', 900);

  // Bottom strip: forecast left, refit shelf right.
  const by = h - 128;
  panel(ctx, 34, by, gridW, 92, 14, 'rgba(29,39,51,0.92)', P.teal, 2);
  text(ctx, 'FORECAST', 58, by + 26, 19, P.sky, 'left', 900);
  const shown = forecast.slice(0, 4);
  if (!shown.length) text(ctx, 'clear, light wind, long evening', 58, by + 62, 21, P.paper, 'left', 700);
  shown.forEach((f, i) => {
    const fx2 = 58 + i * (gridW / 4);
    text(ctx, String(f.label || `Day ${i + 1}`).toUpperCase().slice(0, 12),
      fx2, by + 56, 18, P.wheat, 'left', 800);
    text(ctx, `${Math.round(num(f.windKt))}kt ${f.tempF != null ? `${Math.round(f.tempF)}°F` : ''}`,
      fx2, by + 80, 19, '#ffffff', 'left', 700);
  });
  panel(ctx, rx, by, rw, 92, 14, 'rgba(122,74,43,0.95)', P.wheat, 2);
  text(ctx, `REFIT SHELF ${refitsOwned}/24`, rx + 22, by + 26, 19, P.wheat, 'left', 900);
  const shelf = refits.slice(0, 6);
  if (!shelf.length) {
    text(ctx, 'spend bushels between contracts', rx + 22, by + 62, 19, P.paper, 'left', 700);
  }
  shelf.forEach((r, i) => {
    const sx = rx + 22 + (i % 3) * 98, sy = by + 54 + Math.floor(i / 3) * 30;
    text(ctx, `${r.owned ? '✓' : '·'} ${String(r.name || '').slice(0, 9)}`,
      sx, sy, 16, r.owned ? '#9ed08a' : P.paper, 'left', 700);
  });
  ctx.restore();
}
