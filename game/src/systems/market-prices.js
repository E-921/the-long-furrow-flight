// market-prices.js — the county elevator price board: 12 crops, priced by day.
// priceTable(seed, day) is deterministic: the same seed and day always print
// the same board, so a saved season replays its prices exactly. Prices are
// bushels-per-acre contract value hints — a crop priced high is worth
// spraying first, because its farmer pays a bonus on top of the board rate.

export const CROPS = [
  { crop: 'wheat', base: 6.2, swing: 0.9, unit: 'bu/acre' },
  { crop: 'corn', base: 7.4, swing: 1.1, unit: 'bu/acre' },
  { crop: 'soy', base: 8.1, swing: 1.3, unit: 'bu/acre' },
  { crop: 'alfalfa', base: 4.6, swing: 0.6, unit: 'bu/acre' },
  { crop: 'canola', base: 7.9, swing: 1.4, unit: 'bu/acre' },
  { crop: 'oats', base: 4.1, swing: 0.5, unit: 'bu/acre' },
  { crop: 'barley', base: 4.8, swing: 0.7, unit: 'bu/acre' },
  { crop: 'sunflower', base: 6.8, swing: 1.2, unit: 'bu/acre' },
  { crop: 'potato', base: 9.3, swing: 1.6, unit: 'bu/acre' },
  { crop: 'sugar beet', base: 8.7, swing: 1.5, unit: 'bu/acre' },
  { crop: 'flax', base: 5.5, swing: 0.8, unit: 'bu/acre' },
  { crop: 'millet', base: 3.9, swing: 0.5, unit: 'bu/acre' },
];

// Small integer hash: seed + crop + day in, stable 0-1 out. No Math.random,
// so the board is the same every time the save loads that day.
function hash01(seed, index, day) {
  let h = (seed | 0) ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(day | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function priceOn(seed, index, day) {
  const { base, swing } = CROPS[index];
  // Slow wave across the season plus a daily jitter: trends a pilot can ride.
  const wave = Math.sin((day + index * 3) / 6) * swing * 0.6;
  const jitter = (hash01(seed, index, day) - 0.5) * swing;
  return Math.max(1.5, Math.round((base + wave + jitter) * 10) / 10);
}

/**
 * The full board for one day: 12 rows of
 * { crop, price, change, unit, demand } where change is versus yesterday
 * and demand is 'low' | 'steady' | 'high' from the price against its base.
 */
export function priceTable(seed, day) {
  return CROPS.map((entry, index) => {
    const price = priceOn(seed, index, day);
    const yesterday = priceOn(seed, index, day - 1);
    const change = Math.round((price - yesterday) * 10) / 10;
    const ratio = price / entry.base;
    const demand = ratio >= 1.12 ? 'high' : ratio <= 0.9 ? 'low' : 'steady';
    return { crop: entry.crop, price, change, unit: entry.unit, demand };
  });
}

/**
 * Seven days of prices for one crop ending on `day`, oldest first, with the
 * direction a pilot cares about: { crop, points, direction, changePct }.
 * Unknown crop returns null.
 */
export function priceTrend(seed, crop, day, days = 7) {
  const index = CROPS.findIndex((entry) => entry.crop === crop);
  if (index < 0) return null;
  const span = Math.max(2, Math.min(30, days | 0));
  const points = [];
  for (let d = day - span + 1; d <= day; d += 1) points.push(priceOn(seed, index, d));
  const first = points[0];
  const last = points[points.length - 1];
  const changePct = first > 0 ? Math.round(((last - first) / first) * 1000) / 10 : 0;
  const direction = changePct >= 3 ? 'rising' : changePct <= -3 ? 'falling' : 'flat';
  return { crop, points, direction, changePct };
}

/** The row paying best today, or null for an empty board. Ties keep board order. */
export function bestPayingCrop(rows) {
  if (!rows?.length) return null;
  return rows.reduce((best, row) => (row.price > best.price ? row : best), rows[0]);
}

/**
 * Contract pay multiplier for a crop on a day: 0.9-1.25, so a hot crop pays
 * up to a quarter more and a cold one a little less. Unknown crop pays 1.
 */
export function payMultiplier(seed, crop, day) {
  const index = CROPS.findIndex((entry) => entry.crop === crop);
  if (index < 0) return 1;
  const ratio = priceOn(seed, index, day) / CROPS[index].base;
  return Math.round(Math.min(1.25, Math.max(0.9, ratio)) * 100) / 100;
}

/** One board line for the forecast strip, e.g. "soy 8.6 bu/acre (+0.4, high)". */
export function priceLine(row) {
  if (!row) return '';
  const sign = row.change > 0 ? '+' : '';
  return `${row.crop} ${row.price.toFixed(1)} ${row.unit} (${sign}${row.change.toFixed(1)}, ${row.demand})`;
}
