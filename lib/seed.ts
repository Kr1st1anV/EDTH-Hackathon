import type {
  Bus,
  Lighthouse,
  Citizen,
  Alert,
  BlackoutZone,
  DemandRequest,
  ContainerUnit,
  CarePoint,
  Substation,
  SupplyItem,
  KritisSite,
} from "./types";
import { normalizeCitizenProfile, householdFromSize } from "./vulnerability";

// ============================================================
// BERLIN — real city, real coordinates, neutral professional
// labels. Winter-blackout scenario in the central districts.
//
// Fixed lighthouses follow the BBK "Katastrophenleuchttürme"
// concept: 2 per Bezirk at well-known public buildings
// (Rathaus / Schule / Feuerwache), plus one in each adjacent
// town. Per BBK planning: catchment ~5000-8000 residents,
// walking distance 3-4 km, expect ~1% needing assistance.
// Service mix mirrors the BBK ranking: information (96%),
// first aid (77%), coordination (49%), shelter/heat (43%).
// ============================================================

export const CITY = {
  name: "Berlin",
  center: [52.52, 13.405] as [number, number],
  zoom: 11,
};

// ---- HQ depot: where depleted care buses refill --------------
export const HQ_DEPOT = {
  id: "depot",
  name: "BVG-Betriebshof Lichtenberg",
  pos: [52.5121, 13.4906] as [number, number],
};

/** Fresh, varied full loadout (used when a bus finishes refilling at the depot). */
export function freshLoadout(rnd: () => number = Math.random): SupplyItem[] {
  const v = (base: number, spread: number) => Math.round(base + (rnd() - 0.5) * spread);
  return [
    { category: "water", label: "Drinking water", quantity: v(280, 60), unit: "L" },
    { category: "food", label: "Ready meals", quantity: v(180, 60), unit: "pcs" },
    { category: "warmth", label: "Thermal blankets", quantity: v(70, 24), unit: "pcs" },
    { category: "power", label: "Power banks", quantity: v(50, 20), unit: "pcs" },
    { category: "medical", label: "First-aid kits", quantity: v(8, 4), unit: "kits" },
  ];
}

/** Plausible mid-stock loadout for a requisitioned line bus (supply score ~4-8). */
export function requisitionLoadout(rnd: () => number = Math.random): SupplyItem[] {
  const f = 0.45 + rnd() * 0.45; // 45-90% of a full loadout
  return freshLoadout(rnd)
    .map((it) => ({ ...it, quantity: Math.max(2, Math.round(it.quantity * f)) }))
    .filter((_, i) => i < 3 + Math.floor(rnd() * 3)); // 3-5 item categories
}

// ---- Lighthouse factory ------------------------------------
function lh(
  id: string,
  name: string,
  pos: [number, number],
  catchmentResidents: number,
  services: string[],
  opts: Partial<Lighthouse> = {},
): Lighthouse {
  return {
    id,
    name,
    type: "official",
    pos,
    status: "ok",
    services,
    occupancy: 0,
    capacity: 120,
    languages: ["DE", "EN"],
    accessible: true,
    catchmentResidents,
    ...opts,
  };
}

// BBK-ranked service bundles
const SVC_FULL = ["info", "medical", "coordination", "heat", "charging"]; // flagship sites
const SVC_STD = ["info", "medical", "heat", "charging"];
const SVC_COORD = ["info", "medical", "coordination", "charging"];
const SVC_BASE = ["info", "charging"];

