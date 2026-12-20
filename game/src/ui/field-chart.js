// field-chart.js — patchwork minimap: rectangular fields, centre-pivot
// circles and the dirt strip. The field grid is the board geometry, so
// this chart is drawn from the same field rectangles the world uses.
//
// drawFieldChart(ctx, x, y, w, h, { fields, plane, contract })
// fields: [{ x, y, w, h, crop, color, name, target,
//            pivot: { x, y, r } | null }]   world metres, y north-up
// plane:  { x, y, headingDeg }             world metres (may be null)
// contract: { fieldIndex | targetIndex, strip: { x, y, headingDeg,
//             lengthM, widthM } }          (may be null; strip may also
//             be passed as data.strip)

const CROP_COLORS = {
  wheat: '#e8b13a', alfalfa: '#5d9c46', ploughed: '#7a4a2b', irrigated: '#2e7f86',
  fallow: '#cbb98a', corn: '#7fae3f', beans: '#4e8a5a', pasture: '#8fbf6a',
};
const INK = '#1d2733', PAPER = '#f6ecd7';
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

export function fieldColor(field) {
  return field?.color || CROP_COLORS[String(field?.crop || '').toLowerCase()] || '#cbb98a';
}

export function drawFieldChart(ctx, x, y, w, h, data = {}) {
  const fields = Array.isArray(data.fields) ? data.fields : [];
  const plane = data.plane || null;
  const contract = data.contract || null;
  const strip = contract?.strip || data.strip || null;
  const targetIndex = contract?.fieldIndex ?? contract?.targetIndex
    ?? fields.findIndex((f) => f && f.target);

  ctx.save();
  // Chart backing: paper with an ink frame, like a folded sectional.
  ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeRect(x, y, w, h);
  if (!fields.length) {
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK;
    ctx.fillText('NO CHART', x + w / 2, y + h / 2);
    ctx.restore();
    return { scale: 0, originX: x, originY: y };
  }

  // Fit world bounds (fields + strip + plane) into the chart with margin.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = (px, py) => {
    minX = Math.min(minX, px); maxX = Math.max(maxX, px);
    minY = Math.min(minY, py); maxY = Math.max(maxY, py);
  };
  for (const f of fields) { grow(num(f.x), num(f.y)); grow(num(f.x) + num(f.w), num(f.y) + num(f.h)); }
  if (strip) grow(num(strip.x), num(strip.y));
  if (plane) grow(num(plane.x), num(plane.y));
  const pad = 14;
  const scale = Math.min((w - pad * 2) / Math.max(1, maxX - minX),
    (h - pad * 2) / Math.max(1, maxY - minY));
  const ox = x + (w - (maxX - minX) * scale) / 2;
  const oy = y + (h - (maxY - minY) * scale) / 2;
  // World y is north-up; canvas y is down, so flip.
  const px = (wx) => ox + (wx - minX) * scale;
  const py = (wy) => oy + (maxY - wy) * scale;

  ctx.beginPath(); ctx.rect(x + 2, y + 2, w - 4, h - 4); ctx.clip();

  // Fields: patchwork rectangles with furrow stripes along the long axis.
  fields.forEach((f, i) => {
    const fx = px(num(f.x)), fy = py(num(f.y) + num(f.h));
    const fw = Math.max(2, num(f.w) * scale), fh = Math.max(2, num(f.h) * scale);
    ctx.fillStyle = fieldColor(f);
    ctx.fillRect(fx, fy, fw, fh);
    ctx.save();
    ctx.beginPath(); ctx.rect(fx, fy, fw, fh); ctx.clip();
    ctx.strokeStyle = 'rgba(29,39,51,0.16)'; ctx.lineWidth = 2;
    const step = 11;
    if (fw >= fh) {
      for (let ly = fy + step; ly < fy + fh; ly += step) {
        ctx.beginPath(); ctx.moveTo(fx, ly); ctx.lineTo(fx + fw, ly); ctx.stroke();
      }
    } else {
      for (let lx = fx + step; lx < fx + fw; lx += step) {
        ctx.beginPath(); ctx.moveTo(lx, fy); ctx.lineTo(lx, fy + fh); ctx.stroke();
      }
    }
    // Centre-pivot irrigation circle + spoke arm.
    if (f.pivot) {
      const cxp = px(num(f.pivot.x, num(f.x) + num(f.w) / 2));
      const cyp = py(num(f.pivot.y, num(f.y) + num(f.h) / 2));
      const r = Math.max(6, num(f.pivot.r, Math.min(num(f.w), num(f.h)) / 2) * scale);
      ctx.beginPath(); ctx.arc(cxp, cyp, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(46,127,134,0.35)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#2e7f86'; ctx.stroke();
      ctx.beginPath(); ctx.arc(cxp, cyp, r * 0.62, 0, Math.PI * 2);
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(46,127,134,0.7)'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cxp, cyp);
      ctx.lineTo(cxp + r * 0.85, cyp - r * 0.5);
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(cxp, cyp, 4, 0, Math.PI * 2);
      ctx.fillStyle = INK; ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = i === targetIndex ? 5 : 2;
    ctx.strokeStyle = i === targetIndex ? '#c0392b' : 'rgba(29,39,51,0.55)';
    ctx.strokeRect(fx, fy, fw, fh);
    if (i === targetIndex) {
      ctx.font = '900 19px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const label = 'TARGET';
      const tw = ctx.measureText(label).width + 18;
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(fx + fw / 2 - tw / 2, fy + 6, tw, 27);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, fx + fw / 2, fy + 20);
    } else if (f.name && fw > 92 && fh > 44) {
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(29,39,51,0.75)';
      ctx.fillText(String(f.name).toUpperCase().slice(0, 16), fx + fw / 2, fy + fh / 2);
    }
  });

  // Dirt strip: umber bar with white threshold marks and centreline dashes.
  if (strip) {
    const sx = px(num(strip.x)), sy = py(num(strip.y));
    const len = Math.max(34, num(strip.lengthM, 620) * scale);
    const wid = Math.max(9, num(strip.widthM, 28) * scale);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((num(strip.headingDeg) - 90) * Math.PI / 180);
    ctx.fillStyle = '#7a4a2b'; ctx.fillRect(-len / 2, -wid / 2, len, wid);
    ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.strokeRect(-len / 2, -wid / 2, len, wid);
    ctx.fillStyle = '#ffffff';
    for (const end of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        ctx.fillRect(end * (len / 2 - 9) - 2, i * wid * 0.28 - 2, 4, 4);
      }
    }
    ctx.strokeStyle = 'rgba(246,236,215,0.9)'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.moveTo(-len / 2 + 12, 0); ctx.lineTo(len / 2 - 12, 0); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.fillText('STRIP', sx, sy - wid / 2 - 13);
  }

  // Plane marker: yellow dart with ink outline, nose along heading.
  if (plane) {
    const ax = px(num(plane.x)), ay = py(num(plane.y));
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(num(plane.headingDeg) * Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(11, 12); ctx.lineTo(0, 6); ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fillStyle = '#e8b13a'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(ax, ay, 24, 0, Math.PI * 2);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(192,57,43,0.8)'; ctx.stroke();
  }

  // North arrow + scale note, kept big.
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(x + w - 26, y + 14); ctx.lineTo(x + w - 17, y + 38); ctx.lineTo(x + w - 35, y + 38);
  ctx.closePath(); ctx.fill();
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', x + w - 26, y + 52);
  ctx.restore();
  return { scale, originX: ox, originY: oy, minX, maxY };
}
