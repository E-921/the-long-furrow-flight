// Pest pressure table: which crops each pest hits and what counters it.
export const PESTS = [
  {
    id: "wheat-rust",
    name: "Leaf rust",
    cropIds: ["wheat", "barley"],
    pressure: 0.72,
    damagePerDay: 1.8,
    counterChemicalId: "tebuconazole",
    sign: "Orange pustules dust the underside of the flag leaf.",
  },
  {
    id: "corn-borer",
    name: "European corn borer",
    cropIds: ["corn", "sorghum"],
    pressure: 0.66,
    damagePerDay: 2.4,
    counterChemicalId: "bifenthrin-2",
    sign: "Shot holes line the whorl leaves in a straight row.",
  },
  {
    id: "alfalfa-weevil",
    name: "Alfalfa weevil",
    cropIds: ["alfalfa"],
    pressure: 0.61,
    damagePerDay: 1.5,
    counterChemicalId: "malathion-57",
    sign: "Larvae leave the growing tips looking frosted and ragged.",
  },
  {
    id: "bean-leaf-beetle",
    name: "Bean leaf beetle",
    cropIds: ["soy"],
    pressure: 0.48,
    damagePerDay: 1.1,
    counterChemicalId: "malathion-57",
    sign: "Round holes appear between the veins of young trifoliates.",
  },
  {
    id: "flea-beetle",
    name: "Crucifer flea beetle",
    cropIds: ["canola", "sugar-beet"],
    pressure: 0.57,
    damagePerDay: 1.3,
    counterChemicalId: "lambda-cyhalothrin",
    sign: "Pinhead pits cover the rosette leaves after a warm noon.",
  },
  {
    id: "net-blotch",
    name: "Net blotch",
    cropIds: ["barley", "oats"],
    pressure: 0.44,
    damagePerDay: 0.9,
    counterChemicalId: "propiconazole",
    sign: "Brown netting spreads along the lower barley leaves.",
  },
  {
    id: "sunflower-moth",
    name: "Sunflower moth",
    cropIds: ["sunflower"],
    pressure: 0.63,
    damagePerDay: 2.1,
    counterChemicalId: "spinosad-sc",
    sign: "Silk webbing gathers where the bud meets the stem.",
  },
  {
    id: "bollworm",
    name: "Cotton bollworm",
    cropIds: ["cotton", "corn"],
    pressure: 0.78,
    damagePerDay: 2.9,
    counterChemicalId: "bifenthrin-2",
    sign: "Chewed squares drop to the furrow with frass at the hole.",
  },
  {
    id: "headworm",
    name: "Sorghum headworm",
    cropIds: ["sorghum", "sunflower"],
    pressure: 0.59,
    damagePerDay: 1.9,
    counterChemicalId: "lambda-cyhalothrin",
    sign: "Heads show pale feeding scars before the grain hardens.",
  },
  {
    id: "potato-beetle",
    name: "Colorado potato beetle",
    cropIds: ["potato"],
    pressure: 0.81,
    damagePerDay: 3.2,
    counterChemicalId: "spinosad-sc",
    sign: "Orange egg clusters sit under the leaves near the row ends.",
  },
  {
    id: "soy-aphid",
    name: "Soybean aphid",
    cropIds: ["soy"],
    pressure: 0.69,
    damagePerDay: 1.6,
    counterChemicalId: "imidacloprid",
    sign: "Sticky leaves curl and ants run the stems all afternoon.",
  },
  {
    id: "pod-midge",
    name: "Canola pod midge",
    cropIds: ["canola"],
    pressure: 0.52,
    damagePerDay: 1.4,
    counterChemicalId: "dimethoate-4e",
    sign: "Pods swell crooked and split along one seam.",
  },
  {
    id: "leaf-spot",
    name: "Cercospora leaf spot",
    cropIds: ["sugar-beet", "soy"],
    pressure: 0.55,
    damagePerDay: 1.2,
    counterChemicalId: "propiconazole",
    sign: "Grey spots with red rims ring the outer beet leaves.",
  },
  {
    id: "head-scab",
    name: "Fusarium head blight",
    cropIds: ["wheat", "barley", "oats"],
    pressure: 0.74,
    damagePerDay: 2.6,
    counterChemicalId: "azoxystrobin",
    sign: "Bleached spikelets stand out white against green heads.",
  },
  {
    id: "cutworm",
    name: "Variegated cutworm",
    cropIds: ["alfalfa", "corn", "sugar-beet"],
    pressure: 0.46,
    damagePerDay: 1.7,
    counterChemicalId: "chlorpyrifos-4",
    sign: "Seedlings fall over at soil level in a short arc of row.",
  },
  {
    id: "sunflower-rust",
    name: "Sunflower rust",
    cropIds: ["sunflower"],
    pressure: 0.5,
    damagePerDay: 1.0,
    counterChemicalId: "tebuconazole",
    sign: "Cinnamon pustules speckle the oldest leaves first.",
  },
  {
    id: "late-blight",
    name: "Potato late blight",
    cropIds: ["potato"],
    pressure: 0.85,
    damagePerDay: 3.8,
    counterChemicalId: "azoxystrobin",
    sign: "Dark water-soaked patches spread from the leaf edges overnight.",
  },
  {
    id: "root-aphid",
    name: "Sugar beet root aphid",
    cropIds: ["sugar-beet"],
    pressure: 0.58,
    damagePerDay: 1.5,
    counterChemicalId: "sulfoxaflor",
    sign: "Rows yellow in patches and roots come up white with wax.",
  },
];

const PEST_INDEX = new Map(PESTS.map((pest) => [pest.id, pest]));

// Look up one pest by id; returns null for an unknown id.
export function pestById(id) {
  return PEST_INDEX.get(id) ?? null;
}

// Pests that feed on one crop, worst pressure first.
export function pestsForCrop(cropId) {
  return PESTS
    .filter((pest) => pest.cropIds.includes(cropId))
    .sort((a, b) => b.pressure - a.pressure);
}

// Bushels lost per day if a pest is left untreated on a field.
export function dailyLossBushels(pest, acres) {
  if (!pest || !(acres > 0)) return 0;
  return Math.round(pest.damagePerDay * pest.pressure * acres) / 10;
}

// The single worst pest for a crop, or null when none is listed.
export function worstPestForCrop(cropId) {
  return pestsForCrop(cropId)[0] ?? null;
}