export const seedLighthouses: Lighthouse[] = [
  // ---- 2 per Bezirk (12 Bezirke) ----
  lh("lh-mitte-1", "Rotes Rathaus", [52.5186, 13.4083], 7800, SVC_FULL, {
    occupancy: 47, languages: ["DE", "EN", "UA", "AR"],
  }),
  lh("lh-mitte-2", "Feuerwache Wedding", [52.547, 13.355], 6900, SVC_COORD),
  lh("lh-fk-1", "Rathaus Kreuzberg", [52.493, 13.389], 7400, SVC_FULL, {
    status: "crit", occupancy: 96, capacity: 96, accessible: false, languages: ["DE", "EN", "TR"],
  }),
  lh("lh-fk-2", "Sporthalle Friedrichshain", [52.527, 13.439], 6800, SVC_STD, {
    status: "warn", occupancy: 88, capacity: 100,
  }),
  lh("lh-pankow-1", "Rathaus Pankow", [52.569, 13.402], 7200, SVC_FULL),
  lh("lh-pankow-2", "Grundschule Prenzlauer Berg", [52.539, 13.424], 6400, SVC_STD, {
    occupancy: 12, capacity: 140,
  }),
  lh("lh-cw-1", "Rathaus Charlottenburg", [52.506, 13.304], 7600, SVC_FULL),
  lh("lh-cw-2", "Feuerwache Wilmersdorf", [52.487, 13.32], 5800, SVC_COORD),
  lh("lh-spandau-1", "Rathaus Spandau", [52.535, 13.199], 6600, SVC_FULL),
  lh("lh-spandau-2", "Grundschule Haselhorst", [52.545, 13.233], 5200, SVC_BASE),
  lh("lh-sz-1", "Rathaus Steglitz", [52.456, 13.322], 6800, SVC_STD),
  lh("lh-sz-2", "Feuerwache Zehlendorf", [52.434, 13.259], 5100, SVC_COORD),
  lh("lh-ts-1", "Rathaus Schöneberg", [52.485, 13.344], 7500, SVC_FULL),
  lh("lh-ts-2", "Sporthalle Tempelhof", [52.466, 13.386], 5900, SVC_STD),
  lh("lh-nk-1", "Rathaus Neukölln", [52.481, 13.435], 8000, SVC_FULL, {
    status: "warn", occupancy: 74, languages: ["DE", "EN", "TR", "AR"],
  }),
  lh("lh-nk-2", "Grundschule Gropiusstadt", [52.426, 13.466], 6200, SVC_BASE),
  lh("lh-tk-1", "Rathaus Köpenick", [52.445, 13.574], 6300, SVC_STD),
  lh("lh-tk-2", "Feuerwache Treptow", [52.49, 13.453], 5400, SVC_COORD),
  lh("lh-mh-1", "Rathaus Marzahn", [52.545, 13.563], 6700, SVC_STD),
  lh("lh-mh-2", "Grundschule Hellersdorf", [52.536, 13.606], 5600, SVC_BASE),
  lh("lh-li-1", "Rathaus Lichtenberg", [52.514, 13.499], 6900, SVC_FULL),
  lh("lh-li-2", "Sporthalle Hohenschönhausen", [52.548, 13.513], 5700, SVC_BASE),
  lh("lh-rd-1", "Rathaus Reinickendorf", [52.587, 13.333], 6500, SVC_STD),
  lh("lh-rd-2", "Feuerwache Tegel", [52.576, 13.29], 5300, SVC_COORD),

  // ---- adjacent towns (Umland) ----
  lh("lh-u-hn", "Rathaus Hohen Neuendorf", [52.665, 13.279], 5500, SVC_STD),
  lh("lh-u-af", "Gemeindezentrum Ahrensfelde", [52.576, 13.576], 5000, SVC_BASE),
  lh("lh-u-sf", "Rathaus Schönefeld", [52.389, 13.506], 5400, SVC_STD),
  lh("lh-u-p", "Rathaus Potsdam", [52.399, 13.059], 7900, SVC_FULL),
  lh("lh-u-t", "Rathaus Teltow", [52.403, 13.27], 5200, SVC_BASE),
  lh("lh-u-f", "Rathaus Falkensee", [52.56, 13.092], 5600, SVC_STD),

  // ---- citizen safe spaces (community-created) ----
  {
    id: "lh-c1",
    name: "Nachbarschaftstreff Neukölln",
    type: "citizen",
    pos: [52.5028, 13.4235],
    status: "ok",
    services: ["heat", "charging"],
    occupancy: 9,
    capacity: 20,
    createdBy: "cit-3",
    note: "Warmes Wohnzimmer, Kaffee, 4 Steckdosen. Klingeln bei Familie R.",
    languages: ["DE", "EN"],
    accessible: false,
  },
  {
    id: "lh-c2",
    name: "Café Morgenrot (privat)",
    type: "citizen",
    pos: [52.5185, 13.3925],
    status: "warn",
    services: ["heat", "water"],
    occupancy: 14,
    capacity: 15,
    createdBy: "cit-7",
    note: "Gasheizung + Wasserkanister. Fast voll.",
    languages: ["DE"],
    accessible: true,
  },

  // ---- fixed shelters: real Berlin bunkers / former ZB-Anlagen ----
  // Sources: Berliner Unterwelten e.V. + BBK Schutzraum-Bestand. Capacities
  // follow the documented figures where known (Pankstraße: 3,339 places).
  {
    id: "lh-s1",
    name: "Schutzraum Hauptbahnhof",
    type: "shelter",
    pos: [52.525, 13.3694],
    status: "ok",
    services: ["heat", "water", "info", "medical"],
    occupancy: 118,
    capacity: 500,
    note: "Fester Schutzraum unter dem Hauptbahnhof. Wasser- und Wärmeversorgung autark.",
    languages: ["DE", "EN", "TR", "UA"],
    accessible: true,
  },
  {
    id: "lh-s2",
    name: "Bunker Blochplatz (Gesundbrunnen)",
    type: "shelter",
    pos: [52.551, 13.3885],
    status: "ok",
    services: ["heat", "water", "info"],
    occupancy: 62,
    capacity: 400,
    note: "Ziviler Schutzraum am Gesundbrunnen (Berliner Unterwelten). Notstromversorgt.",
    languages: ["DE", "EN"],
    accessible: true,
  },
  {
    id: "lh-s3",
    name: "Fichtebunker Kreuzberg",
    type: "shelter",
    pos: [52.4901, 13.4176],
    status: "warn",
    services: ["heat", "water"],
    occupancy: 210,
    capacity: 300,
    note: "Historischer Gasometer-Bunker, Fichtestraße 6. Hohe Auslastung, Wasser für 72 h.",
    languages: ["DE"],
    accessible: false,
  },
  {
    id: "lh-s4",
    name: "Mehrzweckanlage Pankstraße (U8)",
    type: "shelter",
    pos: [52.5522, 13.3812],
    status: "ok",
    services: ["heat", "water", "info", "medical"],
    occupancy: 340,
    capacity: 3339,
    note: "ZB-Mehrzweckanlage im U-Bahnhof Pankstraße — 3.339 Schutzplätze, Notstrom + Brunnen.",
    languages: ["DE", "EN", "TR", "AR"],
    accessible: true,
  },
  {
    id: "lh-s5",
    name: "Hochbunker Pallasstraße",
    type: "shelter",
    pos: [52.4937, 13.3577],
    status: "ok",
    services: ["heat", "info"],
    occupancy: 45,
    capacity: 280,
    note: "Hochbunker Pallasstraße (Schöneberg), massiver WK-II-Bau, winterfest.",
    languages: ["DE", "EN"],
    accessible: false,
  },
  {
    id: "lh-s6",
    name: "Bunkeranlage Humboldthain",
    type: "shelter",
    pos: [52.5457, 13.3853],
    status: "warn",
    services: ["heat"],
    occupancy: 88,
    capacity: 150,
    note: "Flakturm-Restanlage Humboldthain — nur unterer Bereich nutzbar.",
    languages: ["DE"],
    accessible: false,
  },
  {
    id: "lh-s7",
    name: "Bunker Reinhardtstraße (Mitte)",
    type: "shelter",
    pos: [52.5233, 13.3829],
    status: "ok",
    services: ["heat", "info"],
    occupancy: 30,
    capacity: 120,
    note: "Hochbunker Reinhardtstraße — Erdgeschossbereiche als Wärmestube aktiviert.",
    languages: ["DE", "EN"],
    accessible: true,
  },
];

