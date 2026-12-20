// season-ranks.js — eight season ranks, from first hire to the name on the hangar.
// A rank needs both bars cleared: bushels earned across the season and
// contracts finished. Money alone does not make a duster pilot, and neither
// does flying cheap fields all summer.

export const RANKS = [
  { name: 'Rookie Hand', minBushels: 0, minContracts: 0 },
  { name: 'Strip Hand', minBushels: 150, minContracts: 2 },
  { name: 'Field Pilot', minBushels: 400, minContracts: 5 },
  { name: 'Swath Pilot', minBushels: 800, minContracts: 9 },
  { name: 'Front Runner', minBushels: 1300, minContracts: 13 },
  { name: 'Section Ace', minBushels: 1900, minContracts: 17 },
  { name: 'County Name', minBushels: 2600, minContracts: 21 },
  { name: 'Long Furrow Ace', minBushels: 3400, minContracts: 24 },
];

function clean(value) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * The highest rank both bars clear. Returns the rank object plus its index,
 * e.g. { name: 'Swath Pilot', minBushels: 800, minContracts: 9, index: 3 }.
 */
export function rankFor(bushels, contractsDone) {
  const earned = clean(bushels);
  const done = clean(contractsDone);
  let current = { ...RANKS[0], index: 0 };
  for (let i = 0; i < RANKS.length; i += 1) {
    if (earned >= RANKS[i].minBushels && done >= RANKS[i].minContracts) {
      current = { ...RANKS[i], index: i };
    }
  }
  return current;
}

/**
 * The next rank up and what is still missing, or null at the top rank.
 * { rank, bushelsToGo, contractsToGo } — both gaps, so the board can say
 * "120 bushels and 2 contracts to Section Ace".
 */
export function nextRank(bushels, contractsDone) {
  const current = rankFor(bushels, contractsDone);
  const next = RANKS[current.index + 1];
  if (!next) return null;
  return {
    rank: { ...next, index: current.index + 1 },
    bushelsToGo: Math.max(0, next.minBushels - clean(bushels)),
    contractsToGo: Math.max(0, next.minContracts - clean(contractsDone)),
  };
}

/** One plain line for the board header, e.g. "Swath Pilot — 120 bu / 2 contracts to Front Runner". */
export function rankLine(bushels, contractsDone) {
  const current = rankFor(bushels, contractsDone);
  const next = nextRank(bushels, contractsDone);
  if (!next) return `${current.name} — top of the board`;
  const parts = [];
  if (next.bushelsToGo > 0) parts.push(`${next.bushelsToGo} bu`);
  if (next.contractsToGo > 0) parts.push(`${next.contractsToGo} contracts`);
  return `${current.name} — ${parts.join(' / ')} to ${next.rank.name}`;
}

/** 0-1 progress toward the next rank, for a thin bar under the rank name. */
export function rankProgress(bushels, contractsDone) {
  const current = rankFor(bushels, contractsDone);
  const next = RANKS[current.index + 1];
  if (!next) return 1;
  const bushelSpan = next.minBushels - current.minBushels;
  const contractSpan = next.minContracts - current.minContracts;
  const bushelPart = bushelSpan > 0
    ? Math.min(1, Math.max(0, (clean(bushels) - current.minBushels) / bushelSpan))
    : 1;
  const contractPart = contractSpan > 0
    ? Math.min(1, Math.max(0, (clean(contractsDone) - current.minContracts) / contractSpan))
    : 1;
  return Math.min(bushelPart, contractPart);
}
