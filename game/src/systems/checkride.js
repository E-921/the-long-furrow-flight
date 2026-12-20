// checkride.js — eight checkride lessons, flown in order, signed off one by one.
// check(state) reads the same plain season fields as feats.js, plus:
//   bestCoverage, bestDrift, bestLanding (0-100 bests), refitsOwned,
//   nightContracts, cleanStreak, sGrades. Missing fields count as zero.
// A lesson is a goal the pilot can read on the board and a test the game can
// grade without asking. nextLesson() returns the first unsigned lesson.

function num(state, key, fallbackKey) {
  const value = state?.[key] ?? (fallbackKey ? state?.[fallbackKey] : undefined);
  return Number.isFinite(value) ? value : 0;
}

export const LESSONS = [
  {
    id: 'hold-the-line', name: 'Lesson 1 — Hold the line',
    goal: 'Fly three spray passes. Keep the gate ring centred and the boom on inside the swath.',
    check: (s) => num(s, 'passesDone') >= 3,
  },
  {
    id: 'mind-the-drift', name: 'Lesson 2 — Mind the drift',
    goal: 'Finish a contract with a drift score of 70 or better. Aim upwind of the swath edge.',
    check: (s) => num(s, 'bestDrift', 'driftScore') >= 70,
  },
  {
    id: 'cover-the-field', name: 'Lesson 3 — Cover the field',
    goal: 'Cover 85% or more of one field. Overlap a little; bare strips show from the road.',
    check: (s) => num(s, 'bestCoverage', 'coverage') >= 85,
  },
  {
    id: 'soft-hands', name: 'Lesson 4 — Soft hands',
    goal: 'Land with a landing score of 80 or better. Flare late, let the tail settle.',
    check: (s) => num(s, 'bestLanding', 'landingScore') >= 80,
  },
  {
    id: 'spend-a-bushel', name: 'Lesson 5 — Spend a bushel',
    goal: 'Buy one refit off the shelf and fly the next contract with it fitted.',
    check: (s) => num(s, 'refitsOwned') >= 1 && num(s, 'contractsDone') >= 2,
  },
  {
    id: 'work-the-front', name: 'Lesson 6 — Work the front',
    goal: 'Finish contracts under two different weather fronts. Wind is a tool, not a surprise.',
    check: (s) => num(s, 'frontsDone') >= 2,
  },
  {
    id: 'clean-hands', name: 'Lesson 7 — Clean hands',
    goal: 'Finish three contracts in a row with no damage to the airframe.',
    check: (s) => num(s, 'cleanStreak') >= 3,
  },
  {
    id: 'sign-the-page', name: 'Lesson 8 — Sign the page',
    goal: 'Earn an S grade. Coverage, drift and the landing all on the same contract.',
    check: (s) => num(s, 'sGrades') >= 1 || s?.bestGrade === 'S' || s?.grade === 'S',
  },
];

const BY_ID = new Map(LESSONS.map((l) => [l.id, l]));

/** Look up one lesson by id; returns null for an unknown id. */
export function lessonById(id) {
  return BY_ID.get(id) ?? null;
}

/**
 * The first lesson not in doneIds, or null when all eight are signed off.
 * Lessons are meant in order, so this is the one shown on the board.
 */
export function nextLesson(doneIds = []) {
  const done = new Set(doneIds);
  return LESSONS.find((lesson) => !done.has(lesson.id)) ?? null;
}

/**
 * Lessons whose check passes now but are not signed off yet. Call after each
 * contract; sign off every id returned, in lesson order.
 */
export function passedLessons(state, doneIds = []) {
  const done = new Set(doneIds);
  return LESSONS.filter((lesson) => !done.has(lesson.id) && lesson.check(state ?? {}));
}

/** Sign-off fraction for the logbook screen: { done, total, label }. */
export function lessonProgress(doneIds = []) {
  const known = new Set(doneIds.filter((id) => BY_ID.has(id)));
  return { done: known.size, total: LESSONS.length, label: `${known.size} / ${LESSONS.length}` };
}