// Real Berlin critical infrastructure — own map layer (default off);
// the AI references these contextually (empty tank -> nearest fuel,
// medical surge -> nearest hospital).
export const BERLIN_KRITIS: KritisSite[] = [
  { id: "kr-h1", name: "Charité Campus Mitte", pos: [52.5236, 13.3782], kind: "hospital" },
  { id: "kr-h2", name: "Vivantes Klinikum im Friedrichshain", pos: [52.5266, 13.4394], kind: "hospital" },
  { id: "kr-h3", name: "Vivantes Klinikum Am Urban", pos: [52.4897, 13.4053], kind: "hospital" },
  { id: "kr-h4", name: "St. Hedwig-Krankenhaus", pos: [52.524, 13.4055], kind: "hospital" },
  { id: "kr-w1", name: "Wasserwerk Tegel", pos: [52.576, 13.262], kind: "water" },
  { id: "kr-w2", name: "Wasserwerk Friedrichshagen", pos: [52.448, 13.621], kind: "water" },
  { id: "kr-f1", name: "Tankstelle Holzmarktstraße", pos: [52.5118, 13.43], kind: "fuel" },
  { id: "kr-f2", name: "Tankstelle Chausseestraße", pos: [52.531, 13.383], kind: "fuel" },
  { id: "kr-f3", name: "Tankstelle Mehringdamm", pos: [52.493, 13.388], kind: "fuel" },
];

