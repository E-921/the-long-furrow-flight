// shots.js — deterministic posed states for the four screenshots.
// Each pose is real game state rendered by the normal draw path:
// cover (mid spray pass), board (contract board), approach (dusk landing),
// logbook (graded entry with recorder trace). No compositing.

export const SHOT_NAMES = ['cover', 'board', 'approach', 'logbook'];

export function shotFromUrl(search) {
  const params = new URLSearchParams(search || '');
  const shot = params.get('shot');
  if (!SHOT_NAMES.includes(shot)) return null;
  const seed = Number(params.get('seed') || 7);
  return { name: shot, seed: Number.isFinite(seed) ? seed : 7 };
}

export function coverPose() {
  return {
    screen: 'fly', contractIndex: 5, passIndex: 1, passesDone: 1,
    coverage: 0.62, acresDone: 148, gallonsLeft: 214,
    windKt: 9, windDirDeg: 240, light01: 0.86,
    plane: { speedKt: 104, altFt: 118, headingDeg: 268, bankDeg: -14, pitchDeg: 2, throttle: 0.78, fuelGal: 46, heat01: 0.44, sprayOn: true, stall: false },
    callout: 'PASS 2 OF 3', calloutSub: 'ON THE SWATH · DRIFT 6 M LEFT', score: 1840,
  };
}

export function boardPose() {
  return { screen: 'board', contractIndex: 5, refitIndex: 3, bushels: 412, contractsDone: 9, featsDone: 11, light01: 0.8 };
}

export function approachPose() {
  return {
    screen: 'fly', contractIndex: 5, passIndex: 3, passesDone: 3,
    coverage: 0.94, acresDone: 238, gallonsLeft: 38,
    windKt: 7, windDirDeg: 255, light01: 0.22, landing: true,
    plane: { speedKt: 78, altFt: 340, headingDeg: 270, bankDeg: 3, pitchDeg: -4, throttle: 0.34, fuelGal: 18, heat01: 0.28, sprayOn: false, stall: false },
    callout: 'STRIP AHEAD', calloutSub: 'TWO WHITE, TWO RED · 78 KT', score: 2610,
  };
}

export function logbookPose() {
  return {
    screen: 'logbook', contractIndex: 5, grade: 'S', score: 2914,
    coverage: 0.96, driftScore: 0.91, landingScore: 0.94,
    featsDone: 12, contractsDone: 10, bushels: 468, light01: 0.7,
  };
}

export function poseForShot(name) {
  if (name === 'cover') return coverPose();
  if (name === 'board') return boardPose();
  if (name === 'approach') return approachPose();
  if (name === 'logbook') return logbookPose();
  return null;
}
