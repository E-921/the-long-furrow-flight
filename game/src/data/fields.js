// Field table: the twelve named fields that make up the board geometry.
export const FIELDS = [
  {
    id: "north-quarter",
    name: "North Quarter",
    acres: 160,
    crop: "wheat",
    soil: "clay loam",
    irrigation: "dryland",
    elevatorFt: 42,
    stripHeading: 90,
    neighbours: ["pivot-nine", "school-section"],
  },
  {
    id: "pivot-nine",
    name: "Pivot Nine",
    acres: 132,
    crop: "corn",
    soil: "sandy loam",
    irrigation: "centre pivot",
    elevatorFt: 28,
    stripHeading: 0,
    neighbours: ["north-quarter", "creek-bottom"],
  },
  {
    id: "creek-bottom",
    name: "Creek Bottom",
    acres: 96,
    crop: "alfalfa",
    soil: "silt loam",
    irrigation: "flood ditch",
    elevatorFt: 12,
    stripHeading: 45,
    neighbours: ["pivot-nine", "rail-siding"],
  },
  {
    id: "school-section",
    name: "School Section",
    acres: 160,
    crop: "soy",
    soil: "black loam",
    irrigation: "dryland",
    elevatorFt: 35,
    stripHeading: 90,
    neighbours: ["north-quarter", "elevator-flat"],
  },
  {
    id: "elevator-flat",
    name: "Elevator Flat",
    acres: 80,
    crop: "canola",
    soil: "clay loam",
    irrigation: "dryland",
    elevatorFt: 58,
    stripHeading: 180,
    neighbours: ["school-section", "rail-siding"],
  },
  {
    id: "rail-siding",
    name: "Rail Siding",
    acres: 120,
    crop: "barley",
    soil: "gravel loam",
    irrigation: "dryland",
    elevatorFt: 22,
    stripHeading: 270,
    neighbours: ["creek-bottom", "elevator-flat"],
  },
  {
    id: "coulee-oats",
    name: "Coulee Oats",
    acres: 74,
    crop: "oats",
    soil: "silt loam",
    irrigation: "dryland",
    elevatorFt: 18,
    stripHeading: 135,
    neighbours: ["creek-bottom", "sunflower-bench"],
  },
  {
    id: "sunflower-bench",
    name: "Sunflower Bench",
    acres: 110,
    crop: "sunflower",
    soil: "sandy clay",
    irrigation: "centre pivot",
    elevatorFt: 31,
    stripHeading: 90,
    neighbours: ["coulee-oats", "cotton-row"],
  },
  {
    id: "cotton-row",
    name: "Cotton Row",
    acres: 145,
    crop: "cotton",
    soil: "red clay",
    irrigation: "drip lines",
    elevatorFt: 9,
    stripHeading: 0,
    neighbours: ["sunflower-bench", "sorghum-strip"],
  },
  {
    id: "sorghum-strip",
    name: "Sorghum Strip",
    acres: 88,
    crop: "sorghum",
    soil: "sandy loam",
    irrigation: "dryland",
    elevatorFt: 16,
    stripHeading: 180,
    neighbours: ["cotton-row", "potato-pivot"],
  },
  {
    id: "potato-pivot",
    name: "Potato Pivot",
    acres: 126,
    crop: "potato",
    soil: "volcanic loam",
    irrigation: "centre pivot",
    elevatorFt: 24,
    stripHeading: 45,
    neighbours: ["sorghum-strip", "beet-ground"],
  },
  {
    id: "beet-ground",
    name: "Beet Ground",
    acres: 102,
    crop: "sugar-beet",
    soil: "clay loam",
    irrigation: "furrow",
    elevatorFt: 14,
    stripHeading: 270,
    neighbours: ["potato-pivot", "north-quarter"],
  },
];

const FIELD_INDEX = new Map(FIELDS.map((field) => [field.id, field]));

// Look up one field by id; returns null for an unknown id.
export function fieldById(id) {
  return FIELD_INDEX.get(id) ?? null;
}

// Neighbouring fields, resolved to records, for priced divert choices.
export function neighbourFields(field) {
  if (!field) return [];
  return field.neighbours.map(fieldById).filter(Boolean);
}

// Total acres across the whole board.
export function totalAcres() {
  return FIELDS.reduce((sum, field) => sum + field.acres, 0);
}

// Fields growing one crop, in board order.
export function fieldsForCrop(cropId) {
  return FIELDS.filter((field) => field.crop === cropId);
}