// Real large Berlin halls NOT yet activated as lighthouses — the AI
// proposes them as alternative activations when new blackout zones appear.
export const BERLIN_RESERVE_SITES: { name: string; pos: [number, number] }[] = [
  { name: "Max-Schmeling-Halle", pos: [52.5435, 13.4058] },
  { name: "Velodrom Berlin", pos: [52.5108, 13.4453] },
  { name: "Erika-Heß-Eisstadion", pos: [52.5417, 13.3702] },
  { name: "Horst-Korber-Sportzentrum", pos: [52.5115, 13.2437] },
  { name: "Sporthalle Schöneberg", pos: [52.4823, 13.3579] },
];

// Conterbase container modules (C2 Smart / C8 Max) at major
// squares and transport hubs across the city.
export const seedContainers: ContainerUnit[] = [
  {
    id: "cu-1",
    name: "C8-Hauptbahnhof",
    model: "C8 Max",
    pos: [52.5258, 13.3688],
    status: "ok",
    chargingLockers: { total: 120, inUse: 74 },
    satcom: true,
    signage: true,
    powerOutputKw: 20,
    batteryKwh: 15,
    services: ["charging", "power", "info", "light", "weather"],
  },
  {
    id: "cu-2",
    name: "C2-Alexanderplatz",
    model: "C2 Smart",
    pos: [52.5216, 13.4132],
    status: "ok",
    chargingLockers: { total: 40, inUse: 31 },
    satcom: true,
    signage: true,
    powerOutputKw: 3,
    batteryKwh: 5,
    services: ["charging", "info", "light"],
  },
  {
    id: "cu-3",
    name: "C8-Hermannplatz",
    model: "C8 Max",
    pos: [52.4868, 13.4247],
    status: "warn",
    chargingLockers: { total: 120, inUse: 112 },
    satcom: true,
    signage: true,
    powerOutputKw: 20,
    batteryKwh: 15,
    services: ["charging", "power", "info", "light", "weather"],
  },
  {
    id: "cu-4",
    name: "C2-Breitscheidplatz",
    model: "C2 Smart",
    pos: [52.5046, 13.335],
    status: "ok",
    chargingLockers: { total: 40, inUse: 12 },
    satcom: true,
    signage: false,
    powerOutputKw: 3,
    batteryKwh: 5,
    services: ["charging", "info", "light"],
  },
];

