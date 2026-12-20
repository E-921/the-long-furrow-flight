// Weather fronts: the four seasons the contract board is dealt across.
export const FRONTS = [
  {
    id: "spring-thaw",
    name: "Spring Thaw",
    windKt: [4, 9],
    gustKt: 13,
    visibility: "8 miles, haze at the coulee",
    light: "long morning, sun clear of the elevator by 07:10",
    description: "Cold ground, soft strip edges, and a light north wind that steadies after sunrise.",
  },
  {
    id: "summer-drift",
    name: "Summer Drift",
    windKt: [8, 15],
    gustKt: 21,
    visibility: "10 miles, heat shimmer over bare soil",
    light: "hard midday light until 20:40",
    description: "Warm south wind carries spray off the swath and builds through the afternoon.",
  },
  {
    id: "harvest-haze",
    name: "Harvest Haze",
    windKt: [3, 8],
    gustKt: 11,
    visibility: "5 miles in dust near the combines",
    light: "amber light, short shadows by 18:30",
    description: "Dust hangs over cut fields and the wind drops, then turns without much warning.",
  },
  {
    id: "first-frost",
    name: "First Frost",
    windKt: [6, 12],
    gustKt: 17,
    visibility: "12 miles, frost fog in low ground",
    light: "low sun, usable light ends at 17:15",
    description: "Clear cold air, a short working day, and fog that sits in the creek bottom.",
  },
];

const FRONT_INDEX = new Map(FRONTS.map((front) => [front.id, front]));

// Look up one front by id; returns null for an unknown id.
export function frontById(id) {
  return FRONT_INDEX.get(id) ?? null;
}

// Roll one sortie's weather from a front. rng() must return [0, 1).
// Wind lands inside the front range; gusts sit above it, capped at gustKt.
export function rollWeather(front, rng) {
  const roll = typeof rng === "function" ? rng : Math.random;
  const [lowKt, highKt] = front.windKt;
  const windKt = Math.round((lowKt + roll() * (highKt - lowKt)) * 10) / 10;
  const gustSpread = Math.max(0, front.gustKt - windKt);
  const gustKt = Math.round((windKt + roll() * gustSpread) * 10) / 10;
  const windFromDeg = Math.floor(roll() * 36) * 10;
  return {
    frontId: front.id,
    windKt,
    gustKt,
    windFromDeg,
    visibility: front.visibility,
    light: front.light,
    description: front.description,
  };
}

// True when rolled wind is at or under a contract's wind limit.
export function withinWindLimit(weather, windLimitKt) {
  return weather.windKt <= windLimitKt;
}
