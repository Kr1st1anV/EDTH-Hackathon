// ============================================================
// BEACON domain model
// ============================================================

export type Role = "government" | "citizen" | "driver";

export type Status = "ok" | "warn" | "crit" | "info";

export type LatLng = [number, number];

// ---- Supplies / inventory ----------------------------------
export type SupplyCategory =
  | "water"
  | "food"
  | "medical"
  | "power"
  | "warmth"
  | "light"
  | "hygiene"
  | "comms"
  | "other";

export interface SupplyItem {
  category: SupplyCategory;
  label: string;
  quantity: number;
  unit: string;
  /** estimated days of coverage this item provides for the household */
  daysCoverage?: number;
}

// ---- Bus ---------------------------------------------------
export type BusStatus =
  | "deployed" // active care hub, serving citizens
  | "enroute" // moving to assignment
  | "standby" // available, not yet tasked
  | "resupply" // needs restock
  | "refilling" // at the HQ depot, taking on supplies
  | "offline";

export interface Bus {
  id: string;
  callsign: string; // e.g. "BUS-04"
  pos: LatLng;
  status: BusStatus;
  capacity: number;
  occupancy: number;
  fuelPct: number; // generator fuel
  cabinTempC: number;
  heating: boolean;
  chargingPorts: { total: number; inUse: number };
  connectivity: {
    starlink: boolean;
    wifiClients: number;
    meshLinked: boolean;
  };
  loadout: SupplyItem[];
  assignedZone: string | null;
  assignedLighthouseId: string | null;
  heading: number; // degrees, for movement sim
  /** lighthouse ids the bus cycles between; on arrival it heads for the next one */
  patrol?: string[];
  /** dispatcher mission: care point this bus is assigned to */
  assignedCarePointId?: string | null;
  /** dispatcher: bus is on a resupply run to the HQ depot */
  headingToDepot?: boolean;
  /** while status "refilling": timestamp when the refill completes */
  refillUntil?: number;
  /** VBB tripId this unit was requisitioned from (BUS-07+) */
  sourceTripId?: string;
}

// ---- Care point (demand-based service stop) -----------------
export type CarePointStatus = "open" | "being-served" | "served";

export interface CarePoint {
  id: string;
  name: string;
  pos: LatLng;
  status: CarePointStatus;
  /** people expected (population density + open requests + blackout severity) */
  needScore: number;
  /** initial need, for progress display */
  needTotal: number;
  createdBy: "command" | "ai";
  /** bus ids currently assigned by the dispatcher (hubs take up to 3) */
  servedBy: string[];
  /** central heated care hub: networked cluster of 2-3 buses */
  isHub?: boolean;
  createdAt: number;
}

// ---- Grid substation (infrastructure failure sim) -----------
export interface Substation {
  id: string;
  name: string;
  pos: LatLng;
  failed?: boolean;
}

// ---- Conterbase container module ---------------------------
export type ContainerModel = "C2 Smart" | "C8 Max";

export interface ContainerUnit {
  id: string;
  name: string; // e.g. "C8-Nord"
  model: ContainerModel;
  pos: LatLng;
  status: Status;
  chargingLockers: { total: number; inUse: number };
  satcom: boolean; // satellite communication uplink
  signage: boolean; // digital information signage
  powerOutputKw: number; // generator / grid feed
  batteryKwh: number;
  services: string[]; // "charging","info","light","weather","power"
}

// ---- Lighthouse (safe space / care point / shelter) --------
export type LighthouseType = "official" | "citizen" | "shelter";

export interface Lighthouse {
  id: string;
  name: string;
  type: LighthouseType;
  pos: LatLng;
  status: Status;
  services: string[]; // "heat","charging","water","medical","info","food"
  occupancy: number;
  capacity: number;
  createdBy?: string; // citizen id if citizen-created
  languages?: string[];
  accessible?: boolean;
  note?: string;
  /** BBK planning: residents in the walking catchment (~5000-8000 per site) */
  catchmentResidents?: number;
}

// ---- Citizen -----------------------------------------------
export interface Citizen {
  id: string;
  name: string;
  pos: LatLng;
  householdSize: number;
  vulnerable: boolean; // elderly / medical / infant
  inventory: SupplyItem[];
  safeDays: number | null; // computed autonomy in days
  assignedLighthouseId: string | null;
  checkedIn: boolean;
}

// ---- Demand request (Help Ask) -----------------------------
export type Urgency = "low" | "medium" | "high";

export interface DemandRequest {
  id: string;
  pos: LatLng;
  category: SupplyCategory;
  label: string;
  urgency: Urgency;
  citizenId: string;
  createdAt: number;
  resolved: boolean;
  /** repeated requests from the same citizen+category aggregate here (default 1) */
  count?: number;
}

// ---- i18n ---------------------------------------------------
export type Lang = "de" | "en" | "es" | "uk" | "fr";

// ---- Alerts / warnings -------------------------------------
export interface Alert {
  id: string;
  severity: Status;
  title: string;
  message: string;
  zone: string;
  createdAt: number;
  audience: Role[] | "all";
  /** optional attached area (blackout zone or drawn polygon) */
  area?: { name: string; polygon: LatLng[] };
}

// ---- Blackout zone -----------------------------------------
export interface BlackoutZone {
  id: string;
  name: string;
  severity: Status; // crit = no power, warn = unstable
  polygon: LatLng[];
  populationEst: number;
  since: number;
}
