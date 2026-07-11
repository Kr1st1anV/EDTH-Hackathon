// ============================================================
// BEACON domain model
// ============================================================

export type Role = "government" | "citizen";

/** Commander orders buses from the public operator (BVG/VBB) — no driver app role. */
export type BusCompanyOrder = "rescue" | "supplies";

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
  /** stationed crew: the hub this bus belongs to — after a depot run it
      returns HERE instead of being re-dispatched across the city */
  homeCarePointId?: string | null;
  /** roaming patrol: zone this bus sweeps, driving from one open request
      to the next (supply rounds between the hubs) */
  roamZoneId?: string | null;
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

// ---- Critical infrastructure (map layer, AI context hints) ---
export type KritisKind = "hospital" | "water" | "fuel";

export interface KritisSite {
  id: string;
  name: string;
  pos: LatLng;
  kind: KritisKind;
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

// ---- Citizen household profile -----------------------------
export interface HouseholdComposition {
  adults: number;
  children: number;
  elderly: number;
  pets: number;
}

export interface DisabilityProfile {
  enabled: boolean;
  mobility: boolean;
  sensory: boolean;
  cognitive: boolean;
  notes?: string;
}

/** Verified EU European Disability Card — entitlements come from the pass, not self-reported. */
export interface DisabilityVerification {
  verified: boolean;
  passId?: string;
  country?: string;
  issuer?: string;
  verifiedAt?: number;
}

// ---- Citizen -----------------------------------------------
export interface Citizen {
  id: string;
  name: string;
  pos: LatLng;
  /** adults + children + elderly (pets excluded) */
  householdSize: number;
  /** detailed household — drives vulnerability scoring */
  household: HouseholdComposition;
  contactPhone: string;
  disabilities: DisabilityProfile;
  /** set only after scanning a valid EU disability card */
  disabilityVerification: DisabilityVerification;
  vulnerable: boolean; // derived: elderly / children / verified disability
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
  /** warning channels the broadcast went out on (Cell Broadcast, app, sirens) */
  channels?: string[];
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

// ---- Black spot: immobile people who can't reach a hub -------
export type BlackSpotKind = "care-home" | "hospital" | "dialysis" | "station" | "other";

/** A location whose people CANNOT walk to a care hub (care home,
    hospital, dialysis practice) — patrol buses must come to THEM. */
export interface BlackSpot {
  id: string;
  name: string;
  kind: BlackSpotKind;
  pos: LatLng;
  /** last time a patrol bus checked in here */
  lastVisit?: number;
}

// ---- Incident case (human-in-the-loop command workflow) ------
/** An incoming report lands in the command inbox — a HUMAN turns it
    into a case and works the checklist; nothing dispatches itself. */
export interface IncomingReport {
  id: string;
  title: string;
  message: string;
  severity: Status;
  pos?: LatLng;
  scenarioId?: string;
  zoneId?: string;
  createdAt: number;
  caseId?: string; // set once a case was created from it
}

export interface CaseStep {
  key: string; // checklist key, see CASE_CHECKLIST
  done: boolean;
  doneAt?: number;
}

export interface IncidentCase {
  id: string;
  title: string;
  status: "open" | "closed";
  createdAt: number;
  reportId: string;
  scenarioId?: string;
  zoneId?: string;
  steps: CaseStep[];
}

// ---- Simulation scenario ------------------------------------
export type ScenarioKind =
  | "blackout"
  | "earthquake"
  | "flood"
  | "attack-grid"
  | "attack-drone";

/** A running (or paused) crisis simulation. Every asset it spawned is
    tracked by id so the scenario can be switched off — and back on —
    without leaving zones or care points behind. */
export interface Scenario {
  id: string;
  kind: ScenarioKind;
  name: string;
  active: boolean;
  pos: LatLng; // epicentre / origin
  startedAt: number;
  zoneIds: string[];
  carePointIds: string[];
  substationIds: string[]; // failed by this scenario -> restored on toggle-off
  lighthouseIds: string[]; // volunteer citizen spaces the sim spawned
  /** assets parked while the scenario is switched off */
  frozen?: {
    zones: BlackoutZone[];
    carePoints: CarePoint[];
    lighthouses: Lighthouse[];
    /** synthetic neighbourhood households spawned by the scenario */
    citizens?: Citizen[];
  } | null;
}