export const seedBuses: Bus[] = [
  {
    id: "bus-1",
    callsign: "Bus 100",
    pos: [52.5188, 13.4079], // at Rotes Rathaus
    status: "deployed",
    capacity: 55,
    occupancy: 47,
    fuelPct: 62,
    cabinTempC: 22,
    heating: true,
    chargingPorts: { total: 24, inUse: 21 },
    connectivity: { starlink: true, wifiClients: 38, meshLinked: true },
    loadout: [
      { category: "water", label: "Drinking water", quantity: 235, unit: "L" },
      { category: "warmth", label: "Thermal blankets", quantity: 58, unit: "pcs" },
      { category: "food", label: "Ready meals", quantity: 115, unit: "pcs" },
      { category: "power", label: "Power banks", quantity: 42, unit: "pcs" },
      { category: "light", label: "LED lanterns", quantity: 18, unit: "pcs" },
    ],
    assignedZone: "Mitte",
    assignedLighthouseId: "lh-mitte-1",
    heading: 90,
  },
  {
    id: "bus-2",
    callsign: "Bus 200",
    pos: [52.5268, 13.4385], // at Sporthalle Friedrichshain
    status: "deployed",
    capacity: 55,
    occupancy: 31,
    fuelPct: 45,
    cabinTempC: 21,
    heating: true,
    chargingPorts: { total: 24, inUse: 12 },
    connectivity: { starlink: true, wifiClients: 22, meshLinked: true },
    loadout: [
      { category: "water", label: "Drinking water", quantity: 155, unit: "L" },
      { category: "medical", label: "First-aid kits", quantity: 7, unit: "kits" },
      { category: "warmth", label: "Thermal blankets", quantity: 34, unit: "pcs" },
      { category: "food", label: "Ready meals", quantity: 65, unit: "pcs" },
    ],
    assignedZone: "Friedrichshain",
    assignedLighthouseId: "lh-fk-2",
    heading: 200,
  },
  {
    id: "bus-3",
    callsign: "Bus M41",
    pos: [52.532, 13.41], // supply shuttle through the city centre
    status: "enroute",
    capacity: 45,
    occupancy: 0,
    fuelPct: 88,
    cabinTempC: 19,
    heating: true,
    chargingPorts: { total: 20, inUse: 0 },
    connectivity: { starlink: true, wifiClients: 0, meshLinked: false },
    loadout: [
      { category: "food", label: "Ready meals", quantity: 200, unit: "pcs" },
      { category: "water", label: "Drinking water", quantity: 300, unit: "L" },
      { category: "light", label: "LED lanterns", quantity: 30, unit: "pcs" },
    ],
    assignedZone: "Versorgungsroute Nord–Süd",
    assignedLighthouseId: "lh-fk-1",
    heading: 135,
    patrol: ["lh-fk-1", "lh-pankow-2"], // Rathaus Kreuzberg <-> Grundschule Prenzlauer Berg
  },
  {
    id: "bus-4",
    callsign: "Bus M29",
    pos: [52.4812, 13.4342], // at Rathaus Neukölln
    status: "resupply",
    capacity: 55,
    occupancy: 52,
    fuelPct: 18,
    cabinTempC: 20,
    heating: true,
    chargingPorts: { total: 24, inUse: 24 },
    connectivity: { starlink: true, wifiClients: 44, meshLinked: true },
    loadout: [
      { category: "water", label: "Drinking water", quantity: 15, unit: "L" },
      { category: "warmth", label: "Thermal blankets", quantity: 3, unit: "pcs" },
    ],
    assignedZone: "Neukölln",
    assignedLighthouseId: "lh-nk-1",
    heading: 300,
  },
  {
    id: "bus-5",
    callsign: "Bus 142",
    pos: [52.53, 13.38], // patrol loop between the three shelters
    status: "enroute",
    capacity: 45,
    occupancy: 0,
    fuelPct: 96,
    cabinTempC: 16,
    heating: false,
    chargingPorts: { total: 20, inUse: 0 },
    connectivity: { starlink: true, wifiClients: 0, meshLinked: false },
    loadout: [
      { category: "water", label: "Drinking water", quantity: 285, unit: "L" },
      { category: "food", label: "Ready meals", quantity: 205, unit: "pcs" },
      { category: "warmth", label: "Thermal blankets", quantity: 72, unit: "pcs" },
      { category: "power", label: "Power banks", quantity: 54, unit: "pcs" },
    ],
    assignedZone: "Patrouille Schutzräume",
    assignedLighthouseId: "lh-s1",
    heading: 45,
    patrol: ["lh-s1", "lh-s2", "lh-s3"], // Hauptbahnhof -> Gesundbrunnen -> Kreuzberg
  },
  {
    id: "bus-6",
    callsign: "Bus 245",
    pos: [52.503, 13.423], // at the citizen safe space in Neukölln
    status: "deployed",
    capacity: 55,
    occupancy: 24,
    fuelPct: 71,
    cabinTempC: 23,
    heating: true,
    chargingPorts: { total: 24, inUse: 9 },
    connectivity: { starlink: true, wifiClients: 15, meshLinked: true },
    loadout: [
      { category: "water", label: "Drinking water", quantity: 190, unit: "L" },
      { category: "medical", label: "First-aid kits", quantity: 5, unit: "kits" },
      { category: "food", label: "Ready meals", quantity: 82, unit: "pcs" },
      { category: "light", label: "LED lanterns", quantity: 21, unit: "pcs" },
    ],
    assignedZone: "Neukölln",
    assignedLighthouseId: "lh-c1",
    heading: 20,
  },
];

