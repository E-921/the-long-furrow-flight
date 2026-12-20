// feats.js — 24 feats pinned under the logbook page.
// test(state) reads plain season fields, all optional, missing counts as zero:
//   coverage / bestCoverage   percent 0-100 on the best contract so far
//   grade / bestGrade         letter 'S' | 'A' | 'B' | 'C' of the best contract
//   contractsDone, passesDone, bushels (banked), bushelsEarned (season total)
//   driftScore / bestDrift    0-100, higher means less spray off target
//   landingScore / bestLanding 0-100, higher means a softer touchdown
//   sGrades, aGrades          counts of graded contracts
//   refitsOwned, acresDone, nightContracts, diverts, stalls, hardLandings
//   cleanStreak               contracts in a row with no damage
//   frontsDone                distinct weather fronts worked (0-4)

const GRADE_RANK = { C: 1, B: 2, A: 3, S: 4 };

function gradeAtLeast(state, letter) {
  const best = state.bestGrade ?? state.grade;
  return (GRADE_RANK[best] ?? 0) >= GRADE_RANK[letter];
}

function num(state, key, fallbackKey) {
  const value = state[key] ?? (fallbackKey ? state[fallbackKey] : undefined);
  return Number.isFinite(value) ? value : 0;
}

export const FEATS = [
  {
    id: 'first-pass', name: 'First Pass',
    condition: 'Finish one spray pass.',
    test: (s) => num(s, 'passesDone') >= 1,
  },
  {
    id: 'first-contract', name: 'First Contract',
    condition: 'Finish one contract and land back at the strip.',
    test: (s) => num(s, 'contractsDone') >= 1,
  },
  {
    id: 'full-swath', name: 'Full Swath',
    condition: 'Cover 90% or more of a field in one contract.',
    test: (s) => num(s, 'bestCoverage', 'coverage') >= 90,
  },
  {
    id: 'wall-to-wall', name: 'Wall to Wall',
    condition: 'Cover 98% or more of a field in one contract.',
    test: (s) => num(s, 'bestCoverage', 'coverage') >= 98,
  },
  {
    id: 'on-target', name: 'On Target',
    condition: 'Score 85 or better on drift in one contract.',
    test: (s) => num(s, 'bestDrift', 'driftScore') >= 85,
  },
  {
    id: 'no-drift', name: 'Nothing on the Neighbour',
    condition: 'Score 97 or better on drift in one contract.',
    test: (s) => num(s, 'bestDrift', 'driftScore') >= 97,
  },
  {
    id: 'greased-it', name: 'Greased It',
    condition: 'Score 90 or better on a landing.',
    test: (s) => num(s, 'bestLanding', 'landingScore') >= 90,
  },
  {
    id: 'feather', name: 'Feather',
    condition: 'Score 98 or better on a landing.',
    test: (s) => num(s, 'bestLanding', 'landingScore') >= 98,
  },
  {
    id: 'a-grade', name: 'A on the Page',
    condition: 'Earn an A grade on any contract.',
    test: (s) => gradeAtLeast(s, 'A') || num(s, 'aGrades') >= 1,
  },
  {
    id: 's-grade', name: 'S on the Page',
    condition: 'Earn an S grade on any contract.',
    test: (s) => gradeAtLeast(s, 'S') || num(s, 'sGrades') >= 1,
  },
  {
    id: 'three-s', name: 'Three Seals',
    condition: 'Earn three S grades in one season.',
    test: (s) => num(s, 'sGrades') >= 3,
  },
  {
    id: 'ten-contracts', name: 'Ten Fields Down',
    condition: 'Finish 10 contracts.',
    test: (s) => num(s, 'contractsDone') >= 10,
  },
  {
    id: 'full-board', name: 'Full Board',
    condition: 'Finish all 24 contracts on the board.',
    test: (s) => num(s, 'contractsDone') >= 24,
  },
  {
    id: 'seventy-two', name: 'Seventy-Two Passes',
    condition: 'Fly all 72 spray passes on the board.',
    test: (s) => num(s, 'passesDone') >= 72,
  },
  {
    id: 'five-hundred', name: 'Five Hundred Banked',
    condition: 'Hold 500 bushels at once.',
    test: (s) => num(s, 'bushels') >= 500,
  },
  {
    id: 'two-thousand', name: 'Two Thousand Earned',
    condition: 'Earn 2,000 bushels across the season.',
    test: (s) => num(s, 'bushelsEarned', 'bushels') >= 2000,
  },
  {
    id: 'first-refit', name: 'First Refit',
    condition: 'Buy any refit off the shelf.',
    test: (s) => num(s, 'refitsOwned') >= 1,
  },
  {
    id: 'half-shelf', name: 'Half the Shelf',
    condition: 'Own 12 of the 24 refits.',
    test: (s) => num(s, 'refitsOwned') >= 12,
  },
  {
    id: 'whole-shelf', name: 'Whole Shelf',
    condition: 'Own all 24 refits.',
    test: (s) => num(s, 'refitsOwned') >= 24,
  },
  {
    id: 'four-fronts', name: 'Four Fronts',
    condition: 'Work contracts under all four weather fronts.',
    test: (s) => num(s, 'frontsDone') >= 4,
  },
  {
    id: 'dusk-run', name: 'Dusk Run',
    condition: 'Finish a contract after the light goes.',
    test: (s) => num(s, 'nightContracts') >= 1,
  },
  {
    id: 'clean-week', name: 'Clean Week',
    condition: 'Finish five contracts in a row with no damage.',
    test: (s) => num(s, 'cleanStreak') >= 5,
  },
  {
    id: 'thousand-acres', name: 'Thousand Acres',
    condition: 'Spray 1,000 acres across the season.',
    test: (s) => num(s, 'acresDone') >= 1000,
  },
  {
    id: 'brought-her-home', name: 'Brought Her Home',
    condition: 'Divert to a neighbour strip and still finish the contract.',
    test: (s) => num(s, 'diverts') >= 1 && num(s, 'contractsDone') >= 1,
  },
];

const BY_ID = new Map(FEATS.map((f) => [f.id, f]));

/** Look up one feat by id; returns null for an unknown id. */
export function featById(id) {
  return BY_ID.get(id) ?? null;
}

/**
 * Feats whose test passes now but are not in alreadyIds — call after each
 * contract lands, then add the returned ids to the save and toast them.
 */
export function earnedFeats(state, alreadyIds = []) {
  const already = new Set(alreadyIds);
  return FEATS.filter((feat) => !already.has(feat.id) && feat.test(state ?? {}));
}

/** Every feat id the state currently satisfies, earned or already recorded. */
export function satisfiedFeatIds(state) {
  return FEATS.filter((feat) => feat.test(state ?? {})).map((f) => f.id);
}

/** "7 / 24" style fraction for the board and logbook screens. */
export function featFraction(earnedIds = []) {
  const known = new Set(earnedIds.filter((id) => BY_ID.has(id)));
  return { earned: known.size, total: FEATS.length, label: `${known.size} / ${FEATS.length}` };
}
