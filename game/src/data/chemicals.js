// Chemical shelf: rate, cost in bushels, drift behaviour, rainfast time.
export const CHEMICALS = [
  {
    id: "malathion-57",
    name: "Malathion 57 EC",
    rateGalPerAcre: 0.42,
    costBushels: 9,
    driftFactor: 0.82,
    rainfastHours: 4,
    targets: ["alfalfa-weevil", "bean-leaf-beetle"],
  },
  {
    id: "bifenthrin-2",
    name: "Bifenthrin 2 EC",
    rateGalPerAcre: 0.18,
    costBushels: 14,
    driftFactor: 0.64,
    rainfastHours: 6,
    targets: ["corn-borer", "bollworm"],
  },
  {
    id: "chlorpyrifos-4",
    name: "Chlorpyrifos 4E",
    rateGalPerAcre: 0.5,
    costBushels: 12,
    driftFactor: 0.77,
    rainfastHours: 5,
    targets: ["cutworm", "root-aphid"],
  },
  {
    id: "lambda-cyhalothrin",
    name: "Lambda-cyhalothrin 1EC",
    rateGalPerAcre: 0.16,
    costBushels: 16,
    driftFactor: 0.58,
    rainfastHours: 8,
    targets: ["flea-beetle", "headworm"],
  },
  {
    id: "spinosad-sc",
    name: "Spinosad SC",
    rateGalPerAcre: 0.22,
    costBushels: 21,
    driftFactor: 0.49,
    rainfastHours: 6,
    targets: ["potato-beetle", "sunflower-moth"],
  },
  {
    id: "tebuconazole",
    name: "Tebuconazole 3.6F",
    rateGalPerAcre: 0.31,
    costBushels: 18,
    driftFactor: 0.55,
    rainfastHours: 10,
    targets: ["wheat-rust", "sunflower-rust"],
  },
  {
    id: "propiconazole",
    name: "Propiconazole 41.8",
    rateGalPerAcre: 0.28,
    costBushels: 15,
    driftFactor: 0.6,
    rainfastHours: 9,
    targets: ["net-blotch", "leaf-spot"],
  },
  {
    id: "azoxystrobin",
    name: "Azoxystrobin 2.08",
    rateGalPerAcre: 0.36,
    costBushels: 23,
    driftFactor: 0.52,
    rainfastHours: 12,
    targets: ["head-scab", "late-blight"],
  },
  {
    id: "imidacloprid",
    name: "Imidacloprid 4F",
    rateGalPerAcre: 0.2,
    costBushels: 17,
    driftFactor: 0.47,
    rainfastHours: 7,
    targets: ["soy-aphid", "soy-aphid"],
  },
  {
    id: "thiamethoxam",
    name: "Thiamethoxam 25WG",
    rateGalPerAcre: 0.14,
    costBushels: 19,
    driftFactor: 0.44,
    rainfastHours: 7,
    targets: ["flea-beetle", "bean-leaf-beetle"],
  },
  {
    id: "cypermethrin",
    name: "Cypermethrin 3EC",
    rateGalPerAcre: 0.24,
    costBushels: 11,
    driftFactor: 0.69,
    rainfastHours: 5,
    targets: ["bollworm", "headworm"],
  },
  {
    id: "carbaryl-4l",
    name: "Carbaryl 4L",
    rateGalPerAcre: 0.65,
    costBushels: 8,
    driftFactor: 0.85,
    rainfastHours: 3,
    targets: ["alfalfa-weevil", "cutworm"],
  },
  {
    id: "dimethoate-4e",
    name: "Dimethoate 4E",
    rateGalPerAcre: 0.45,
    costBushels: 10,
    driftFactor: 0.74,
    rainfastHours: 4,
    targets: ["soy-aphid", "pod-midge"],
  },
  {
    id: "chlorantraniliprole",
    name: "Chlorantraniliprole 1.67",
    rateGalPerAcre: 0.27,
    costBushels: 26,
    driftFactor: 0.41,
    rainfastHours: 14,
    targets: ["corn-borer", "sunflower-moth"],
  },
  {
    id: "mancozeb-75",
    name: "Mancozeb 75DF",
    rateGalPerAcre: 0.58,
    costBushels: 13,
    driftFactor: 0.66,
    rainfastHours: 8,
    targets: ["late-blight", "leaf-spot"],
  },
  {
    id: "pyraclostrobin",
    name: "Pyraclostrobin 2.09",
    rateGalPerAcre: 0.33,
    costBushels: 25,
    driftFactor: 0.5,
    rainfastHours: 12,
    targets: ["head-scab", "net-blotch"],
  },
  {
    id: "sulfoxaflor",
    name: "Sulfoxaflor 2SC",
    rateGalPerAcre: 0.19,
    costBushels: 22,
    driftFactor: 0.46,
    rainfastHours: 9,
    targets: ["soy-aphid", "root-aphid"],
  },
  {
    id: "nov-aluron",
    name: "Novaluron 0.83EC",
    rateGalPerAcre: 0.3,
    costBushels: 20,
    driftFactor: 0.53,
    rainfastHours: 11,
    targets: ["potato-beetle", "pod-midge"],
  },
];

const CHEMICAL_INDEX = new Map(CHEMICALS.map((chemical) => [chemical.id, chemical]));

// Look up one chemical by id; returns null for an unknown id.
export function chemicalById(id) {
  return CHEMICAL_INDEX.get(id) ?? null;
}

// Gallons to load for one contract at the chemical's labelled rate.
export function gallonsFor(contract, chemical) {
  if (!contract || !chemical) return 0;
  return Math.round(contract.acres * chemical.rateGalPerAcre * 10) / 10;
}

// Chemicals that list one pest among their targets.
export function chemicalsForPest(pestId) {
  return CHEMICALS.filter((chemical) => chemical.targets.includes(pestId));
}

// Sideways plume drift in metres for a wind speed and release height.
// Higher driftFactor and higher release both push the plume further.
export function driftMetres(chemical, windKt, releaseFt) {
  if (!chemical) return 0;
  const metres = chemical.driftFactor * windKt * (releaseFt / 10);
  return Math.round(metres * 10) / 10;
}