// ---- registered households -------------------------------------
// A handful of named demo profiles plus procedurally generated
// registrations clustered inside the affected districts, so the
// counts look like a real registration system in hour 6 of a
// blackout (not "three people in Mitte"). Deterministic PRNG so
// every reload shows the same picture.
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function genHouseholds(): Citizen[] {
  const rnd = mulberry32(20260710);
  const clusters: { tag: string; center: [number, number]; n: number; assigned: string | null }[] = [
    { tag: "PB", center: [52.53, 13.395], n: 14, assigned: "lh-pankow-2" }, // Prenzlauer Berg (blackout)
    { tag: "KB", center: [52.506, 13.398], n: 12, assigned: "lh-fk-1" }, // Kreuzberg (blackout)
    { tag: "FH", center: [52.513, 13.422], n: 8, assigned: "lh-fk-2" }, // Friedrichshain (unstable)
    { tag: "MI", center: [52.521, 13.405], n: 8, assigned: "lh-mitte-1" }, // Mitte
  ];
  const out: Citizen[] = [];
  for (const c of clusters) {
    for (let i = 0; i < c.n; i++) {
      const size = 1 + Math.floor(rnd() * 5); // 1..5 people
      const vulnerable = rnd() < 0.22;
      const safe = Math.round(rnd() * 60) / 10; // 0..6 days
      out.push(
        normalizeCitizenProfile({
          id: `hh-${c.tag}-${i + 1}`,
          name: `Haushalt ${c.tag}-${String(i + 1).padStart(2, "0")}`,
          pos: [
            c.center[0] + (rnd() - 0.5) * 0.016,
            c.center[1] + (rnd() - 0.5) * 0.026,
          ],
          household: householdFromSize(size, vulnerable),
          householdSize: size,
          contactPhone: "",
          disabilities: {
            enabled: rnd() < 0.08,
            mobility: rnd() < 0.05,
            sensory: rnd() < 0.03,
            cognitive: rnd() < 0.02,
            notes: "",
          },
          vulnerable,
          inventory: [],
          safeDays: safe,
          assignedLighthouseId: rnd() < 0.7 ? c.assigned : null,
          checkedIn: rnd() < 0.6,
        }),
      );
    }
  }
  return out;
}

