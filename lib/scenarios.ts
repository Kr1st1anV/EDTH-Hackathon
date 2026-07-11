import type { ScenarioKind, SupplyCategory } from "./types";

// ============================================================
// Scenario catalog: everything kind-specific the simulation
// engine needs — footprint shape, alert wording, the demand mix
// citizens generate and how the neighbourhood responds.
// Alert/journal copy is German like the rest of the ops texts.
// ============================================================

export interface ScenarioSpec {
  /** German label, also used as the zone-name suffix */
  labelDe: string;
  radiusKm: number;
  /** >1 stretches the footprint east-west (floods follow valleys) */
  stretchLng: number;
  severity: "warn" | "crit";
  carePointCount: number;
  /** what people ask for in this crisis (weighted by repetition) */
  demandMix: SupplyCategory[];
  /** probability a spawned request is urgency "high" */
  highUrgency: number;
  alertTitle: string;
  alertMessage: (pop: string) => string;
}

export const SCENARIO_SPECS: Record<ScenarioKind, ScenarioSpec> = {
  blackout: {
    labelDe: "Netzausfall",
    radiusKm: 1.4,
    stretchLng: 1,
    severity: "crit",
    carePointCount: 2,
    demandMix: ["power", "warmth", "light", "power", "comms", "food"],
    highUrgency: 0.25,
    alertTitle: "Großflächiger Stromausfall",
    alertMessage: (pop) =>
      `Netzausfall im Gebiet, ~${pop} Personen betroffen. Heizung und Strom fallen aus. Care-Busse werden disponiert.`,
  },
  earthquake: {
    labelDe: "Erdbeben",
    radiusKm: 1.9,
    stretchLng: 1,
    severity: "crit",
    carePointCount: 3,
    demandMix: ["medical", "medical", "water", "food", "warmth", "other"],
    highUrgency: 0.5,
    alertTitle: "Erdbeben — Gebäudeschäden",
    alertMessage: (pop) =>
      `Erdbeben mit Gebäudeschäden, ~${pop} Personen im Schadensgebiet. Gebäude meiden, Sammelpunkte aufsuchen. Rettungskräfte sind unterwegs.`,
  },
  flood: {
    labelDe: "Hochwasser",
    radiusKm: 1.1,
    stretchLng: 2.6,
    severity: "crit",
    carePointCount: 2,
    demandMix: ["water", "hygiene", "warmth", "food", "medical", "other"],
    highUrgency: 0.35,
    alertTitle: "Hochwasser — Evakuierung",
    alertMessage: (pop) =>
      `Überflutung entlang des Gebiets, ~${pop} Personen betroffen. Keller und Uferbereiche sofort verlassen, höher gelegene Leuchttürme aufsuchen.`,
  },
  "attack-grid": {
    labelDe: "Angriff Stromnetz",
    radiusKm: 1.6,
    stretchLng: 1,
    severity: "crit",
    carePointCount: 2,
    demandMix: ["power", "comms", "warmth", "light", "power", "food"],
    highUrgency: 0.3,
    alertTitle: "Cyberangriff auf das Stromnetz",
    alertMessage: (pop) =>
      `Gezielter Angriff auf die Netzinfrastruktur, ~${pop} Personen ohne Strom. Wiederherstellung ungewiss — Notversorgung läuft an.`,
  },
  "attack-drone": {
    labelDe: "Drohnenangriff",
    radiusKm: 0.9,
    stretchLng: 1,
    severity: "crit",
    carePointCount: 2,
    demandMix: ["medical", "medical", "comms", "water", "other", "warmth"],
    highUrgency: 0.55,
    alertTitle: "Drohnenangriff auf Infrastruktur",
    alertMessage: (pop) =>
      `Drohnenangriff gemeldet, ~${pop} Personen im betroffenen Gebiet. Gebiet meiden, Anweisungen der Einsatzkräfte folgen.`,
  },
};

// ---- Command case checklist (human-in-the-loop) ---------------
// The Leitstelle works every incident through this list, top to bottom.
// `ai` marks steps where an optional "let AI draft it" button makes sense —
// the human always reviews and confirms; nothing executes on its own.
export const CASE_CHECKLIST: { key: string; ai?: "hubs" | "blackspots" }[] = [
  { key: "verify" }, // Meldung prüfen & Gebiet bestätigen
  { key: "blackspots", ai: "blackspots" }, // Altersheime/Kliniken markieren
  { key: "hubs", ai: "hubs" }, // Care Hubs platzieren
  { key: "dispatch" }, // Busse entsenden
  { key: "patrol" }, // Patrouillen einrichten
  { key: "broadcast" }, // Bevölkerung warnen
  { key: "monitor" }, // Lage & Nachschub überwachen
  { key: "close" }, // Entwarnung & Fall schließen
];

/** what a sim-generated help request is called on the map */
export const SIM_DEMAND_LABEL: Record<SupplyCategory, string> = {
  water: "Trinkwasser",
  food: "Lebensmittel",
  medical: "Medizinische Hilfe",
  power: "Strom / Laden",
  warmth: "Wärme",
  light: "Licht",
  hygiene: "Hygieneartikel",
  comms: "Kommunikation",
  other: "Unterstützung",
};

/** volunteer citizen care spaces the simulation opens over time */
export const VOLUNTEER_SPACES: { name: string; note: string; services: string[] }[] = [
  {
    name: "Wohnzimmer Familie Krüger",
    note: "Privates Wohnzimmer mit Kaminofen, Tee und Steckdosenleiste. Klingeln.",
    services: ["heat", "charging"],
  },
  {
    name: "Kiez-Café Lichtblick",
    note: "Gasheizung, warme Getränke, Wasserkanister — Betreiber verteilt eigene Vorräte.",
    services: ["heat", "water", "food"],
  },
  {
    name: "Vereinsheim SV Nord",
    note: "Großer Gemeinschaftsraum, Notstromaggregat des Vereins, Feldbetten.",
    services: ["heat", "charging", "info"],
  },
  {
    name: "Nachbarschaftstreff Ankerplatz",
    note: "Nachbarn teilen Vorräte und Powerbanks, Kinderbetreuung möglich.",
    services: ["heat", "food", "charging"],
  },
];
