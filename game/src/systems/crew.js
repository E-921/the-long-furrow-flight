// crew.js — six people on the ground who talk to the pilot.
// Each crew member has a role, a name, a plain skill note, and a bank of
// radio/ground lines. crewLine(role, rng) picks one line; rng is a function
// returning 0-1 (pass the seeded game rng so shot mode stays deterministic).

export const CREW = [
  {
    role: 'dispatcher',
    name: 'Marla Voss',
    skill: 'Runs the contract board; knows which farmer pays on the day.',
    lines: [
      'Board is full, coffee is on. Pick a field and go.',
      'Hendricks wants his wheat done before the front hits.',
      'That contract pays in bushels, same as always. No cheques.',
      'Wind picks up at two. The early fields are the easy money.',
      'Log it when you land. No log, no pay, you know the rule.',
      'Two farmers called already. Both swear their field is first.',
      'Fuel truck comes Thursday. Mind what is in the tank.',
      'You bent it, you write it up. That is the whole policy.',
      'Good pass. The farmer just rang to say so, near enough.',
    ],
  },
  {
    role: 'mechanic',
    name: 'Earl Tindall',
    skill: 'Keeps the duster flying; reads a plug like a weather map.',
    lines: [
      'She is fuelled, oiled, and only leaking where she always leaks.',
      'Watch the head temp on a full hopper. She runs hot in July.',
      'That gear leg took a knock. Land soft or pay me in bushels.',
      'Boom tips are clean. Keep them out of the fence wire.',
      'I timed the mags. Anything else is your right hand.',
      'Prop has a nick. Small one. I will dress it tonight.',
      'Full throttle all pass will cook her. Ease off in the turn.',
      'Tires are soft for the dirt. Do not drag a brake.',
      'Bring her back in one piece and I will keep her that way.',
    ],
  },
  {
    role: 'loader',
    name: 'Pete Sandoval',
    skill: 'Mixes and loads chemical; fastest hose hand in the county.',
    lines: [
      'Hopper is full and mixed to the label. Mind the weight.',
      'That batch foams if you slosh it. Smooth turns, please.',
      'Rinse water is in the blue tank when you get back.',
      'You sprayed the headland again. I can see it from here.',
      'Next load is ready when you are. No queue today.',
      'Watch the drift near the creek. That water goes to town.',
      'Gallons in, acres out. The math has to match the log.',
      'Wind is pushing your plume east. Aim west of the line.',
      'Empty hopper lands easier. Just saying.',
    ],
  },
  {
    role: 'weather',
    name: 'June Park',
    skill: 'Reads fronts off the county radar and a wet finger.',
    lines: [
      'Front comes through tonight. Spray ahead of it or wait it out.',
      'Crosswind builds by noon, ten knots and gusty.',
      'Calm at dawn, same as yesterday. Best spraying of the day.',
      'That haze is dust, not rain. Visibility holds till dusk.',
      'Thermals over the ploughed field will bump you at midday.',
      'Wind veers north after the front. Plan the drift for it.',
      'Light goes at eight-forty. Last pass by eight-twenty.',
      'Dew is heavy this morning. Chemical will stick fine.',
      'Storm cell south of the river. It is not coming here. Probably.',
    ],
  },
  {
    role: 'farmer',
    name: 'Walter Hendricks',
    skill: 'Grows wheat and opinions; pays fair and checks the swaths.',
    lines: [
      'Mind the pivot in the north field. It does not move for planes.',
      'Aphids are in the wheat. Every day late costs me bushels.',
      'Spray the corners too. Bugs do not read maps.',
      'My boy watches from the elevator. Give him a clean pass.',
      'Last fellow missed a strip you could land a truck on.',
      'Pay is on the board. Do it right and there is more next week.',
      'Keep off the neighbour alfalfa. We are barely speaking as it is.',
      'That field fed this family forty years. Treat it that way.',
      'Saw your last pass from the road. Straight as a fence line.',
    ],
  },
  {
    role: 'strip',
    name: 'Dot Reilly',
    skill: 'Runs the dirt strip, the windsock, and the strip lights.',
    lines: [
      'Strip is clear, sock is honest, lights are on for dusk.',
      'Deer near the far end at first light. Buzz them once.',
      'Ruts after the rain. Land long, roll out slow.',
      'Neighbour strip will take you if the light goes. It costs, mind.',
      'PAPI lights are two red, two white when you are on slope.',
      'No fuel at the far strip. Count your gallons before you go.',
      'Wind favours the west end. Land into it, not across it.',
      'I will have the truck lights on if you come in late.',
      'Grease one for the logbook. Earl is watching, as always.',
    ],
  },
];

const BY_ROLE = new Map(CREW.map((c) => [c.role, c]));

/** Look up one crew member by role; returns null for an unknown role. */
export function crewByRole(role) {
  return BY_ROLE.get(role) ?? null;
}

/**
 * One line from a crew member's bank. rng defaults to Math.random; pass the
 * seeded rng for deterministic shots. Unknown role returns an empty string.
 */
export function crewLine(role, rng = Math.random) {
  const member = BY_ROLE.get(role);
  if (!member) return '';
  const roll = typeof rng === 'function' ? rng() : Math.random();
  const index = Math.min(member.lines.length - 1, Math.max(0, Math.floor(roll * member.lines.length)));
  return member.lines[index];
}

/** A line with the speaker tagged, ready for the radio strip: "Marla Voss: …". */
export function radioCall(role, rng = Math.random) {
  const member = BY_ROLE.get(role);
  if (!member) return '';
  return `${member.name}: ${crewLine(role, rng)}`;
}

/** Roles in board order, for laying out the crew row. */
export function crewRoles() {
  return CREW.map((c) => c.role);
}