export const seedCitizens: Citizen[] = [
  normalizeCitizenProfile({
    id: "cit-1",
    name: "Anna K.",
    pos: [52.5242, 13.402],
    household: { adults: 2, children: 1, elderly: 0, pets: 1 },
    householdSize: 3,
    contactPhone: "+49 170 1112233",
    disabilities: { enabled: false, mobility: false, sensory: false, cognitive: false, notes: "" },
    vulnerable: false,
    inventory: [
      { category: "water", label: "Bottled water", quantity: 12, unit: "L", daysCoverage: 1.3 },
      { category: "food", label: "Canned food", quantity: 8, unit: "cans", daysCoverage: 2 },
      { category: "power", label: "Power bank", quantity: 1, unit: "pcs" },
    ],
    safeDays: 1.5,
    assignedLighthouseId: "lh-mitte-1",
    checkedIn: true,
  }),
  normalizeCitizenProfile({
    id: "cit-2",
    name: "Mehmet Y.",
    pos: [52.5158, 13.4155],
    household: { adults: 2, children: 2, elderly: 0, pets: 0 },
    householdSize: 4,
    contactPhone: "+49 171 4455667",
    disabilities: { enabled: true, mobility: false, sensory: false, cognitive: false, notes: "Insulin-dependent child" },
    vulnerable: true,
    inventory: [
      { category: "water", label: "Bottled water", quantity: 6, unit: "L", daysCoverage: 0.5 },
      { category: "medical", label: "Insulin", quantity: 2, unit: "pens", daysCoverage: 3 },
    ],
    safeDays: 0.5,
    assignedLighthouseId: "lh-fk-2",
    checkedIn: true,
  }),
  normalizeCitizenProfile({
    id: "cit-3",
    name: "Familie R.",
    pos: [52.5031, 13.4228],
    household: { adults: 2, children: 2, elderly: 1, pets: 2 },
    householdSize: 5,
    contactPhone: "+49 30 9876543",
    disabilities: { enabled: false, mobility: false, sensory: false, cognitive: false, notes: "" },
    vulnerable: false,
    inventory: [
      { category: "warmth", label: "Blankets", quantity: 8, unit: "pcs", daysCoverage: 10 },
      { category: "food", label: "Dry goods", quantity: 20, unit: "kg", daysCoverage: 6 },
      { category: "water", label: "Canisters", quantity: 40, unit: "L", daysCoverage: 4 },
    ],
    safeDays: 4,
    assignedLighthouseId: "lh-c1",
    checkedIn: true,
  }),
  normalizeCitizenProfile({
    id: "cit-4",
    name: "Sofia L.",
    pos: [52.5292, 13.3925],
    household: { adults: 0, children: 0, elderly: 1, pets: 0 },
    householdSize: 1,
    contactPhone: "+49 172 9988776",
    disabilities: { enabled: true, mobility: true, sensory: false, cognitive: false, notes: "Walker, limited stairs" },
    vulnerable: true,
    inventory: [],
    safeDays: 0,
    assignedLighthouseId: null,
    checkedIn: false,
  }),
  normalizeCitizenProfile({
    id: "cit-5",
    name: "Jonas B.",
    pos: [52.5088, 13.399],
    household: { adults: 2, children: 0, elderly: 0, pets: 0 },
    householdSize: 2,
    contactPhone: "+49 160 5544332",
    disabilities: { enabled: false, mobility: false, sensory: false, cognitive: false, notes: "" },
    vulnerable: false,
    inventory: [
      { category: "water", label: "Bottled water", quantity: 10, unit: "L", daysCoverage: 2.5 },
    ],
    safeDays: 1,
    assignedLighthouseId: "lh-fk-1",
    checkedIn: true,
  }),
  normalizeCitizenProfile({
    id: "cit-6",
    name: "Greta H.",
    pos: [52.5335, 13.3905],
    household: { adults: 0, children: 0, elderly: 1, pets: 1 },
    householdSize: 1,
    contactPhone: "+49 163 2211445",
    disabilities: { enabled: false, mobility: false, sensory: false, cognitive: false, notes: "" },
    vulnerable: true,
    inventory: [
      { category: "food", label: "Ready meals", quantity: 4, unit: "pcs", daysCoverage: 2 },
      { category: "light", label: "Candles", quantity: 10, unit: "pcs" },
    ],
    safeDays: 2,
    assignedLighthouseId: "lh-pankow-2",
    checkedIn: true,
  }),
  normalizeCitizenProfile({
    id: "cit-7",
    name: "Café Morgenrot",
    pos: [52.5185, 13.3925],
    household: { adults: 2, children: 0, elderly: 0, pets: 0 },
    householdSize: 2,
    contactPhone: "+49 30 44556677",
    disabilities: { enabled: false, mobility: false, sensory: false, cognitive: false, notes: "" },
    vulnerable: false,
    inventory: [
      { category: "water", label: "Canisters", quantity: 60, unit: "L", daysCoverage: 8 },
    ],
    safeDays: 5,
    assignedLighthouseId: "lh-c2",
    checkedIn: true,
  }),
  ...genHouseholds(),
];

export const seedDemand: DemandRequest[] = [
  { id: "dr-1", pos: [52.5068, 13.3948], category: "power", label: "Phone charging", urgency: "high", citizenId: "cit-5", createdAt: Date.now() - 1000 * 60 * 8, resolved: false },
  { id: "dr-2", pos: [52.516, 13.4152], category: "medical", label: "Insulin cooling", urgency: "high", citizenId: "cit-2", createdAt: Date.now() - 1000 * 60 * 22, resolved: false },
  { id: "dr-3", pos: [52.529, 13.393], category: "warmth", label: "Blankets", urgency: "medium", citizenId: "cit-4", createdAt: Date.now() - 1000 * 60 * 41, resolved: false },
  { id: "dr-4", pos: [52.5245, 13.4018], category: "water", label: "Drinking water", urgency: "medium", citizenId: "cit-1", createdAt: Date.now() - 1000 * 60 * 55, resolved: false },
  { id: "dr-5", pos: [52.5335, 13.3908], category: "food", label: "Hot meal", urgency: "low", citizenId: "cit-6", createdAt: Date.now() - 1000 * 60 * 63, resolved: false },
  { id: "dr-6", pos: [52.5052, 13.4275], category: "power", label: "Phone charging", urgency: "medium", citizenId: "cit-3", createdAt: Date.now() - 1000 * 60 * 12, resolved: false },
];

