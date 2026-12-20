// Crop table for THE LONG FURROW: colour, spray window, growth stages, price.
export const CROPS = [
  {
    id: "wheat",
    name: "Hard red wheat",
    colour: "#d9a441",
    sprayWindow: "flag leaf to early milk",
    growthStages: [
      "tillering",
      "jointing",
      "boot",
      "heading",
      "milk",
    ],
    pricePerBushel: 6.4,
  },
  {
    id: "corn",
    name: "Field corn",
    colour: "#3f7d2e",
    sprayWindow: "V6 to tassel",
    growthStages: [
      "V3 leaf",
      "V6 leaf",
      "V12 leaf",
      "tassel",
      "silk",
    ],
    pricePerBushel: 4.85,
  },
  {
    id: "alfalfa",
    name: "Alfalfa hay",
    colour: "#4c9a4c",
    sprayWindow: "8-inch regrowth to bud",
    growthStages: [
      "crown sprout",
      "stem stretch",
      "bud",
      "first flower",
      "full flower",
    ],
    pricePerBushel: 5.2,
  },
  {
    id: "soy",
    name: "Soybean",
    colour: "#6aa84f",
    sprayWindow: "R1 to R3 pods",
    growthStages: [
      "V2 trifoliate",
      "V5 trifoliate",
      "R1 flower",
      "R3 pod",
      "R5 seed fill",
    ],
    pricePerBushel: 11.6,
  },
  {
    id: "canola",
    name: "Canola",
    colour: "#e3c832",
    sprayWindow: "rosette to 20 percent bloom",
    growthStages: [
      "rosette",
      "bolting",
      "bud",
      "bloom",
      "pod set",
    ],
    pricePerBushel: 13.9,
  },
  {
    id: "barley",
    name: "Malting barley",
    colour: "#c9a86a",
    sprayWindow: "stem extension to awns out",
    growthStages: [
      "tillering",
      "jointing",
      "boot",
      "awn emergence",
      "soft dough",
    ],
    pricePerBushel: 5.75,
  },
  {
    id: "oats",
    name: "Oats",
    colour: "#b8a86b",
    sprayWindow: "jointing to panicle out",
    growthStages: [
      "tillering",
      "jointing",
      "boot",
      "panicle",
      "milk",
    ],
    pricePerBushel: 3.9,
  },
  {
    id: "sunflower",
    name: "Oil sunflower",
    colour: "#e0a81c",
    sprayWindow: "V8 to bud face",
    growthStages: [
      "V4 leaf",
      "V8 leaf",
      "bud",
      "ray flower",
      "seed fill",
    ],
    pricePerBushel: 14.4,
  },
  {
    id: "cotton",
    name: "Upland cotton",
    colour: "#7a9a52",
    sprayWindow: "first square to open boll",
    growthStages: [
      "cotyledon",
      "squaring",
      "white flower",
      "boll set",
      "boll open",
    ],
    pricePerBushel: 16.8,
  },
  {
    id: "sorghum",
    name: "Grain sorghum",
    colour: "#8a6d3b",
    sprayWindow: "boot to soft dough",
    growthStages: [
      "five leaf",
      "growing point",
      "boot",
      "flower",
      "soft dough",
    ],
    pricePerBushel: 4.35,
  },
  {
    id: "potato",
    name: "Russet potato",
    colour: "#5d8a4a",
    sprayWindow: "row closure to vine kill",
    growthStages: [
      "sprout",
      "row closure",
      "tuber set",
      "tuber bulk",
      "skin set",
    ],
    pricePerBushel: 9.7,
  },
  {
    id: "sugar-beet",
    name: "Sugar beet",
    colour: "#4e7d46",
    sprayWindow: "4-leaf to canopy close",
    growthStages: [
      "two leaf",
      "four leaf",
      "eight leaf",
      "canopy close",
      "root swell",
    ],
    pricePerBushel: 7.15,
  },
];

const CROP_INDEX = new Map(CROPS.map((crop) => [crop.id, crop]));

// Look up one crop by id; returns null for an unknown id.
export function cropById(id) {
  return CROP_INDEX.get(id) ?? null;
}

// True when the named crop is inside its listed spray window label.
export function sprayWindowLabel(crop) {
  return crop ? `${crop.name}: spray ${crop.sprayWindow}` : "unknown crop";
}

// Bushel value of a whole field at the listed price, before spray cost.
export function fieldValueBushels(crop, acres) {
  if (!crop || !(acres > 0)) return 0;
  return Math.round(acres * crop.pricePerBushel * 10) / 10;
}