// ---- care points: demand-based service stops inside the ----
// ---- affected districts (dispatcher targets) ---------------
function cp(
  id: string,
  name: string,
  pos: [number, number],
  needScore: number,
  opts: Partial<CarePoint> = {},
): CarePoint {
  return {
    id,
    name,
    pos,
    status: "open",
    needScore,
    needTotal: needScore,
    createdBy: "command",
    servedBy: [],
    createdAt: Date.now() - 1000 * 60 * 25,
    ...opts,
  };
}

export const seedCarePoints: CarePoint[] = [
  // inside bz-1 (Prenzlauer Berg, crit)
  cp("cp-1", "Care Point Zionskirchplatz", [52.5334, 13.4026], 340),
  cp("cp-2", "Care Point Teutoburger Platz", [52.5316, 13.4088], 180),
  // inside bz-2 (Kreuzberg, crit)
  cp("cp-3", "Care Point Mehringdamm", [52.5022, 13.3905], 220),
  // inside bz-3 (Friedrichshain, warn) — the networked hub scenario
  cp("cp-4", "Central Care Hub Friedrichshain", [52.5128, 13.4218], 620, { isHub: true }),
];

// ---- grid substations (Umspannwerke) for the failure sim ----
// Approximate real Berlin substation locations, neutral markers.
export const seedSubstations: Substation[] = [
  { id: "uw-mitte", name: "Umspannwerk Mitte", pos: [52.5147, 13.4152] },
  { id: "uw-charlottenburg", name: "Umspannwerk Charlottenburg", pos: [52.5265, 13.3035] },
  { id: "uw-friedrichshain", name: "Umspannwerk Friedrichshain", pos: [52.5122, 13.4513] },
  { id: "uw-marzahn", name: "Umspannwerk Marzahn", pos: [52.5447, 13.5612] },
  { id: "uw-steglitz", name: "Umspannwerk Steglitz", pos: [52.4564, 13.3315] },
  { id: "uw-reinickendorf", name: "Umspannwerk Reinickendorf", pos: [52.5903, 13.3587] },
];

export const seedBlackoutZones: BlackoutZone[] = [
  {
    id: "bz-1",
    name: "Prenzlauer Berg — Netzausfall",
    severity: "crit",
    populationEst: 41800,
    since: Date.now() - 1000 * 60 * 60 * 6,
    polygon: [
      [52.537, 13.378],
      [52.537, 13.41],
      [52.524, 13.412],
      [52.523, 13.38],
    ],
  },
  {
    id: "bz-2",
    name: "Kreuzberg — Netzausfall",
    severity: "crit",
    populationEst: 29400,
    since: Date.now() - 1000 * 60 * 60 * 5,
    polygon: [
      [52.512, 13.388],
      [52.512, 13.408],
      [52.5, 13.412],
      [52.499, 13.386],
    ],
  },
  {
    id: "bz-3",
    name: "Friedrichshain — instabil",
    severity: "warn",
    populationEst: 26100,
    since: Date.now() - 1000 * 60 * 60 * 3,
    polygon: [
      [52.519, 13.412],
      [52.52, 13.432],
      [52.507, 13.433],
      [52.506, 13.414],
    ],
  },
];

export const seedAlerts: Alert[] = [
  {
    id: "al-1",
    severity: "crit",
    title: "Stromausfall Prenzlauer Berg & Kreuzberg",
    message:
      "Großflächiger Netzausfall seit 06:00. Heizung und Strom betroffen. Bitte nächstgelegenen Leuchtturm oder Care-Bus aufsuchen.",
    zone: "Prenzlauer Berg, Kreuzberg",
    createdAt: Date.now() - 1000 * 60 * 60 * 6,
    audience: "all",
  },
  {
    id: "al-2",
    severity: "warn",
    title: "Temperatursturz erwartet",
    message:
      "Nachttemperaturen bis −11 °C prognostiziert. Vulnerable Haushalte werden priorisiert evakuiert.",
    zone: "Stadtweit",
    createdAt: Date.now() - 1000 * 60 * 90,
    audience: "all",
  },
  {
    id: "al-3",
    severity: "info",
    title: "Bus 142 auf Schutzraum-Patrouille",
    message: "Bus 142 pendelt zwischen Hauptbahnhof, Gesundbrunnen und Fichtebunker Kreuzberg.",
    zone: "Stadtweit",
    createdAt: Date.now() - 1000 * 60 * 20,
    audience: ["government"],
  },
];
