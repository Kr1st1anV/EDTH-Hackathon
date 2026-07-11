import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  Role,
  Bus,
  Lighthouse,
  Citizen,
  Alert,
  DemandRequest,
  BlackoutZone,
  ContainerUnit,
  SupplyItem,
  Urgency,
  SupplyCategory,
  LatLng,
  Lang,
  CarePoint,
  Substation,
  KritisSite,
  Scenario,
  ScenarioKind,
  BlackSpot,
  BlackSpotKind,
  IncomingReport,
  IncidentCase,
  BusCompanyOrder,
} from "@/lib/types";
import {
  SCENARIO_SPECS,
  SIM_DEMAND_LABEL,
  VOLUNTEER_SPACES,
  CASE_CHECKLIST,
} from "@/lib/scenarios";
import {
  seedBuses,
  seedLighthouses,
  seedCitizens,
  seedBlackoutZones,
  seedContainers,
  seedCarePoints,
  seedSubstations,
  BERLIN_RESERVE_SITES,
  BERLIN_KRITIS,
  HQ_DEPOT,
  freshLoadout,
  requisitionLoadout,
} from "@/lib/seed";
import { computeSupplyScore } from "@/lib/status";
import { distanceKm, pointInPolygon } from "@/lib/utils";
import { demandWeightAt } from "@/lib/commandOps";
import { computeZonePriorities, priorityAt, hubTargetFor } from "@/lib/priority";
import { getLastRegionPackSync } from "@/lib/syncRegionPack";
import {
  bumpUrgencyForVulnerability,
  householdFromSize,
  householdHeadcount,
  isVulnerable,
  nearbyVulnerabilityWeight,
  normalizeCitizenProfile,
  citizenProfileNeedsMigration,
  vulnerabilityScore,
  demandPriorityWeight,
  DEFAULT_HOUSEHOLD,
  DEFAULT_DISABILITY,
  DEFAULT_DISABILITY_VERIFICATION,
} from "@/lib/vulnerability";
import { entitlementsToDisabilityProfile, type VerifiedDisabilityPass } from "@/lib/disabilityPass";
import {
  loadRegion,
  fetchAreaPolygonAt,
  fetchBlackSpotSites,
  estimateDensity,
  mulberry32,
  hashSeed,
  type RegionInfo,
  type RegionAssets,
} from "@/lib/regionData";
import { makeAuditId, type AuditEntry, type AuditAction } from "@/lib/auditLog";
import type { RegionPack } from "@/lib/regionPack";

type Selection =
  | { kind: "bus"; id: string }
  | { kind: "lighthouse"; id: string }
  | { kind: "citizen"; id: string }
  | { kind: "demand"; id: string }
  | { kind: "container"; id: string }
  | { kind: "carepoint"; id: string }
  | null;

/** In-app pedestrian guidance to a target. Persisted, so a street route
    cached while online keeps rendering after the connection drops. */
export interface GuideRoute {
  targetName: string;
  targetPos: LatLng;
  from: LatLng;
  points: LatLng[] | null; // OSRM foot geometry; null = straight bearing line
  distanceM: number;
  durationMin: number; // walking estimate
  mode: "street" | "bearing";
}

/** Cached street route for an enroute bus (transient, not persisted). */
export interface BusRoute {
  targetId: string; // care point / depot / lighthouse the route leads to
  points: LatLng[]; // OSRM polyline waypoints
  idx: number; // next waypoint to head for
}

/** AI-proposed asset (transient, not persisted). */
export interface SiteProposal {
  id: string;
  kind: "lighthouse" | "container" | "hub";
  pos: LatLng;
  name: string;
  reason: string;
  model?: ContainerUnit["model"]; // for container proposals
}

/** Dispatcher activity feed entry (structured -> i18n'd at render time). */
export interface DispatchEvent {
  id: string;
  ts: number;
  type:
    | "assign"
    | "arrive"
    | "served"
    | "to-depot"
    | "refilled"
    | "requisition"
    | "fuel-hint"
    | "med-hint";
  bus: string; // callsign
  target?: string; // care point / depot / line name
  need?: number;
}

/** Phone-ping simulation: pending assignment alert per bus (transient). */
export interface DriverPing {
  carePointId: string;
  ts: number;
}

/** Commander login session (demo SSO — production would use municipal IdP). */
export interface CommanderSession {
  id: string;
  name: string;
  loggedInAt: number;
  authMethod?: "official" | "access_code";
}

interface AppState {
  role: Role;
  online: boolean;
  lang: Lang;
  /** active region — defaults to Berlin; region search rebuilds the demo
      from real OSM data for that region */
  city: {
    name: string;
    center: LatLng;
    zoom: number;
    population?: number | null;
    areaKm2?: number | null;
    /** urban population density (people/km²) used for zone estimates */
    density?: number;
  };
  /** true while real region data (Nominatim/Overpass) is being fetched */
  regionLoading: boolean;
  /** HQ depot where depleted care buses refill */
  depot: { name: string; pos: LatLng };
  currentCitizenId: string; // which citizen "I" am in citizen view
  currentBusId: string; // which bus "I" drive in driver view
  selection: Selection;

  buses: Bus[];
  lighthouses: Lighthouse[];
  citizens: Citizen[];
  alerts: Alert[];
  demand: DemandRequest[];
  blackoutZones: BlackoutZone[];
  containers: ContainerUnit[];
  carePoints: CarePoint[];
  substations: Substation[];
  dispatchLog: DispatchEvent[];
  /** live VBB tripIds already converted into fleet buses (dots hidden) */
  requisitionedTripIds: string[];
  /** real not-yet-activated sites the AI proposes as alternative lighthouses */
  reserveSites: { name: string; pos: LatLng }[];
  /** real critical infrastructure (own map layer; AI references it in hints) */
  kritisSites: KritisSite[];
  /** quiet ops journal (Einsatztagebuch): every command decision, timestamped */
  journal: { id: string; ts: number; text: string }[];
  /** structured audit trail for AI proposals and commander decisions */
  auditLog: AuditEntry[];
  /** commander identity for audit entries (municipal SSO in production) */
  commanderId: string;
  /** active commander session — desktop command console requires login */
  commanderSession: CommanderSession | null;
  /** true when a regional offline pack is loaded in IndexedDB */
  offlinePackReady: boolean;
  /** timestamp of last successful background region-pack sync */
  offlinePackLastSync: number | null;
  /** crisis simulations — each owns its zones/care points and can be
      toggled on/off in the simulation panel without leaving debris */
  scenarios: Scenario[];
  /** places with immobile people (care homes, hospitals) — patrols come
      to THEM because they cannot walk to a hub */
  blackSpots: BlackSpot[];
  /** incoming reports the command staff turns into cases */
  inbox: IncomingReport[];
  /** human-in-the-loop incident cases with their checklists */
  cases: IncidentCase[];
  activeCaseId: string | null;
  /** OPTIONAL automation (AI dispatcher, auto-requisition, hub guarantee,
      coordinator). Default OFF: the Leitstelle decides, the machine assists */
  autoAssist: boolean;

  // ui
  layers: {
    transit: boolean; // live VBB buses
    kritis: boolean; // hospitals / waterworks / fuel (default off)
    buses: boolean;
    carePoints: boolean;
    lighthouses: boolean;
    containers: boolean;
    infra: boolean; // substations
    heatmap: boolean;
    blackout: boolean;
    citizens: boolean;
    population: boolean;
    priority: boolean; // zone outlines ranked by priority score
  };
  mapStyle: "satellite" | "standard";
  guideRoute: GuideRoute | null;

  // transient map interaction (not persisted)
  mapMode:
    | "none"
    | "pick-lighthouse"
    | "pick-demand"
    | "pick-location"
    | "pick-carepoint"
    | "pick-scenario"
    | "pick-hub"
    | "pick-blackspot"
    | "draw-blackout"
    | "draw-alert-area"
    | "move-asset"
    | "set-my-location";
  /** scenario kind waiting for its map click while mapMode === "pick-scenario" */
  pendingScenarioKind: ScenarioKind | null;
  /** custom NINA warning text for the next simulated incident (test tool) */
  pendingScenarioCustom: { title: string; message: string } | null;
  /** black-spot kind waiting for its map click while mapMode === "pick-blackspot" */
  pendingBlackSpotKind: BlackSpotKind | null;
  /** live line buses from the last radar poll — manual requisition pool */
  liveCandidates: { tripId: string; name: string; pos: LatLng }[];
  /** simulation time-lapse factor (1× real pace … 8×) */
  simSpeed: number;
  /** AI site-analysis heatmap: population + demand + black spots combined,
      showing WHERE hubs would sit best — advisory overlay, human places */
  analysisHeatmap: boolean;
  /** asset being repositioned while mapMode === "move-asset" (command role) */
  moveTarget: { kind: "container" | "carepoint"; id: string } | null;
  /** driver page mode: focused Uber-style single-bus view vs fleet overview */
  driverView: "mine" | "fleet";
  pendingPoint: LatLng | null;
  flyTo: { pos: LatLng; zoom?: number; nonce: number } | null;
  busRoutes: Record<string, BusRoute>; // street routes for enroute buses
  proposals: SiteProposal[]; // AI-proposed assets
  draftPolygon: LatLng[]; // blackout-editor points while drawing
  liveBusCount: number; // live VBB buses currently in view
  pendingPings: Record<string, DriverPing>; // busId -> unacknowledged assignment
  alertFlash: { name: string; polygon: LatLng[]; nonce: number } | null;
  /** commander: lat/lng of last map tap — opens the command action sheet */
  commandMenuPos: LatLng | null;

  // actions
  setRole: (r: Role) => void;
  loginCommander: (session: CommanderSession) => void;
  logoutCommander: () => void;
  setOnline: (v: boolean) => void;
  setLang: (l: Lang) => void;
  /** rebuild the whole demo from real data (shelters, lighthouses,
      substations, boundaries, population) for a new region */
  relocateTo: (name: string, center: LatLng, osm?: { type: string; id: number }) => Promise<void>;
  /** remove all open requests of one citizen (un-spams the map) */
  clearMyDemand: (citizenId: string) => void;
  setCurrentCitizen: (id: string) => void;
  setCurrentBus: (id: string) => void;
  select: (s: Selection) => void;
  toggleLayer: (k: keyof AppState["layers"]) => void;
  setMapStyle: (s: AppState["mapStyle"]) => void;
  setMapMode: (m: AppState["mapMode"]) => void;
  setPendingPoint: (p: LatLng | null) => void;
  /** command: start repositioning a container / care point via map click */
  startMove: (t: { kind: "container" | "carepoint"; id: string }) => void;
  /** command: drop the moved asset at the clicked position */
  completeMove: (pos: LatLng) => void;
  /** citizen: place "me" on the map (waving figure); recommendations react */
  setMyLocation: (pos: LatLng) => void;
  setDriverView: (v: "mine" | "fleet") => void;
  requestFlyTo: (pos: LatLng, zoom?: number) => void;

  setBusRoute: (busId: string, route: BusRoute) => void;
  clearBusRoute: (busId: string) => void;
  setProposals: (p: SiteProposal[]) => void;
  removeProposal: (id: string) => void;
  /** dismiss an AI proposal with optional reason — logged to audit trail */
  dismissProposal: (id: string, reason?: string) => void;
  /** approve an AI proposal: lighthouse -> official site, container -> unit */
  approveProposal: (id: string) => void;
  /** record a structured audit entry (syncs to server when online) */
  recordAudit: (
    action: AuditAction,
    decision: AuditEntry["decision"],
    snapshot: AuditEntry["dataSnapshot"],
    opts?: { proposalId?: string; overrideReason?: string; aiSummary?: string },
  ) => void;
  /** load shelters/infrastructure from a pre-cached regional pack */
  applyRegionPack: (pack: RegionPack) => void;
  setOfflinePackReady: (v: boolean) => void;
  setOfflinePackLastSync: (ts: number | null) => void;
  guideTo: (targetName: string, targetPos: LatLng, from: LatLng) => Promise<void>;
  clearGuide: () => void;
  addDraftPoint: (p: LatLng) => void;
  clearDraft: () => void;
  addBlackoutZone: (z: { name: string; severity: "warn" | "crit"; polygon: LatLng[] }) => string;
  addContainer: (c: Omit<ContainerUnit, "id">) => string;
  setLiveBusCount: (n: number) => void;

  /** create a care point; needScore derived from density + demand + blackout severity */
  addCarePoint: (p: { name: string; pos: LatLng; isHub?: boolean; createdBy?: "command" | "ai"; needScore?: number }) => string;
  /** command: dissolve a care point — assigned buses go back to standby */
  removeCarePoint: (id: string) => void;
  /** click a substation -> blackout zone + care points appear, dispatcher reacts */
  simulateSubstationFailure: (id: string) => void;
  /** arm a scenario kind — the next map click places it; custom overrides
      the simulated NINA warning's title/text (test tool) */
  armScenario: (
    kind: ScenarioKind | null,
    custom?: { title: string; message: string } | null,
  ) => void;
  /** spawn a full crisis simulation at a position (zone, care points,
      demand burst, alert, AI proposals) and register it as a scenario */
  startScenario: (kind: ScenarioKind, pos: LatLng) => void;
  /** toggle a scenario: off parks its assets, on restores them */
  setScenarioActive: (id: string, active: boolean) => void;
  /** delete a scenario for good (cleans up if it was active) */
  removeScenario: (id: string) => void;
  /** simulation heartbeat: active scenarios keep generating demand,
      volunteers open care spaces, shelters fill up */
  tickScenarios: () => void;
  setSimSpeed: (n: number) => void;
  toggleAnalysisHeatmap: () => void;
  setAutoAssist: (v: boolean) => void;
  setLiveCandidates: (c: { tripId: string; name: string; pos: LatLng }[]) => void;

  // ---- human-in-the-loop command workflow ----
  /** an incoming report lands in the command inbox */
  fileReport: (r: Omit<IncomingReport, "id" | "createdAt">) => void;
  /** the commander turns a report into a case with the standard checklist */
  createCase: (reportId: string) => void;
  setActiveCase: (id: string | null) => void;
  toggleCaseStep: (caseId: string, key: string) => void;
  /** Entwarnung: closes the case and switches its scenario off */
  closeCase: (caseId: string) => void;
  /** arm black-spot placement (care home / hospital) for the next map click */
  armBlackSpot: (kind: BlackSpotKind | null) => void;
  addBlackSpot: (b: { name?: string; kind: BlackSpotKind; pos: LatLng }) => void;
  removeBlackSpot: (id: string) => void;
  /** AI assist (optional): adopt hospitals/clinics from KRITIS as black spots */
  suggestBlackSpots: (caseId: string) => number;
  /** place a care hub manually at a map position */
  placeHub: (pos: LatLng) => void;
  /** AI assist (optional): propose hub sites — human approves each one */
  suggestHubs: (caseId: string) => number;
  /** manual dispatch: fill ONE hub's crew with the nearest buses
      (fleet first, then requisition the closest line buses) */
  dispatchBusesToCarePoint: (cpId: string) => number;
  /** manual dispatch for every under-crewed hub */
  dispatchAllHubs: () => number;
  /** put the nearest idle bus on patrol in a zone */
  startPatrol: (zoneId: string) => boolean;
  /** send the verified public warning for a case */
  sendCaseAlert: (caseId: string) => void;
  /** convert a live line bus into a fleet care bus (keeps its line callsign) */
  requisitionLiveBus: (tripId: string, lineName: string, pos: LatLng) => void;
  /** commander: order buses from the public operator — rescue or supply run */
  callBusCompany: (opts: { pos: LatLng; purpose: BusCompanyOrder; busCount?: number }) => number;
  setCommandMenu: (pos: LatLng | null) => void;
  /** AI dispatcher: given the live line buses in view, requisition the
      nearest ones automatically when open care points outgrow the fleet */
  autoRequisitionCheck: (candidates: { tripId: string; name: string; pos: LatLng }[]) => void;
  /** apply events pushed by external systems via POST /api/ingest —
      the hook that lets engineers wire their own network into BEACON */
  applyIngestEvents: (events: { type: string; payload: Record<string, unknown> }[]) => void;
  /** driver acknowledged the assignment ping */
  acceptPing: (busId: string) => void;
  clearAlertFlash: () => void;

  tickBuses: () => void;

  addAlert: (a: Omit<Alert, "id" | "createdAt">) => void;
  addLighthouse: (lh: Omit<Lighthouse, "id">) => string;
  addDemand: (d: { pos: LatLng; category: SupplyCategory; label: string; urgency: Urgency; citizenId: string }) => void;
  resolveDemand: (id: string) => void;

  setCitizenInventory: (id: string, inventory: SupplyItem[], safeDays: number | null) => void;
  /** citizen edits their own profile (name, household size, …) */
  updateCitizen: (
    id: string,
    patch: Partial<
      Pick<Citizen, "name" | "householdSize" | "vulnerable" | "household" | "contactPhone">
    >,
  ) => void;
  /** Apply entitlements from a scanned EU disability card (EDC). */
  applyDisabilityPass: (id: string, pass: VerifiedDisabilityPass) => void;
  revokeDisabilityPass: (id: string) => void;
  /** append a line to the ops journal (Einsatztagebuch) */
  logJournal: (text: string) => void;
  updateBus: (id: string, patch: Partial<Bus>) => void;

  resetAll: () => void;
}

const initialLayers = {
  transit: true,
  kritis: false,
  buses: true,
  carePoints: true,
  lighthouses: true,
  containers: true,
  infra: true,
  heatmap: true,
  blackout: true,
  // household dots read as noise on the operational picture — off by
  // default, still available as a layer when command wants the detail
  citizens: false,
  population: false,
  priority: true,
};

/** step per tick in degree-space: ~33 m every 2 s ≈ 60 km/h — a realistic
    urban emergency pace; response feels fast because the DISPATCH is local
    (nearest bus, 2.5 km), not because buses teleport */
const STEP = 0.0003;

/** walking speed used for time estimates */
const WALK_KMH = 4.5;

/** dispatcher tuning */
const ARRIVE_EPS = 0.0008;
const SERVE_NEED_PER_TICK = 14; // people served per bus per 2 s tick
const DRAIN_PCT_PER_TICK = 0.03; // loadout drain while serving
const REFILL_MS = 8_000; // depot refill duration
const MIN_DISPATCH_SCORE = 3; // supply score needed to take a mission
const DEPOT_SCORE = 1; // at/below -> automatic depot run

/** True when the bus has to break off and refill: supply score bottomed out
    or the loadout is physically empty (fuel keeps the score above 1). */
function needsDepotRun(b: Bus): boolean {
  return (
    computeSupplyScore(b) <= DEPOT_SCORE ||
    b.loadout.reduce((n, it) => n + it.quantity, 0) <= 3
  );
}

/** Rough population estimate for a polygon: shoelace area × the active
    region's urban density (Berlin inner city ~12k/km² as default). */
function estimatePopulation(polygon: LatLng[], density = 12000): number {
  if (polygon.length < 3) return 0;
  const kmPerLat = 111;
  const kmPerLng = 111 * Math.cos((polygon[0][0] * Math.PI) / 180);
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [aLat, aLng] = polygon[i];
    const [bLat, bLng] = polygon[(i + 1) % polygon.length];
    area += aLng * kmPerLng * (bLat * kmPerLat) - bLng * kmPerLng * (aLat * kmPerLat);
  }
  const km2 = Math.abs(area) / 2;
  return Math.max(500, Math.round((km2 * density) / 100) * 100);
}

export { pointInPolygon } from "@/lib/utils";

/** organic 14-corner blob around a centre — the standard sim footprint */
function blobPolygon(center: LatLng, radiusKm: number, seedKey: string, stretchLng = 1): LatLng[] {
  const rLat = radiusKm / 111;
  const rLng = (radiusKm / (111 * Math.cos((center[0] * Math.PI) / 180))) * stretchLng;
  const wob = mulberry32(hashSeed(seedKey));
  return Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * 2 * Math.PI;
    const f = 0.75 + wob() * 0.5;
    return [center[0] + Math.sin(a) * rLat * f, center[1] + Math.cos(a) * rLng * f] as LatLng;
  });
}

/** real places inside the polygon that make strategically sound sites —
    schools/halls in reserve, lighthouses, clinics, containers, substations.
    They are guaranteed to be on LAND (never in a lake) and are where people
    actually gather. */
function zoneAnchors(
  st: Pick<
    AppState,
    "lighthouses" | "reserveSites" | "kritisSites" | "containers" | "substations"
  >,
  polygon: LatLng[],
): LatLng[] {
  return [
    ...st.reserveSites.map((x) => x.pos),
    ...st.lighthouses.map((x) => x.pos),
    ...st.kritisSites.map((x) => x.pos),
    ...st.containers.map((x) => x.pos),
    ...st.substations.map((x) => x.pos),
  ].filter((p) => pointInPolygon(p, polygon));
}

/** pull a point toward the polygon centre — urban centres are built-up
    land, water bodies hug the edges of a district */
function towardCentroid(p: LatLng, polygon: LatLng[], f = 0.5): LatLng {
  const c: LatLng = [
    polygon.reduce((s, q) => s + q[0], 0) / polygon.length,
    polygon.reduce((s, q) => s + q[1], 0) / polygon.length,
  ];
  return [c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * f];
}

/** strategic site selection: the real anchor nearest to the preferred spot
    (skipping ones already used), else a citizen home, else the preferred
    point pulled toward the centre — never a random splash in the lake */
function strategicSpot(
  st: Pick<
    AppState,
    "lighthouses" | "reserveSites" | "kritisSites" | "containers" | "substations" | "citizens"
  >,
  polygon: LatLng[],
  preferred: LatLng,
  used: LatLng[],
): LatLng {
  const anchor = zoneAnchors(st, polygon)
    .filter((a) => !used.some((u) => distanceKm(u, a) < 0.4))
    .sort((x, y) => distanceKm(x, preferred) - distanceKm(y, preferred))[0];
  if (anchor) return anchor;
  const home = st.citizens
    .filter(
      (c) =>
        pointInPolygon(c.pos, polygon) && !used.some((u) => distanceKm(u, c.pos) < 0.3),
    )
    .sort((x, y) => distanceKm(x.pos, preferred) - distanceKm(y.pos, preferred))[0];
  if (home) return home.pos;
  return towardCentroid(
    pointInPolygon(preferred, polygon) ? preferred : randomPointIn(polygon),
    polygon,
    0.55,
  );
}

/** random position inside a polygon (bounding-box rejection, centroid fallback) */
function randomPointIn(polygon: LatLng[]): LatLng {
  const lats = polygon.map((p) => p[0]);
  const lngs = polygon.map((p) => p[1]);
  const min: LatLng = [Math.min(...lats), Math.min(...lngs)];
  const max: LatLng = [Math.max(...lats), Math.max(...lngs)];
  for (let i = 0; i < 10; i++) {
    const p: LatLng = [
      min[0] + Math.random() * (max[0] - min[0]),
      min[1] + Math.random() * (max[1] - min[1]),
    ];
    if (pointInPolygon(p, polygon)) return p;
  }
  return [
    polygon.reduce((s, p) => s + p[0], 0) / polygon.length,
    polygon.reduce((s, p) => s + p[1], 0) / polygon.length,
  ];
}

/** wrap pre-existing zones (seed / region build) as READY-MADE scenarios:
    they start switched OFF — the map loads calm, the crisis only exists
    once the user flips it on in the simulation panel */
function scenariosFromZones(zones: BlackoutZone[], carePoints: CarePoint[]): Scenario[] {
  return zones.map((z) => ({
    id: `sc-${z.id}`,
    kind: "blackout" as const,
    name: z.name,
    active: false,
    pos: [
      z.polygon.reduce((s, p) => s + p[0], 0) / z.polygon.length,
      z.polygon.reduce((s, p) => s + p[1], 0) / z.polygon.length,
    ] as LatLng,
    startedAt: z.since,
    zoneIds: [z.id],
    carePointIds: carePoints.filter((c) => pointInPolygon(c.pos, z.polygon)).map((c) => c.id),
    substationIds: [],
    lighthouseIds: [],
    frozen: {
      zones: [z],
      carePoints: carePoints.filter((c) => pointInPolygon(c.pos, z.polygon)),
      lighthouses: [],
    },
  }));
}

/** People expected at a care point: population density (nearby households as
    sample) + open supply requests + blackout severity at the location. */
function deriveNeedScore(
  pos: LatLng,
  st: Pick<AppState, "citizens" | "demand" | "blackoutZones">,
): number {
  const vulnWeight = nearbyVulnerabilityWeight(pos, st.citizens);
  const requests = st.demand
    .filter((d) => !d.resolved && distanceKm(d.pos, pos) < 1.2)
    .reduce((n, d) => n + demandPriorityWeight(d, st.citizens), 0);
  const zone = st.blackoutZones.find((z) => pointInPolygon(pos, z.polygon));
  const zoneBoost = zone ? (zone.severity === "crit" ? 240 : 120) : 40;
  return Math.max(60, Math.round((60 + vulnWeight * 2 + requests * 8 + zoneBoost) / 10) * 10);
}

/** Where an enroute bus is heading: care point > depot > patrol sweep >
    lighthouse. Patrol buses head for the nearest open request in their
    zone, or drift back to the zone centre when everything is served. */
export function resolveBusTarget(
  b: Bus,
  st: Pick<
    AppState,
    "carePoints" | "lighthouses" | "depot" | "blackoutZones" | "demand" | "blackSpots" | "citizens"
  >,
): { id: string; pos: LatLng } | null {
  if (b.headingToDepot) return { id: "depot", pos: st.depot.pos };
  if (b.assignedCarePointId) {
    const cp = st.carePoints.find((c) => c.id === b.assignedCarePointId);
    return cp ? { id: cp.id, pos: cp.pos } : null;
  }
  if (b.roamZoneId) {
    const zone = st.blackoutZones.find((z) => z.id === b.roamZoneId);
    if (zone) {
      // black spots first: immobile people (care homes, hospitals) get a
      // regular check-in every few minutes — they cannot come to a hub
      const overdue = st.blackSpots
        .filter(
          (s) =>
            pointInPolygon(s.pos, zone.polygon) &&
            (!s.lastVisit || Date.now() - s.lastVisit > 240_000),
        )
        .sort((x, y) => distanceKm(x.pos, b.pos) - distanceKm(y.pos, b.pos))[0];
      if (overdue) return { id: `roam-bs-${overdue.id}`, pos: overdue.pos };
      const open = st.demand
        .filter((d) => !d.resolved && pointInPolygon(d.pos, zone.polygon))
        .sort(
          (a, b) =>
            demandPriorityWeight(b, st.citizens) - demandPriorityWeight(a, st.citizens) ||
            distanceKm(a.pos, b.pos) - distanceKm(b.pos, b.pos),
        )[0];
      if (open) return { id: `roam-${open.id}`, pos: open.pos };
      return {
        id: `roam-${zone.id}`,
        pos: [
          zone.polygon.reduce((s, p) => s + p[0], 0) / zone.polygon.length,
          zone.polygon.reduce((s, p) => s + p[1], 0) / zone.polygon.length,
        ] as LatLng,
      };
    }
  }
  const lh = st.lighthouses.find((l) => l.id === b.assignedLighthouseId);
  return lh ? { id: lh.id, pos: lh.pos } : null;
}

/** urgency ranking for aggregation (keep the higher one) */
const URGENCY_RANK: Record<Urgency, number> = { low: 0, medium: 1, high: 2 };

// AI context-hint throttles (module scope: survive ticks, reset on reload)
const fuelHinted = new Set<string>();
let lastMedHintTs = 0;

let evSeq = 0;
function ev(
  type: DispatchEvent["type"],
  bus: string,
  target?: string,
  need?: number,
): DispatchEvent {
  return { id: `de-${Date.now()}-${evSeq++}`, ts: Date.now(), type, bus, target, need };
}

/** Build a complete, plausible demo state for a real region: every marker
    sits on a real OSM feature (townhall, bunker, school, substation, bus
    stop) and populations come from real boundary/place data. */
function buildRegionState(info: RegionInfo, assets: RegionAssets): Partial<AppState> {
  const rnd = mulberry32(hashSeed(`${info.name}-state`));
  const jitter = (p: LatLng, r: number): LatLng => [
    p[0] + (rnd() - 0.5) * r,
    p[1] + (rnd() - 0.5) * r * 1.6,
  ];
  const centroid = (poly: LatLng[]): LatLng => [
    poly.reduce((s, p) => s + p[0], 0) / poly.length,
    poly.reduce((s, p) => s + p[1], 0) / poly.length,
  ];
  const { officials, shelters, blackoutZones } = assets;
  const at = (i: number) => officials[i % officials.length];
  const nearestOfficial = (pos: LatLng) =>
    officials.reduce((best, o) => (distanceKm(o.pos, pos) < distanceKm(best.pos, pos) ? o : best));

  // -- citizen safe spaces near the two central lighthouse sites --
  const citizenSpaces: Lighthouse[] = [
    {
      id: "lh-c1",
      name: "Nachbarschaftstreff (privat)",
      type: "citizen",
      pos: jitter(at(0).pos, 0.008),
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
      name: "Café am Markt (privat)",
      type: "citizen",
      pos: jitter(at(1).pos, 0.008),
      status: "warn",
      services: ["heat", "water"],
      occupancy: 14,
      capacity: 15,
      createdBy: "cit-7",
      note: "Gasheizung + Wasserkanister. Fast voll.",
      languages: ["DE"],
      accessible: true,
    },
  ];
  const lighthouses: Lighthouse[] = [...officials, ...citizenSpaces, ...shelters];

  // -- citizens: named demo profiles + households inside the zones --
  const zoneAnchor = blackoutZones[0] ? centroid(blackoutZones[0].polygon) : at(0).pos;
  const namedAnchors: LatLng[] = [
    jitter(at(0).pos, 0.006),
    jitter(zoneAnchor, 0.006),
    jitter(citizenSpaces[0].pos, 0.003),
    jitter(zoneAnchor, 0.008),
    jitter(at(1).pos, 0.006),
    jitter(at(2 % officials.length).pos, 0.006),
    citizenSpaces[1].pos,
  ];
  const citizens: Citizen[] = seedCitizens
    .filter((c) => c.id.startsWith("cit-"))
    .map((c, i) => {
      const pos = namedAnchors[i % namedAnchors.length];
      return { ...c, pos, assignedLighthouseId: c.assignedLighthouseId ? nearestOfficial(pos).id : null };
    });
  const clusters: { center: LatLng; n: number }[] = [
    { center: zoneAnchor, n: 14 },
    { center: at(1).pos, n: 10 },
    { center: at(2 % officials.length).pos, n: 8 },
  ];
  clusters.forEach((cl, ci) => {
    for (let i = 0; i < cl.n; i++) {
      const pos = jitter(cl.center, 0.018);
      citizens.push(
        normalizeCitizenProfile({
          id: `hh-r${ci}-${i + 1}`,
          name: `Haushalt ${String.fromCharCode(65 + ci)}-${String(i + 1).padStart(2, "0")}`,
          pos,
          household: {
            adults: Math.max(1, 1 + Math.floor(rnd() * 3)),
            children: Math.floor(rnd() * 2),
            elderly: rnd() < 0.15 ? 1 : 0,
            pets: Math.floor(rnd() * 2),
          },
          householdSize: 1,
          contactPhone: "",
          disabilities: {
            enabled: rnd() < 0.08,
            mobility: rnd() < 0.05,
            sensory: rnd() < 0.03,
            cognitive: rnd() < 0.02,
            notes: "",
          },
          vulnerable: rnd() < 0.22,
          inventory: [],
          safeDays: Math.round(rnd() * 60) / 10,
          assignedLighthouseId: rnd() < 0.7 ? nearestOfficial(pos).id : null,
          checkedIn: rnd() < 0.6,
        }),
      );
    }
  });

  // -- fleet: same six care buses, stationed at real sites -------------
  const shelterIds = shelters.map((s) => s.id);
  const patrolShelters = shelterIds.length > 1 ? shelterIds.slice(0, 3) : [at(0).id, at(1).id];
  const busPatch: Partial<Bus>[] = [
    { pos: at(0).pos, assignedLighthouseId: at(0).id, patrol: undefined },
    { pos: at(1).pos, assignedLighthouseId: at(1).id, patrol: undefined },
    {
      pos: jitter(at(2 % officials.length).pos, 0.004),
      assignedLighthouseId: at(2 % officials.length).id,
      patrol: [at(2 % officials.length).id, at(3 % officials.length).id],
    },
    { pos: at(4 % officials.length).pos, assignedLighthouseId: at(4 % officials.length).id, patrol: undefined },
    { pos: jitter(shelters[0]?.pos ?? at(0).pos, 0.004), assignedLighthouseId: patrolShelters[0], patrol: patrolShelters },
    { pos: citizenSpaces[0].pos, assignedLighthouseId: "lh-c1", patrol: undefined },
  ];
  // fleet buses carry the region's REAL line numbers (OSM route=bus refs;
  // route_ref from bus stops as backup), never Berlin lines
  const lineRefs = Array.from(
    new Set([
      ...assets.lineRefs,
      ...assets.busStops.flatMap((s) => (s.lines ? s.lines.split(/[;,]/) : [])),
    ].map((x) => x.trim()).filter(Boolean)),
  );
  const buses: Bus[] = seedBuses.map((b, i) => ({
    ...b,
    ...busPatch[i],
    callsign: lineRefs[i] ? `Bus ${lineRefs[i]}` : `Bus ${i + 1}`,
    assignedZone: b.patrol ? b.assignedZone : info.name,
    assignedCarePointId: null,
    headingToDepot: false,
    refillUntil: undefined,
  }));
  // NO extra buses are spawned: the regular public-transit line buses on
  // the live radar ARE the supply network — the AI dispatcher requisitions
  // them automatically when demand outgrows the fleet (autoRequisitionCheck).

  // -- care points at the real sites closest to the blackout centre ----
  const cpSites = [...officials]
    .sort((x, y) => distanceKm(x.pos, zoneAnchor) - distanceKm(y.pos, zoneAnchor))
    .slice(0, 2);
  const needCtx = { citizens, demand: [] as DemandRequest[], blackoutZones };
  const carePoints: CarePoint[] = cpSites.map((site, i) => {
    const needScore = deriveNeedScore(site.pos, needCtx);
    return {
      id: `cp-r${i + 1}`,
      name: `Care Point ${site.name}`,
      pos: site.pos,
      status: "open",
      needScore,
      needTotal: needScore,
      createdBy: "command",
      servedBy: [],
      isHub: i === 0 && (blackoutZones[0]?.populationEst ?? 0) > 15000,
      createdAt: Date.now() - 1000 * 60 * 25,
    };
  });

  const density = estimateDensity(info);
  return {
    city: {
      name: info.name,
      center: info.center,
      zoom: info.zoom,
      population: info.population,
      areaKm2: info.areaKm2,
      density,
    },
    depot: assets.depot ?? { name: `Betriebshof ${info.name}`, pos: jitter(at(0).pos, 0.012) },
    buses,
    lighthouses,
    citizens,
    // calm start here too: the region's outage is a ready-made scenario in
    // the simulation panel — nothing burns until the user flips it on
    demand: [],
    blackoutZones: [],
    containers: assets.containers,
    carePoints: [],
    substations: assets.substations,
    alerts: [],
    dispatchLog: [],
    requisitionedTripIds: [],
    reserveSites: assets.reserveSites,
    kritisSites: assets.kritis,
    journal: [],
    scenarios: scenariosFromZones(blackoutZones, carePoints),
    busRoutes: {},
    guideRoute: null,
    proposals: [],
    selection: null,
    pendingPings: {},
    alertFlash: null,
    flyTo: { pos: info.center, zoom: info.zoom, nonce: Date.now() },
  };
}

/** AI: propose real reserve sites (not-yet-activated schools/halls) as
    alternative lighthouses near a newly created blackout zone. */
function proposeAlternativeLighthouses(
  st: Pick<AppState, "reserveSites" | "lighthouses" | "proposals">,
  zoneName: string,
  around: LatLng,
): SiteProposal[] {
  const occupied = (pos: LatLng) =>
    st.lighthouses.some((l) => distanceKm(l.pos, pos) < 0.25) ||
    st.proposals.some((p) => distanceKm(p.pos, pos) < 0.25);
  return st.reserveSites
    .filter((r) => !occupied(r.pos))
    .sort((a, b) => distanceKm(a.pos, around) - distanceKm(b.pos, around))
    .slice(0, 2)
    .map((r, i) => ({
      id: `sp-${Date.now()}-${i}`,
      kind: "lighthouse" as const,
      pos: r.pos,
      name: r.name,
      reason: `KI: alternative Leuchtturm-Aktivierung nahe „${zoneName}“ — reales Gebäude in Reserve.`,
    }));
}

/** Callsign for a requisitioned line bus keeps its real line: "Bus 800",
    a second vehicle of the same line becomes "Bus 800 ·2". */
function lineCallsign(lineName: string, buses: Bus[]): string {
  const clean = lineName.replace(/^bus\s+/i, "").trim();
  const base = `Bus ${clean}`;
  const n = buses.filter((b) => b.callsign === base || b.callsign.startsWith(`${base} ·`)).length;
  return n === 0 ? base : `${base} ·${n + 1}`;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      role: "citizen",
      online: true,
      lang: "de",
      city: {
        name: "Berlin",
        center: [52.52, 13.405] as LatLng,
        zoom: 11,
        population: 3878000,
        areaKm2: 891,
        density: 12000,
      },
      regionLoading: false,
      depot: { name: HQ_DEPOT.name, pos: HQ_DEPOT.pos as LatLng },
      currentCitizenId: "cit-1",
      currentBusId: "bus-1",
      selection: null,

      buses: seedBuses,
      lighthouses: seedLighthouses,
      citizens: seedCitizens.map((c) => normalizeCitizenProfile(c)),
      // the city loads CALM: no zones, no demand, no alerts — every crisis
      // is a scenario in the simulation panel, switched on by the user
      alerts: [],
      demand: [],
      blackoutZones: [],
      containers: seedContainers,
      carePoints: [],
      substations: seedSubstations,
      dispatchLog: [],
      requisitionedTripIds: [],
      reserveSites: BERLIN_RESERVE_SITES,
      kritisSites: BERLIN_KRITIS,
      journal: [],
      auditLog: [],
      commanderId: "cmd-demo",
      commanderSession: null,
      offlinePackReady: false,
      offlinePackLastSync: null,
      scenarios: scenariosFromZones(seedBlackoutZones, seedCarePoints),
      blackSpots: [],
      inbox: [],
      cases: [],
      activeCaseId: null,
      autoAssist: false,

      layers: initialLayers,
      mapStyle: "satellite",
      guideRoute: null,

      mapMode: "none",
      pendingScenarioKind: null,
      pendingScenarioCustom: null,
      pendingBlackSpotKind: null,
      liveCandidates: [],
      simSpeed: 1,
      analysisHeatmap: false,
      moveTarget: null,
      // driver role doubles as the FLEET OVERVIEW (challenger feedback:
      // the Uber-style single-driver flow is not the point)
      driverView: "fleet",
      pendingPoint: null,
      flyTo: null,
      busRoutes: {},
      proposals: [],
      draftPolygon: [],
      liveBusCount: 0,
      pendingPings: {},
      alertFlash: null,
      commandMenuPos: null,

      setRole: (r) => set({ role: r, selection: null, commandMenuPos: null }),
      loginCommander: (session) =>
        set({
          commanderSession: session,
          commanderId: session.id,
          role: "government",
          selection: null,
          commandMenuPos: null,
        }),
      logoutCommander: () =>
        set({
          commanderSession: null,
          role: "citizen",
          selection: null,
          commandMenuPos: null,
        }),
      setLang: (l) => set({ lang: l }),

      relocateTo: async (name, center, osm) => {
        if (get().regionLoading) return;
        set({ regionLoading: true, flyTo: { pos: center, zoom: 12, nonce: Date.now() } });
        try {
          // normal path: rebuild everything from real OSM data so every
          // shelter/lighthouse/substation sits at a real place with real names
          const { info, assets } = await loadRegion(name, center, osm);
          if (assets.officials.length < 3) throw new Error("region too sparsely mapped");
          set(buildRegionState(info, assets));
          get().logJournal(`Lagebild neu aufgebaut: ${info.name}`);
        } catch {
          // offline / barely mapped region: geometric shift as last resort
          const from = get().city.center;
          const dLat = center[0] - from[0];
          const dLng = center[1] - from[1];
          const mv = (p: LatLng): LatLng => [p[0] + dLat, p[1] + dLng];
          set((st) => ({
            city: { name, center, zoom: 12 },
            depot: { ...st.depot, pos: mv(st.depot.pos) },
            buses: st.buses.map((b) => ({ ...b, pos: mv(b.pos) })),
            lighthouses: st.lighthouses.map((l) => ({ ...l, pos: mv(l.pos) })),
            citizens: st.citizens.map((c) => ({ ...c, pos: mv(c.pos) })),
            demand: st.demand.map((d) => ({ ...d, pos: mv(d.pos) })),
            containers: st.containers.map((c) => ({ ...c, pos: mv(c.pos) })),
            carePoints: st.carePoints.map((c) => ({ ...c, pos: mv(c.pos) })),
            substations: st.substations.map((s) => ({ ...s, pos: mv(s.pos) })),
            blackoutZones: st.blackoutZones.map((z) => ({
              ...z,
              polygon: z.polygon.map(mv),
            })),
            scenarios: st.scenarios.map((s) => ({ ...s, pos: mv(s.pos), frozen: null })),
            busRoutes: {}, // old street routes belong to the old region
            guideRoute: null,
            proposals: [],
            selection: null,
            flyTo: { pos: center, zoom: 12, nonce: Date.now() },
          }));
        } finally {
          set({ regionLoading: false });
        }
      },

      clearMyDemand: (citizenId) =>
        set((st) => ({ demand: st.demand.filter((d) => d.citizenId !== citizenId) })),

      setMapMode: (m) => set({ mapMode: m }),
      setPendingPoint: (p) => set({ pendingPoint: p }),
      startMove: (t) => set({ moveTarget: t, mapMode: "move-asset" }),
      setDriverView: (v) => set({ driverView: v }),
      setMyLocation: (pos) =>
        set((st) => ({
          citizens: st.citizens.map((c) =>
            c.id === st.currentCitizenId ? { ...c, pos } : c,
          ),
          mapMode: "none" as const,
        })),
      completeMove: (pos) =>
        set((st) => {
          const t = st.moveTarget;
          if (!t) return { mapMode: "none" as const };
          if (t.kind === "container") {
            return {
              containers: st.containers.map((c) => (c.id === t.id ? { ...c, pos } : c)),
              moveTarget: null,
              mapMode: "none" as const,
            };
          }
          return {
            carePoints: st.carePoints.map((c) => (c.id === t.id ? { ...c, pos } : c)),
            moveTarget: null,
            mapMode: "none" as const,
          };
        }),
      requestFlyTo: (pos, zoom) => set({ flyTo: { pos, zoom, nonce: Date.now() } }),
      setOnline: (v) => set({ online: v }),
      setCurrentCitizen: (id) => set({ currentCitizenId: id }),
      setCurrentBus: (id) => set({ currentBusId: id }),
      select: (s) => set({ selection: s }),
      toggleLayer: (k) => set((st) => ({ layers: { ...st.layers, [k]: !st.layers[k] } })),
      setMapStyle: (s) => set({ mapStyle: s }),

      setBusRoute: (busId, route) =>
        set((st) => ({ busRoutes: { ...st.busRoutes, [busId]: route } })),
      clearBusRoute: (busId) =>
        set((st) => {
          const next = { ...st.busRoutes };
          delete next[busId];
          return { busRoutes: next };
        }),
      setProposals: (p) => set({ proposals: p }),
      removeProposal: (id) =>
        set((st) => ({ proposals: st.proposals.filter((p) => p.id !== id) })),
      dismissProposal: (id, reason) => {
        const p = get().proposals.find((x) => x.id === id);
        if (!p) return;
        get().recordAudit(
          "ai-proposal-dismissed",
          "dismissed",
          {
            region: get().city.name,
            online: get().online,
            proposalKind: p.kind,
            proposalName: p.name,
            proposalReason: p.reason,
            proposalPos: p.pos,
          },
          { proposalId: id, overrideReason: reason },
        );
        get().removeProposal(id);
        get().logJournal(
          reason
            ? `KI-Vorschlag „${p.name}“ abgelehnt: ${reason}`
            : `KI-Vorschlag „${p.name}“ abgelehnt`,
        );
      },
      recordAudit: (action, decision, snapshot, opts) => {
        const entry: AuditEntry = {
          id: makeAuditId(),
          ts: Date.now(),
          action,
          commanderId: get().commanderId,
          decision,
          dataSnapshot: snapshot,
          proposalId: opts?.proposalId,
          overrideReason: opts?.overrideReason,
          aiSummary: opts?.aiSummary,
        };
        set((st) => ({ auditLog: [entry, ...st.auditLog].slice(0, 300) }));
        if (typeof navigator !== "undefined" && navigator.onLine) {
          fetch("/api/audit", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(entry),
          }).catch(() => {});
        }
      },
      setOfflinePackReady: (v) => set({ offlinePackReady: v }),
      setOfflinePackLastSync: (ts) => set({ offlinePackLastSync: ts }),
      applyRegionPack: (pack) => {
        set({
          city: {
            name: pack.manifest.region,
            center: pack.manifest.center,
            zoom: pack.manifest.zoom,
            population: pack.manifest.population,
            areaKm2: pack.manifest.areaKm2,
            density: pack.manifest.density,
          },
          lighthouses: pack.lighthouses,
          substations: pack.substations,
          containers: pack.containers,
          blackoutZones: pack.blackoutZones,
          reserveSites: pack.reserveSites,
          kritisSites: pack.kritisSites,
          depot: pack.depot,
          offlinePackReady: true,
          busRoutes: {},
          guideRoute: null,
          proposals: [],
          selection: null,
          flyTo: { pos: pack.manifest.center, zoom: pack.manifest.zoom, nonce: Date.now() },
        });
        get().logJournal(`Offline-Paket geladen: ${pack.manifest.region}`);
      },
      approveProposal: (id) => {
        const p = get().proposals.find((x) => x.id === id);
        if (!p) return;
        get().recordAudit(
          "ai-proposal-approved",
          "approved",
          {
            region: get().city.name,
            online: get().online,
            proposalKind: p.kind,
            proposalName: p.name,
            proposalReason: p.reason,
            proposalPos: p.pos,
          },
          { proposalId: id, aiSummary: p.reason },
        );
        if (p.kind === "hub") {
          const cpId = get().addCarePoint({
            name: p.name,
            pos: p.pos,
            isHub: true,
            createdBy: "ai",
          });
          const owner = get().scenarios.find(
            (sc) =>
              sc.active &&
              get().blackoutZones.some(
                (z) => sc.zoneIds.includes(z.id) && pointInPolygon(p.pos, z.polygon),
              ),
          );
          if (owner) {
            set((s) => ({
              scenarios: s.scenarios.map((sc) =>
                sc.id === owner.id
                  ? { ...sc, carePointIds: [...sc.carePointIds, cpId] }
                  : sc,
              ),
            }));
          }
          get().removeProposal(id);
          get().requestFlyTo(p.pos, 14);
          get().logJournal(`KI-Vorschlag freigegeben: „${p.name}“`);
          return;
        }
        if (p.kind === "container") {
          const big = p.model === "C8 Max";
          get().addContainer({
            name: p.name,
            model: p.model ?? "C2 Smart",
            pos: p.pos,
            status: "ok",
            chargingLockers: { total: big ? 120 : 40, inUse: 0 },
            satcom: true,
            signage: true,
            powerOutputKw: big ? 20 : 3,
            batteryKwh: big ? 15 : 5,
            services: big
              ? ["charging", "power", "info", "light", "weather"]
              : ["charging", "info", "light"],
          });
        } else {
          get().addLighthouse({
            name: p.name,
            type: "official",
            pos: p.pos,
            status: "ok",
            services: ["info", "medical", "heat", "charging"],
            occupancy: 0,
            capacity: 100,
            note: `Opened from AI proposal. ${p.reason}`,
            accessible: true,
            catchmentResidents: 6000,
          });
        }
        get().removeProposal(id);
        get().requestFlyTo(p.pos, 14);
        get().logJournal(`KI-Vorschlag „${p.name}“ übernommen`);
      },

      guideTo: async (targetName, targetPos, from) => {
        const routeId = `${targetPos[0].toFixed(4)},${targetPos[1].toFixed(4)}`;
        const bearingFallback = () => {
          const distanceM = Math.round(distanceKm(from, targetPos) * 1000);
          set({
            guideRoute: {
              targetName,
              targetPos,
              from,
              points: null,
              distanceM,
              durationMin: Math.max(1, Math.round((distanceM / 1000 / WALK_KMH) * 60)),
              mode: "bearing",
            },
          });
        };
        if (!get().online) {
          try {
            const { getCachedGuideRoute } = await import("@/lib/offlineStore");
            const cached = await getCachedGuideRoute(routeId);
            if (cached && cached.targetName) {
              set({
                guideRoute: {
                  targetName: String(cached.targetName),
                  targetPos: cached.targetPos as LatLng,
                  from,
                  points: (cached.points as LatLng[] | null) ?? null,
                  distanceM: Number(cached.distanceM),
                  durationMin: Number(cached.durationMin),
                  mode: cached.points ? "street" : "bearing",
                },
              });
              return;
            }
          } catch {
            /* IndexedDB unavailable */
          }
          return bearingFallback();
        }
        try {
          const url = `https://router.project-osrm.org/route/v1/foot/${from[1]},${from[0]};${targetPos[1]},${targetPos[0]}?overview=full&geometries=geojson`;
          const res = await fetch(url);
          const data = await res.json();
          const route = data?.code === "Ok" ? data?.routes?.[0] : undefined;
          const coords: [number, number][] | undefined = route?.geometry?.coordinates;
          if (!coords || coords.length < 2) throw new Error("no route");
          const points = coords.map(([lng, lat]) => [lat, lng] as LatLng);
          const distanceM = Math.round(route.distance);
          const durationMin = Math.max(1, Math.round((route.distance / 1000 / WALK_KMH) * 60));
          set({
            guideRoute: {
              targetName,
              targetPos,
              from,
              points,
              distanceM,
              durationMin,
              mode: "street",
            },
          });
          import("@/lib/offlineStore")
            .then(({ cacheGuideRoute }) =>
              cacheGuideRoute(routeId, { targetName, targetPos, points, distanceM, durationMin }),
            )
            .catch(() => {});
        } catch {
          bearingFallback();
        }
      },
      clearGuide: () => set({ guideRoute: null }),

      addDraftPoint: (p) => set((st) => ({ draftPolygon: [...st.draftPolygon, p] })),
      clearDraft: () => set({ draftPolygon: [] }),
      addBlackoutZone: (z) => {
        const id = `bz-${Date.now()}`;
        set((st) => {
          const centroid: LatLng = [
            z.polygon.reduce((s, p) => s + p[0], 0) / z.polygon.length,
            z.polygon.reduce((s, p) => s + p[1], 0) / z.polygon.length,
          ];
          return {
            blackoutZones: [
              ...st.blackoutZones,
              {
                ...z,
                id,
                populationEst: estimatePopulation(z.polygon, st.city.density ?? 12000),
                since: Date.now(),
              },
            ],
            // AI reacts: alternative lighthouse activations near the new zone
            proposals: [...st.proposals, ...proposeAlternativeLighthouses(st, z.name, centroid)],
          };
        });
        get().logJournal(`Blackout-Zone „${z.name}“ angelegt`);
        return id;
      },
      addContainer: (c) => {
        const id = `cu-${Date.now()}`;
        set((st) => ({ containers: [...st.containers, { ...c, id }] }));
        return id;
      },
      setLiveBusCount: (n) => set((st) => (st.liveBusCount === n ? st : { liveBusCount: n })),

      addCarePoint: (p) => {
        const id = `cp-${Date.now()}-${Math.round(Math.random() * 999)}`;
        set((st) => {
          const needScore = p.needScore ?? deriveNeedScore(p.pos, st);
          return {
            carePoints: [
              ...st.carePoints,
              {
                id,
                name: p.name,
                pos: p.pos,
                status: "open" as const,
                needScore,
                needTotal: needScore,
                createdBy: p.createdBy ?? "command",
                servedBy: [],
                // very high expected demand -> networked hub automatically
                isHub: p.isHub || needScore >= 500,
                createdAt: Date.now(),
              },
            ],
          };
        });
        get().logJournal(`Care Point „${p.name}“ eingerichtet`);
        // opening a hub IS the decision — crewing it is execution: the
        // nearest buses head out immediately (fleet first, else the
        // closest line buses get requisitioned), no second click needed
        get().dispatchBusesToCarePoint(id);
        return id;
      },

      removeCarePoint: (id) => {
        const cpName = get().carePoints.find((c) => c.id === id)?.name;
        set((st) => ({
          carePoints: st.carePoints.filter((c) => c.id !== id),
          // release every bus that was working this point
          buses: st.buses.map((b) =>
            b.assignedCarePointId === id
              ? {
                  ...b,
                  assignedCarePointId: null,
                  status:
                    b.status === "enroute" || b.status === "deployed"
                      ? ("standby" as const)
                      : b.status,
                }
              : b,
          ),
          busRoutes: Object.fromEntries(
            Object.entries(st.busRoutes).filter(
              ([busId]) => st.buses.find((b) => b.id === busId)?.assignedCarePointId !== id,
            ),
          ),
          pendingPings: Object.fromEntries(
            Object.entries(st.pendingPings).filter(([, p]) => p.carePointId !== id),
          ),
          selection:
            st.selection?.kind === "carepoint" && st.selection.id === id ? null : st.selection,
        }));
        if (cpName) get().logJournal(`Care Point „${cpName}“ aufgelöst`);
      },

      simulateSubstationFailure: (id) => {
        const st = get();
        const sub = st.substations.find((s) => s.id === id);
        if (!sub || sub.failed) return;
        // immediate organic ~1.3 km outage area (replaced by the real
        // district boundary as soon as reverse geocoding answers)
        const rLat = 1.3 / 111;
        const rLng = 1.3 / (111 * Math.cos((sub.pos[0] * Math.PI) / 180));
        const wob = mulberry32(hashSeed(id));
        const polygon: LatLng[] = Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * 2 * Math.PI;
          const f = 0.75 + wob() * 0.5;
          return [
            sub.pos[0] + Math.sin(a) * rLat * f,
            sub.pos[1] + Math.cos(a) * rLng * f,
          ] as LatLng;
        });
        const density = st.city.density ?? 12000;
        const populationEst = estimatePopulation(polygon, density);
        const zoneName = `${sub.name.replace("Umspannwerk", "").trim()} — Netzausfall`;
        const zoneId = `bz-${Date.now()}`;
        const zone: BlackoutZone = {
          id: zoneId,
          name: zoneName,
          severity: "crit",
          polygon,
          populationEst,
          since: Date.now(),
        };
        set((s) => ({
          substations: s.substations.map((x) => (x.id === id ? { ...x, failed: true } : x)),
          blackoutZones: [...s.blackoutZones, zone],
          // register in the simulation panel so it can be switched off again
          scenarios: [
            ...s.scenarios,
            {
              id: `sc-${zoneId}`,
              kind: "blackout" as const,
              name: zoneName,
              active: true,
              pos: sub.pos,
              startedAt: Date.now(),
              zoneIds: [zoneId],
              carePointIds: [],
              substationIds: [id],
              lighthouseIds: [],
              frozen: null,
            },
          ],
          flyTo: { pos: sub.pos, zoom: 13, nonce: Date.now() },
          alertFlash: { name: zoneName, polygon, nonce: Date.now() },
        }));
        // the outage is an EVENT — the response is the commander's case
        get().fileReport({
          title: `${sub.name} ausgefallen`,
          message: `Netzausfall im Umkreis ~1,3 km. ~${populationEst.toLocaleString("de-DE")} Personen betroffen. Bitte Fall anlegen und Versorgung planen.`,
          severity: "crit",
          pos: sub.pos,
          scenarioId: `sc-${zoneId}`,
          zoneId,
        });
        get().logJournal(
          `Meldung eingegangen: ${sub.name} ausgefallen (~${populationEst.toLocaleString("de-DE")} Betroffene)`,
        );
        // swap in the real district boundary once reverse geocoding answers,
        // so the outage follows the actual Gebiet instead of a drawn shape
        if (get().online) {
          void fetchAreaPolygonAt(sub.pos).then((area) => {
            if (!area) return;
            set((s) => {
              if (!s.blackoutZones.some((z) => z.id === zoneId)) return s;
              const realName = `${area.name} — Netzausfall`;
              const realPop =
                area.population ?? estimatePopulation(area.polygon, s.city.density ?? 12000);
              return {
                blackoutZones: s.blackoutZones.map((z) =>
                  z.id === zoneId
                    ? { ...z, name: realName, polygon: area.polygon, populationEst: realPop }
                    : z,
                ),
                scenarios: s.scenarios.map((sc) =>
                  sc.id === `sc-${zoneId}` ? { ...sc, name: realName } : sc,
                ),
                alertFlash:
                  s.alertFlash && s.alertFlash.name === zoneName
                    ? { ...s.alertFlash, name: realName, polygon: area.polygon }
                    : s.alertFlash,
              };
            });
          });
        }
      },

      setSimSpeed: (n) => set({ simSpeed: Math.max(1, Math.min(8, Math.round(n))) }),
      toggleAnalysisHeatmap: () =>
        set((st) => ({ analysisHeatmap: !st.analysisHeatmap })),
      setAutoAssist: (v) => {
        set({ autoAssist: v });
        get().logJournal(v ? "Auto-Assist (KI) aktiviert" : "Auto-Assist (KI) deaktiviert — manuelle Führung");
      },
      setLiveCandidates: (c) => set({ liveCandidates: c }),

      fileReport: (r) =>
        set((st) => ({
          inbox: [
            { ...r, id: `rp-${Date.now()}-${Math.round(Math.random() * 999)}`, createdAt: Date.now() },
            ...st.inbox,
          ].slice(0, 20),
        })),

      createCase: (reportId) => {
        const report = get().inbox.find((r) => r.id === reportId);
        if (!report || report.caseId) return;
        const id = `case-${Date.now()}`;
        const c: IncidentCase = {
          id,
          title: report.title,
          status: "open",
          createdAt: Date.now(),
          reportId,
          scenarioId: report.scenarioId,
          zoneId: report.zoneId,
          steps: CASE_CHECKLIST.map((s) => ({ key: s.key, done: false })),
        };
        set((st) => ({
          cases: [c, ...st.cases],
          inbox: st.inbox.map((r) => (r.id === reportId ? { ...r, caseId: id } : r)),
          activeCaseId: id,
        }));
        if (report.pos) get().requestFlyTo(report.pos, 13);
        get().logJournal(`Fall angelegt: „${report.title}“`);

        // black spots mark THEMSELVES when a case opens: hospitals from
        // KRITIS immediately, care homes and stations from OSM async —
        // immobile people and stranded travellers must never depend on
        // someone remembering to click them
        get().suggestBlackSpots(id);
        const anchor = report.pos;
        if (anchor && get().online) {
          const zonePoly = get().blackoutZones.find((z) => z.id === report.zoneId)?.polygon;
          void fetchBlackSpotSites(anchor, 2500)
            .then((sites) => {
              let added = 0;
              set((s) => {
                const fresh = sites
                  .filter((x) =>
                    zonePoly ? pointInPolygon(x.pos, zonePoly) : distanceKm(x.pos, anchor) < 2,
                  )
                  .filter((x) => !s.blackSpots.some((b) => distanceKm(b.pos, x.pos) < 0.15))
                  .slice(0, 10)
                  .map((x, i) => ({
                    id: `bs-${Date.now()}-a${i}`,
                    name: x.name,
                    kind: x.kind,
                    pos: x.pos,
                  }));
                added = fresh.length;
                return fresh.length ? { blackSpots: [...s.blackSpots, ...fresh] } : s;
              });
              if (added > 0) {
                get().logJournal(
                  `Automatisch markiert: ${added} Black Spot(s) aus OSM (Heime, Kliniken, Bahnhöfe)`,
                );
              }
            })
            .catch(() => {});
        }
      },

      setActiveCase: (id) => set({ activeCaseId: id }),

      toggleCaseStep: (caseId, key) =>
        set((st) => ({
          cases: st.cases.map((c) =>
            c.id === caseId
              ? {
                  ...c,
                  steps: c.steps.map((s) =>
                    s.key === key
                      ? { ...s, done: !s.done, doneAt: !s.done ? Date.now() : undefined }
                      : s,
                  ),
                }
              : c,
          ),
        })),

      closeCase: (caseId) => {
        const c = get().cases.find((x) => x.id === caseId);
        if (!c) return;
        if (c.scenarioId) get().setScenarioActive(c.scenarioId, false);
        set((st) => ({
          cases: st.cases.map((x) =>
            x.id === caseId
              ? {
                  ...x,
                  status: "closed" as const,
                  steps: x.steps.map((s) => ({ ...s, done: true })),
                }
              : x,
          ),
          activeCaseId: st.activeCaseId === caseId ? null : st.activeCaseId,
        }));
        get().logJournal(`Fall „${c.title}“ geschlossen — Entwarnung`);
      },

      armBlackSpot: (kind) =>
        set({
          pendingBlackSpotKind: kind,
          mapMode: kind ? ("pick-blackspot" as const) : ("none" as const),
        }),

      addBlackSpot: (b) => {
        const KIND_NAME: Record<BlackSpotKind, string> = {
          "care-home": "Altersheim",
          hospital: "Krankenhaus",
          dialysis: "Dialysepraxis",
          station: "Bahnhof / U-Bahn",
          other: "Unterstützungsort",
        };
        set((st) => ({
          blackSpots: [
            ...st.blackSpots,
            {
              id: `bs-${Date.now()}-${Math.round(Math.random() * 999)}`,
              name: b.name?.trim() || KIND_NAME[b.kind],
              kind: b.kind,
              pos: b.pos,
            },
          ],
          mapMode: "none" as const,
          pendingBlackSpotKind: null,
        }));
        get().logJournal(`Black Spot markiert: ${b.name?.trim() || KIND_NAME[b.kind]}`);
      },

      removeBlackSpot: (id) =>
        set((st) => ({ blackSpots: st.blackSpots.filter((b) => b.id !== id) })),

      suggestBlackSpots: (caseId) => {
        const st = get();
        const c = st.cases.find((x) => x.id === caseId);
        const zone = st.blackoutZones.find((z) => z.id === c?.zoneId);
        if (!zone) return 0;
        const candidates = st.kritisSites.filter(
          (k) =>
            k.kind === "hospital" &&
            pointInPolygon(k.pos, zone.polygon) &&
            !st.blackSpots.some((b) => distanceKm(b.pos, k.pos) < 0.2),
        );
        if (candidates.length === 0) return 0;
        set((s) => ({
          blackSpots: [
            ...s.blackSpots,
            ...candidates.map((k, i) => ({
              id: `bs-${Date.now()}-${i}`,
              name: k.name,
              kind: "hospital" as const,
              pos: k.pos,
            })),
          ],
        }));
        get().logJournal(
          `KI-Vorschlag übernommen: ${candidates.length} Black Spot(s) aus KRITIS-Daten`,
        );
        return candidates.length;
      },

      placeHub: (pos) => {
        const st = get();
        const n = st.carePoints.filter((c) => c.isHub).length + 1;
        const id = get().addCarePoint({ name: `Care Hub ${n}`, pos, isHub: true });
        // the scenario whose zone contains the hub adopts it for cleanup
        const owner = st.scenarios.find(
          (sc) =>
            sc.active &&
            st.blackoutZones.some(
              (z) => sc.zoneIds.includes(z.id) && pointInPolygon(pos, z.polygon),
            ),
        );
        if (owner) {
          set((s) => ({
            scenarios: s.scenarios.map((sc) =>
              sc.id === owner.id ? { ...sc, carePointIds: [...sc.carePointIds, id] } : sc,
            ),
          }));
        }
        set({ mapMode: "none" });
      },

      suggestHubs: (caseId) => {
        const st = get();
        const c = st.cases.find((x) => x.id === caseId);
        const zone = st.blackoutZones.find((z) => z.id === c?.zoneId);
        if (!zone) return 0;
        const target = hubTargetFor(zone.populationEst);
        const existing = st.carePoints.filter(
          (x) => x.isHub && x.status !== "served" && pointInPolygon(x.pos, zone.polygon),
        );
        const missing = Math.max(0, target - existing.length);
        if (missing === 0) return 0;
        const ctr: LatLng = [
          zone.polygon.reduce((s, p) => s + p[0], 0) / zone.polygon.length,
          zone.polygon.reduce((s, p) => s + p[1], 0) / zone.polygon.length,
        ];
        const lats = zone.polygon.map((p) => p[0]);
        const lngs = zone.polygon.map((p) => p[1]);
        const used = existing.map((x) => x.pos);
        const stamp = Date.now();
        const props: SiteProposal[] = [];
        for (let i = 0; i < missing; i++) {
          const a = ((existing.length + i) / target) * 2 * Math.PI + Math.PI / 4;
          const preferred: LatLng = [
            ctr[0] + Math.sin(a) * (Math.max(...lats) - Math.min(...lats)) * 0.28,
            ctr[1] + Math.cos(a) * (Math.max(...lngs) - Math.min(...lngs)) * 0.28,
          ];
          const pos = strategicSpot(st, zone.polygon, preferred, [
            ...used,
            ...props.map((p) => p.pos),
          ]);
          props.push({
            id: `sp-hub-${stamp}-${i}`,
            kind: "hub" as const,
            pos,
            name: `Care Hub ${zone.name.split(" — ")[0]} ${existing.length + i + 1}`,
            reason: `KI-Entwurf: ~1 Hub je 10.000 Betroffene (${zone.populationEst.toLocaleString("de-DE")} im Gebiet) — bitte prüfen und freigeben.`,
          });
        }
        set((s) => ({ proposals: [...s.proposals, ...props] }));
        if (props[0]) get().requestFlyTo(props[0].pos, 13);
        return props.length;
      },

      dispatchBusesToCarePoint: (cpId) => {
        const st = get();
        const cp = st.carePoints.find((c) => c.id === cpId);
        if (!cp || cp.status === "served") return 0;
        const cap = cp.isHub ? 3 : 2;
        let slots = cap - cp.servedBy.length;
        if (slots <= 0) return 0;
        let sent = 0;
        // nearest capable fleet buses first (≤4 km)
        const fleet = st.buses
          .filter(
            (b) =>
              !b.headingToDepot &&
              !b.assignedCarePointId &&
              !b.roamZoneId &&
              (b.status === "standby" || b.status === "deployed") &&
              computeSupplyScore(b) >= MIN_DISPATCH_SCORE &&
              distanceKm(b.pos, cp.pos) < 4,
          )
          .sort((a, b) => distanceKm(a.pos, cp.pos) - distanceKm(b.pos, cp.pos))
          .slice(0, slots);
        for (const b of fleet) {
          set((s) => ({
            buses: s.buses.map((x) =>
              x.id === b.id
                ? { ...x, assignedCarePointId: cp.id, status: "enroute" as const, patrol: undefined }
                : x,
            ),
            carePoints: s.carePoints.map((c) =>
              c.id === cp.id ? { ...c, servedBy: [...c.servedBy, b.id] } : c,
            ),
            pendingPings: { ...s.pendingPings, [b.id]: { carePointId: cp.id, ts: Date.now() } },
            dispatchLog: [ev("assign", b.callsign, cp.name, cp.needScore), ...s.dispatchLog].slice(0, 12),
          }));
          sent++;
          slots--;
        }
        // shortfall: requisition the closest line buses (≤2.5 km)
        while (slots > 0) {
          const taken = get().requisitionedTripIds;
          const cand = get()
            .liveCandidates.filter(
              (x) => !taken.includes(x.tripId) && distanceKm(x.pos, cp.pos) < 2.5,
            )
            .sort((a, b) => distanceKm(a.pos, cp.pos) - distanceKm(b.pos, cp.pos))[0];
          if (!cand) break;
          get().requisitionLiveBus(cand.tripId, cand.name, cand.pos);
          const rq = get().buses.find((b) => b.sourceTripId === cand.tripId);
          if (rq) {
            set((s) => ({
              buses: s.buses.map((x) =>
                x.id === rq.id
                  ? { ...x, assignedCarePointId: cp.id, status: "enroute" as const }
                  : x,
              ),
              carePoints: s.carePoints.map((c) =>
                c.id === cp.id ? { ...c, servedBy: [...c.servedBy, rq.id] } : c,
              ),
            }));
            sent++;
          }
          slots--;
        }
        if (sent > 0) get().logJournal(`Leitstelle entsendet ${sent} Bus(se) → ${cp.name}`);
        return sent;
      },

      dispatchAllHubs: () => {
        const st = get();
        let total = 0;
        for (const cp of st.carePoints) {
          if (cp.status === "served") continue;
          total += get().dispatchBusesToCarePoint(cp.id);
        }
        return total;
      },

      startPatrol: (zoneId) => {
        const st = get();
        const zone = st.blackoutZones.find((z) => z.id === zoneId);
        if (!zone) return false;
        const zc: LatLng = [
          zone.polygon.reduce((s, p) => s + p[0], 0) / zone.polygon.length,
          zone.polygon.reduce((s, p) => s + p[1], 0) / zone.polygon.length,
        ];
        let recruit: Bus | undefined = st.buses
          .filter(
            (b) =>
              !b.headingToDepot &&
              !b.assignedCarePointId &&
              !b.roamZoneId &&
              !b.homeCarePointId &&
              (b.status === "standby" || b.status === "deployed") &&
              computeSupplyScore(b) >= MIN_DISPATCH_SCORE &&
              distanceKm(b.pos, zc) < 5,
          )
          .sort((x, y) => distanceKm(x.pos, zc) - distanceKm(y.pos, zc))[0];
        if (!recruit) {
          // no idle fleet bus: requisition the closest line bus
          const taken = st.requisitionedTripIds;
          const cand = st.liveCandidates
            .filter((x) => !taken.includes(x.tripId) && distanceKm(x.pos, zc) < 3)
            .sort((a, b) => distanceKm(a.pos, zc) - distanceKm(b.pos, zc))[0];
          if (!cand) return false;
          get().requisitionLiveBus(cand.tripId, cand.name, cand.pos);
          recruit = get().buses.find((b) => b.sourceTripId === cand.tripId);
          if (!recruit) return false;
        }
        const chosen = recruit;
        set((s) => ({
          buses: s.buses.map((b) =>
            b.id === chosen.id ? { ...b, roamZoneId: zoneId, status: "enroute" as const } : b,
          ),
          dispatchLog: [
            ev("assign", chosen.callsign, `Patrouille ${zone.name.split(" — ")[0]}`),
            ...s.dispatchLog,
          ].slice(0, 12),
        }));
        get().logJournal(`Leitstelle: ${chosen.callsign} patrouilliert „${zone.name.split(" — ")[0]}“`);
        return true;
      },

      sendCaseAlert: (caseId) => {
        const st = get();
        const c = st.cases.find((x) => x.id === caseId);
        if (!c) return;
        const zone = st.blackoutZones.find((z) => z.id === c.zoneId);
        const report = st.inbox.find((r) => r.id === c.reportId);
        get().addAlert({
          severity: "crit",
          title: c.title,
          message:
            report?.message ??
            "Bitte den nächstgelegenen Care Hub oder Leuchtturm aufsuchen. Care-Busse sind im Einsatz.",
          zone: zone?.name ?? st.city.name,
          audience: "all",
          area: zone ? { name: zone.name, polygon: zone.polygon } : undefined,
          channels: ["Cell Broadcast", "App-Push"],
        });
      },

      armScenario: (kind, custom) =>
        set({
          pendingScenarioKind: kind,
          pendingScenarioCustom: kind ? (custom ?? null) : null,
          mapMode: kind ? ("pick-scenario" as const) : ("none" as const),
        }),

      startScenario: (kind, pos) => {
        const st = get();
        const spec = SCENARIO_SPECS[kind];
        const scnId = `sc-${Date.now()}`;
        const zoneId = `bz-${Date.now()}`;
        const polygon = blobPolygon(pos, spec.radiusKm, scnId, spec.stretchLng);
        const density = st.city.density ?? 12000;
        const populationEst = estimatePopulation(polygon, density);
        const zoneName = `${spec.labelDe} — Einsatzgebiet`;
        const zone: BlackoutZone = {
          id: zoneId,
          name: zoneName,
          severity: spec.severity,
          polygon,
          populationEst,
          since: Date.now(),
        };

        // CENTRAL CARE HUBS spread across the footprint — 1-4 depending on
        // how many people are hit; each is a networked hub where 2-3 buses
        // cluster into a heated camp (the BBK "Katastrophenleuchtturm" idea
        // on wheels), so real infrastructure stands within minutes
        const rLat = spec.radiusKm / 111;
        const rLng =
          (spec.radiusKm / (111 * Math.cos((pos[0] * Math.PI) / 180))) * spec.stretchLng;
        // anchor points on real places — used ONLY to seat the synthetic
        // neighbourhood; the RESPONSE (hubs, buses) is the commander's job
        const hubTarget = hubTargetFor(populationEst);
        const usedSpots: LatLng[] = [];
        const anchorPts: LatLng[] = Array.from({ length: Math.max(2, hubTarget) }, (_, i) => {
          const a = (i / Math.max(2, hubTarget)) * 2 * Math.PI;
          const p = strategicSpot(
            st,
            polygon,
            [pos[0] + Math.cos(a) * rLat * 0.5, pos[1] + Math.sin(a) * rLng * 0.5] as LatLng,
            usedSpots,
          );
          usedSpots.push(p);
          return p;
        });

        // the neighbourhood itself: households inside the zone — demand
        // spawns FROM these homes, so requests always sit on real streets
        const simCitizens: Citizen[] = Array.from({ length: 12 }, (_, i) => {
          const base = anchorPts[i % anchorPts.length];
          const vuln = Math.random() < 0.25;
          const size = 1 + Math.floor(Math.random() * 4);
          return normalizeCitizenProfile({
            id: `hh-sim-${scnId}-${i}`,
            name: `Haushalt ${spec.labelDe} ${String(i + 1).padStart(2, "0")}`,
            pos: [
              base[0] + (Math.random() - 0.5) * 0.003,
              base[1] + (Math.random() - 0.5) * 0.005,
            ] as LatLng,
            household: householdFromSize(size, vuln),
            householdSize: size,
            contactPhone: "",
            disabilities: {
              enabled: Math.random() < 0.1,
              mobility: Math.random() < 0.06,
              sensory: Math.random() < 0.04,
              cognitive: Math.random() < 0.03,
              notes: "",
            },
            vulnerable: vuln,
            inventory: [],
            safeDays: Math.round(Math.random() * 50) / 10,
            assignedLighthouseId: null,
            checkedIn: false,
          });
        });

        // a grid attack also takes down the nearest intact substation
        const gridTarget =
          kind === "attack-grid"
            ? st.substations
                .filter((s) => !s.failed)
                .sort((a, b) => distanceKm(a.pos, pos) - distanceKm(b.pos, pos))[0]
            : undefined;

        // opening burst of citizen requests from inside the zone
        const burst = 3 + Math.floor(Math.random() * 3);
        const newDemand: DemandRequest[] = Array.from({ length: burst }, (_, i) => {
          const cat = spec.demandMix[Math.floor(Math.random() * spec.demandMix.length)];
          const home = simCitizens[Math.floor(Math.random() * simCitizens.length)];
          return {
            id: `dr-sim-${Date.now()}-${i}`,
            pos: [
              home.pos[0] + (Math.random() - 0.5) * 0.001,
              home.pos[1] + (Math.random() - 0.5) * 0.0016,
            ] as LatLng,
            category: cat,
            label: SIM_DEMAND_LABEL[cat],
            urgency: (Math.random() < spec.highUrgency
              ? "high"
              : Math.random() < 0.5
                ? "medium"
                : "low") as Urgency,
            citizenId: `sim-${scnId}-${i % 5}`,
            createdAt: Date.now(),
            resolved: false,
            count: 1,
          };
        });

        const scenario: Scenario = {
          id: scnId,
          kind,
          name: zoneName,
          active: true,
          pos,
          startedAt: Date.now(),
          zoneIds: [zoneId],
          carePointIds: [],
          substationIds: gridTarget ? [gridTarget.id] : [],
          lighthouseIds: [],
          frozen: null,
        };

        // NO automatic response: the incident happens, a report lands in
        // the command inbox — a HUMAN opens the case and plans hubs, buses
        // and warnings (with optional AI drafts at every step)
        set((s) => ({
          blackoutZones: [...s.blackoutZones, zone],
          citizens: [...s.citizens, ...simCitizens],
          demand: [...newDemand, ...s.demand],
          substations: gridTarget
            ? s.substations.map((x) => (x.id === gridTarget.id ? { ...x, failed: true } : x))
            : s.substations,
          scenarios: [...s.scenarios, scenario],
          mapMode: "none" as const,
          pendingScenarioKind: null,
          pendingScenarioCustom: null,
          flyTo: { pos, zoom: 13, nonce: Date.now() },
          alertFlash: { name: zoneName, polygon, nonce: Date.now() },
        }));
        const custom = st.pendingScenarioCustom;
        const ninaTitle = custom?.title?.trim() || spec.alertTitle;
        get().fileReport({
          title: ninaTitle,
          message:
            custom?.message?.trim() ||
            spec.alertMessage(populationEst.toLocaleString("de-DE")),
          severity: "crit",
          pos,
          scenarioId: scnId,
          zoneId,
        });
        get().logJournal(
          `NINA-Warnung eingegangen: ${ninaTitle} (~${populationEst.toLocaleString("de-DE")} Betroffene)`,
        );

        // name the area after the real district once reverse geocoding
        // answers; grid outages also snap to the real boundary
        if (get().online) {
          void fetchAreaPolygonAt(pos).then((area) => {
            if (!area) return;
            set((s) => {
              if (!s.blackoutZones.some((z) => z.id === zoneId)) return s;
              const realName = `${area.name} — ${spec.labelDe}`;
              const snap = kind === "blackout" || kind === "attack-grid";
              const realPop = snap
                ? (area.population ??
                  estimatePopulation(area.polygon, s.city.density ?? 12000))
                : populationEst;
              return {
                blackoutZones: s.blackoutZones.map((z) =>
                  z.id === zoneId
                    ? {
                        ...z,
                        name: realName,
                        polygon: snap ? area.polygon : z.polygon,
                        populationEst: realPop,
                      }
                    : z,
                ),
                scenarios: s.scenarios.map((sc) =>
                  sc.id === scnId ? { ...sc, name: realName } : sc,
                ),
              };
            });
          });
        }
      },

      setScenarioActive: (id, active) => {
        const sc = get().scenarios.find((x) => x.id === id);
        if (!sc || sc.active === active) return;

        if (!active) {
          // park every asset the scenario owns and release its buses
          set((st) => {
            const cpIds = new Set(sc.carePointIds);
            const frozen = {
              zones: st.blackoutZones.filter((z) => sc.zoneIds.includes(z.id)),
              carePoints: st.carePoints
                .filter((c) => cpIds.has(c.id))
                .map((c) => ({
                  ...c,
                  servedBy: [],
                  status: c.needScore > 0 ? ("open" as const) : ("served" as const),
                })),
              lighthouses: st.lighthouses.filter((l) => sc.lighthouseIds.includes(l.id)),
              citizens: st.citizens.filter((c) => c.id.startsWith(`hh-sim-${sc.id}-`)),
            };
            return {
              scenarios: st.scenarios.map((x) =>
                x.id === id ? { ...x, active: false, frozen } : x,
              ),
              blackoutZones: st.blackoutZones.filter((z) => !sc.zoneIds.includes(z.id)),
              carePoints: st.carePoints.filter((c) => !cpIds.has(c.id)),
              lighthouses: st.lighthouses.filter((l) => !sc.lighthouseIds.includes(l.id)),
              citizens: st.citizens.filter((c) => !c.id.startsWith(`hh-sim-${sc.id}-`)),
              substations: st.substations.map((s) =>
                sc.substationIds.includes(s.id) ? { ...s, failed: false } : s,
              ),
              demand: st.demand.filter((d) => !d.citizenId.startsWith(`sim-${sc.id}`)),
              buses: st.buses.map((b) => {
                const releaseCrew = b.assignedCarePointId && cpIds.has(b.assignedCarePointId);
                const releaseRoam = b.roamZoneId && sc.zoneIds.includes(b.roamZoneId);
                if (!releaseCrew && !releaseRoam) return b;
                return {
                  ...b,
                  assignedCarePointId: releaseCrew ? null : b.assignedCarePointId,
                  homeCarePointId: releaseCrew ? null : b.homeCarePointId,
                  roamZoneId: releaseRoam ? null : b.roamZoneId,
                  status:
                    b.status === "enroute" || b.status === "deployed"
                      ? ("standby" as const)
                      : b.status,
                };
              }),
              busRoutes: Object.fromEntries(
                Object.entries(st.busRoutes).filter(([busId]) => {
                  const cpId = st.buses.find((b) => b.id === busId)?.assignedCarePointId;
                  return !cpId || !cpIds.has(cpId);
                }),
              ),
              pendingPings: Object.fromEntries(
                Object.entries(st.pendingPings).filter(([, p]) => !cpIds.has(p.carePointId)),
              ),
              selection:
                st.selection?.kind === "carepoint" && cpIds.has(st.selection.id)
                  ? null
                  : st.selection,
            };
          });
          get().logJournal(`Szenario „${sc.name}“ deaktiviert — Gebiet entwarnt`);
        } else {
          set((st) => {
            const f = sc.frozen;
            return {
              scenarios: st.scenarios.map((x) =>
                x.id === id ? { ...x, active: true, frozen: null } : x,
              ),
              blackoutZones: f ? [...st.blackoutZones, ...f.zones] : st.blackoutZones,
              carePoints: f ? [...st.carePoints, ...f.carePoints] : st.carePoints,
              lighthouses: f ? [...st.lighthouses, ...f.lighthouses] : st.lighthouses,
              citizens: f?.citizens ? [...st.citizens, ...f.citizens] : st.citizens,
              substations: st.substations.map((s) =>
                sc.substationIds.includes(s.id) ? { ...s, failed: true } : s,
              ),
              flyTo: { pos: sc.pos, zoom: 13, nonce: Date.now() },
            };
          });
          get().logJournal(`Szenario „${sc.name}“ reaktiviert`);
        }
      },

      removeScenario: (id) => {
        const sc = get().scenarios.find((x) => x.id === id);
        if (!sc) return;
        if (sc.active) get().setScenarioActive(id, false);
        set((st) => ({ scenarios: st.scenarios.filter((x) => x.id !== id) }));
        get().logJournal(`Szenario „${sc.name}“ entfernt`);
      },

      tickScenarios: () => {
        const st = get();
        const active = st.scenarios.filter((s) => s.active);
        if (active.length === 0) return;
        for (const sc of active) {
          const zones = st.blackoutZones.filter((z) => sc.zoneIds.includes(z.id));
          if (zones.length === 0) continue;
          const zone = zones[Math.floor(Math.random() * zones.length)];
          const spec = SCENARIO_SPECS[sc.kind];

          // citizens keep asking for help while the crisis is on
          const openSim = st.demand
            .filter((d) => !d.resolved && d.citizenId.startsWith(`sim-${sc.id}`))
            .reduce((n, d) => n + (d.count ?? 1), 0);
          const zoneHomes = st.citizens.filter((c) => pointInPolygon(c.pos, zone.polygon));
          if (openSim < 14 && Math.random() < 0.18) {
            const cat = spec.demandMix[Math.floor(Math.random() * spec.demandMix.length)];
            const home = zoneHomes[Math.floor(Math.random() * zoneHomes.length)];
            get().addDemand({
              // requests come from real homes in the zone — on streets,
              // never in the middle of a lake
              pos: home
                ? [
                    home.pos[0] + (Math.random() - 0.5) * 0.0012,
                    home.pos[1] + (Math.random() - 0.5) * 0.002,
                  ]
                : towardCentroid(randomPointIn(zone.polygon), zone.polygon, 0.55),
              category: cat,
              label: SIM_DEMAND_LABEL[cat],
              urgency:
                Math.random() < spec.highUrgency
                  ? "high"
                  : Math.random() < 0.55
                    ? "medium"
                    : "low",
              citizenId: `sim-${sc.id}-${Math.floor(Math.random() * 5)}`,
            });
          }

          // (uncovered demand becomes a care point instantly in tickBuses
          // step 3.5 — the nearest bus is dispatched the same tick)

          // AUTO-ASSIST: guaranteed hub grid per zone — one added per tick
          // until the target stands (manual command places hubs itself)
          if (st.autoAssist) {
          const hubTarget = hubTargetFor(zone.populationEst);
          const hubsActive = st.carePoints.filter(
            (c) => c.isHub && c.status !== "served" && pointInPolygon(c.pos, zone.polygon),
          ).length;
          if (hubsActive < hubTarget) {
            const lats = zone.polygon.map((p) => p[0]);
            const lngs = zone.polygon.map((p) => p[1]);
            const ctr: LatLng = [
              (Math.min(...lats) + Math.max(...lats)) / 2,
              (Math.min(...lngs) + Math.max(...lngs)) / 2,
            ];
            const a = (hubsActive / hubTarget) * 2 * Math.PI + Math.PI / 4;
            const preferred: LatLng = [
              ctr[0] + Math.sin(a) * (Math.max(...lats) - Math.min(...lats)) * 0.28,
              ctr[1] + Math.cos(a) * (Math.max(...lngs) - Math.min(...lngs)) * 0.28,
            ];
            // strategic: nearest real site (reserve school, lighthouse,
            // clinic …) to the desired spread position — always on land
            const hubPos = strategicSpot(
              st,
              zone.polygon,
              preferred,
              st.carePoints.filter((c) => c.isHub && c.status !== "served").map((c) => c.pos),
            );
            const need = Math.max(
              200,
              Math.round((zone.populationEst * 0.015) / hubTarget / 10) * 10,
            );
            const hub: CarePoint = {
              id: `cp-hub-${Date.now()}-${Math.round(Math.random() * 9999)}`,
              name: `Care Hub ${zone.name.split(" — ")[0]} ${hubsActive + 1}`,
              pos: hubPos,
              status: "open" as const,
              needScore: need,
              needTotal: need,
              createdBy: "ai" as const,
              servedBy: [],
              isHub: true,
              createdAt: Date.now(),
            };
            set((s) => ({
              carePoints: [...s.carePoints, hub],
              scenarios: s.scenarios.map((x) =>
                x.id === sc.id ? { ...x, carePointIds: [...x.carePointIds, hub.id] } : x,
              ),
            }));
            get().logJournal(`KI errichtet ${hub.name} — Busse sammeln sich zum Wärme-Hub`);
          }
          } // end auto-assist hub guarantee

          // patrol sweeps: 2-4 buses per zone (by size) constantly drive
          // from one open request to the next — the moving layer between
          // the standing hubs (AUTO-ASSIST; manual command uses startPatrol)
          if (st.autoAssist) {
            const roamTarget = Math.min(4, Math.max(2, Math.round(zone.populationEst / 35000)));
            const roaming = st.buses.filter((b) => b.roamZoneId === zone.id).length;
            if (roaming < roamTarget) {
              const zc: LatLng = [
                zone.polygon.reduce((s2, p) => s2 + p[0], 0) / zone.polygon.length,
                zone.polygon.reduce((s2, p) => s2 + p[1], 0) / zone.polygon.length,
              ];
              const recruit = st.buses
                .filter(
                  (b) =>
                    !b.headingToDepot &&
                    !b.assignedCarePointId &&
                    !b.roamZoneId &&
                    !b.homeCarePointId &&
                    !b.patrol &&
                    (b.status === "standby" || b.status === "deployed") &&
                    computeSupplyScore(b) >= MIN_DISPATCH_SCORE &&
                    distanceKm(b.pos, zc) < 4,
                )
                .sort((x, y) => distanceKm(x.pos, zc) - distanceKm(y.pos, zc))[0];
              if (recruit) {
                set((s) => ({
                  buses: s.buses.map((b) =>
                    b.id === recruit.id
                      ? { ...b, roamZoneId: zone.id, status: "enroute" as const }
                      : b,
                  ),
                  dispatchLog: [
                    ev("assign", recruit.callsign, `Patrouille ${zone.name.split(" — ")[0]}`),
                    ...s.dispatchLog,
                  ].slice(0, 12),
                }));
              }
            }
          }

          // people keep arriving at the standing hubs — need trickles back
          // in, so the stationed crews always have someone to care for
          if (Math.random() < 0.3) {
            const lull = st.carePoints.filter(
              (c) =>
                sc.carePointIds.includes(c.id) &&
                c.isHub &&
                c.status !== "served" &&
                c.servedBy.length > 0 &&
                c.needScore < c.needTotal * 0.25,
            );
            if (lull.length > 0) {
              const pick = lull[Math.floor(Math.random() * lull.length)];
              const inflow = 20 + Math.floor(Math.random() * 50);
              set((s) => ({
                carePoints: s.carePoints.map((c) =>
                  c.id === pick.id
                    ? {
                        ...c,
                        needScore: Math.min(c.needTotal, c.needScore + inflow),
                        status: c.status === "open" ? c.status : ("being-served" as const),
                      }
                    : c,
                ),
              }));
            }
          }

          // while the crisis is on, served care points fill up again after a
          // quiet phase — the bus network keeps cycling instead of going idle
          if (Math.random() < 0.015) {
            const served = st.carePoints.filter(
              (c) => sc.carePointIds.includes(c.id) && c.status === "served",
            );
            if (served.length > 0) {
              const pick = served[Math.floor(Math.random() * served.length)];
              const need = Math.max(
                80,
                Math.round((pick.needTotal * (0.4 + Math.random() * 0.4)) / 10) * 10,
              );
              set((s) => ({
                carePoints: s.carePoints.map((c) =>
                  c.id === pick.id
                    ? {
                        ...c,
                        status: "open" as const,
                        needScore: need,
                        needTotal: need,
                        servedBy: [],
                      }
                    : c,
                ),
              }));
            }
          }

          // neighbours volunteer their homes as care spaces, sharing supplies
          if (sc.lighthouseIds.length < 3 && Math.random() < 0.018) {
            const v =
              VOLUNTEER_SPACES[
                (sc.lighthouseIds.length + (hashSeed(sc.id) % VOLUNTEER_SPACES.length)) %
                  VOLUNTEER_SPACES.length
              ];
            const volunteerHome = zoneHomes[Math.floor(Math.random() * zoneHomes.length)];
            const lhId = get().addLighthouse({
              name: v.name,
              type: "citizen",
              // volunteers open THEIR OWN homes — a real address, not a
              // random splash on the map
              pos: volunteerHome ? volunteerHome.pos : randomPointIn(zone.polygon),
              status: "ok",
              services: v.services,
              occupancy: 2 + Math.floor(Math.random() * 5),
              capacity: 12 + Math.floor(Math.random() * 10),
              note: v.note,
              accessible: Math.random() < 0.5,
              languages: ["DE"],
            });
            set((s) => ({
              scenarios: s.scenarios.map((x) =>
                x.id === sc.id ? { ...x, lighthouseIds: [...x.lighthouseIds, lhId] } : x,
              ),
            }));
            get().logJournal(
              `Freiwillige öffnen „${v.name}“ (${zone.name.split(" — ")[0]}) und teilen ihre Vorräte`,
            );
          }

          // shelters inside the crisis area slowly fill up
          if (Math.random() < 0.15) {
            set((s) => {
              const inside = s.lighthouses.filter(
                (l) => l.occupancy < l.capacity && pointInPolygon(l.pos, zone.polygon),
              );
              if (inside.length === 0) return s;
              const pick = inside[Math.floor(Math.random() * inside.length)];
              return {
                lighthouses: s.lighthouses.map((l) =>
                  l.id === pick.id
                    ? {
                        ...l,
                        occupancy: Math.min(
                          l.capacity,
                          l.occupancy + 1 + Math.floor(Math.random() * 2),
                        ),
                        status:
                          l.occupancy + 2 >= l.capacity ? ("warn" as const) : l.status,
                      }
                    : l,
                ),
              };
            });
          }
        }
      },

      requisitionLiveBus: (tripId, lineName, pos) => {
        const isNew = !get().requisitionedTripIds.includes(tripId);
        set((st) => {
          if (st.requisitionedTripIds.includes(tripId)) return st;
          const callsign = lineCallsign(lineName, st.buses);
          const bus: Bus = {
            // ms timestamp alone collides when several buses are
            // requisitioned in one dispatcher pass
            id: `bus-rq-${Date.now()}-${Math.round(Math.random() * 9999)}`,
            callsign,
            pos,
            status: "standby",
            capacity: 40 + Math.round(Math.random() * 20),
            occupancy: 0,
            fuelPct: 55 + Math.round(Math.random() * 40),
            cabinTempC: 18,
            heating: true,
            chargingPorts: { total: 12, inUse: 0 },
            connectivity: { starlink: false, wifiClients: 0, meshLinked: true },
            loadout: requisitionLoadout(),
            assignedZone: null,
            assignedLighthouseId: null,
            heading: 0,
            assignedCarePointId: null,
            sourceTripId: tripId,
          };
          return {
            buses: [...st.buses, bus],
            requisitionedTripIds: [...st.requisitionedTripIds, tripId],
            dispatchLog: [ev("requisition", callsign, lineName), ...st.dispatchLog].slice(0, 12),
          };
        });
        if (isNew) get().logJournal(`Linienbus ${lineName} als Care-Bus requiriert`);
      },

      setCommandMenu: (pos) => set({ commandMenuPos: pos }),

      callBusCompany: (opts) => {
        const st = get();
        const want = opts.busCount ?? (opts.purpose === "rescue" ? 2 : 1);
        let requisitioned = 0;

        for (let i = 0; i < want; i++) {
          const taken = get().requisitionedTripIds;
          const cand = get()
            .liveCandidates.filter(
              (x) => !taken.includes(x.tripId) && distanceKm(x.pos, opts.pos) < 4,
            )
            .sort((a, b) => distanceKm(a.pos, opts.pos) - distanceKm(b.pos, opts.pos))[0];
          if (!cand) break;
          get().requisitionLiveBus(cand.tripId, cand.name, cand.pos);
          requisitioned++;
        }

        if (opts.purpose === "rescue") {
          const localNeed = Math.max(40, Math.round(demandWeightAt(opts.pos, st.demand) * 18));
          const n = st.carePoints.filter((c) => c.status !== "served").length + 1;
          const cpId = get().addCarePoint({
            name: `Rescue ${n}`,
            pos: opts.pos,
            isHub: localNeed >= 120,
            needScore: localNeed,
          });
          get().dispatchBusesToCarePoint(cpId);
          get().logJournal(
            `Betriebshof: ${requisitioned} Busse für Rettung angefordert (Bedarf ~${localNeed})`,
          );
          get().addAlert({
            severity: "warn",
            title: "Rescue dispatch ordered",
            message: `${requisitioned} line bus(es) requisitioned. Care hub opening at hotspot.`,
            zone: "field",
            audience: ["government", "citizen"],
          });
        } else {
          const target = [...st.carePoints]
            .filter((c) => c.status !== "served")
            .sort((a, b) => distanceKm(a.pos, opts.pos) - distanceKm(b.pos, opts.pos))[0];
          if (target) {
            get().dispatchBusesToCarePoint(target.id);
          } else {
            const cpId = get().addCarePoint({
              name: "Supply run",
              pos: opts.pos,
              isHub: false,
              needScore: 30,
            });
            get().dispatchBusesToCarePoint(cpId);
          }
          get().logJournal(`Betriebshof: ${requisitioned} Busse für Nachschub angefordert`);
          get().addAlert({
            severity: "info",
            title: "Supply dispatch ordered",
            message: `${requisitioned} line bus(es) requested for resupply.`,
            zone: "field",
            audience: ["government"],
          });
        }

        set({ commandMenuPos: null });
        return requisitioned;
      },

      autoRequisitionCheck: (candidates) => {
        const st = get();
        if (!st.autoAssist) return; // manual command: humans requisition
        // every hub keeps a STATIONARY crew of 3 (normal points 2) —
        // requisition until every slot is filled, always with the closest
        // line bus from the incident area itself (≤2.5 km sweep), never
        // one from across the city: closer = there sooner
        const understaffed = st.carePoints.filter(
          (c) => c.status !== "served" && c.servedBy.length < (c.isHub ? 3 : 2),
        );
        if (understaffed.length === 0 || st.requisitionedTripIds.length >= 60) return;
        const priorities = computeZonePriorities({ ...st, citizens: st.citizens });
        const ordered = [...understaffed].sort(
          (a, b) =>
            priorityAt(b.pos, priorities, st.blackoutZones) -
              priorityAt(a.pos, priorities, st.blackoutZones) ||
            b.needScore - a.needScore,
        );
        let passes = 12;
        for (const cp of ordered) {
          if (passes <= 0) break;
          // idle fleet buses right next to the point take a slot in this
          // tick's assignment anyway — don't over-requisition for them
          const nearIdle = st.buses.filter(
            (b) =>
              !b.headingToDepot &&
              !b.assignedCarePointId &&
              !b.roamZoneId &&
              (b.status === "standby" || b.status === "deployed") &&
              computeSupplyScore(b) >= MIN_DISPATCH_SCORE &&
              distanceKm(b.pos, cp.pos) < 1.0,
          ).length;
          let slots = (cp.isHub ? 3 : 2) - cp.servedBy.length - nearIdle;
          while (slots > 0 && passes > 0) {
            const taken = get().requisitionedTripIds;
            const cand = candidates
              .filter((c) => !taken.includes(c.tripId) && distanceKm(c.pos, cp.pos) < 2.5)
              .sort((a, b) => distanceKm(a.pos, cp.pos) - distanceKm(b.pos, cp.pos))[0];
            if (!cand) break;
            get().requisitionLiveBus(cand.tripId, cand.name, cand.pos);
            slots--;
            passes--;
          }
        }
      },

      applyIngestEvents: (events) => {
        const SEVERITIES = ["ok", "warn", "crit", "info"] as const;
        const URGENCIES = ["low", "medium", "high"] as const;
        const CATEGORIES: SupplyCategory[] = [
          "water", "food", "medical", "power", "warmth", "light", "hygiene", "comms", "other",
        ];
        for (const ev of events) {
          const p = ev.payload;
          if (ev.type === "substation-failure") {
            const name = String(p.name ?? "").toLowerCase();
            const sub = get().substations.find(
              (s) => !s.failed && name && s.name.toLowerCase().includes(name),
            );
            if (sub) get().simulateSubstationFailure(sub.id);
          } else if (ev.type === "alert") {
            const sev = SEVERITIES.find((x) => x === p.severity) ?? "warn";
            get().addAlert({
              severity: sev,
              title: String(p.title ?? "Externe Meldung"),
              message: String(p.message ?? ""),
              zone: String(p.zone ?? "Extern"),
              audience: "all",
            });
          } else if (ev.type === "shelter-occupancy") {
            const name = String(p.name ?? "").toLowerCase();
            const occ = Number(p.occupancy);
            if (!name || !Number.isFinite(occ)) continue;
            set((st) => ({
              lighthouses: st.lighthouses.map((l) =>
                l.name.toLowerCase().includes(name)
                  ? {
                      ...l,
                      occupancy: Math.max(0, Math.min(l.capacity, Math.round(occ))),
                      status: occ >= l.capacity * 0.9 ? ("warn" as const) : l.status,
                    }
                  : l,
              ),
            }));
          } else if (ev.type === "demand") {
            const lat = Number(p.lat);
            const lng = Number(p.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
            get().addDemand({
              pos: [lat, lng],
              category: CATEGORIES.find((x) => x === p.category) ?? "other",
              label: String(p.label ?? "Externe Anfrage"),
              urgency: URGENCIES.find((x) => x === p.urgency) ?? "medium",
              // same spot aggregates into one growing marker instead of spam
              citizenId: `ext-${lat.toFixed(3)},${lng.toFixed(3)}`,
            });
          }
        }
      },

      acceptPing: (busId) =>
        set((st) => {
          if (!st.pendingPings[busId]) return st;
          const next = { ...st.pendingPings };
          delete next[busId];
          return { pendingPings: next };
        }),

      clearAlertFlash: () => set({ alertFlash: null }),

      // ------------------------------------------------------------------
      // tick: movement + the Uber-style dispatcher (assign -> serve ->
      // refill -> redeploy). Runs hands-off every 2 s.
      // ------------------------------------------------------------------
      tickBuses: () =>
        set((st) => {
          const now = Date.now();
          const routes = { ...st.busRoutes };
          let routesChanged = false;
          const log: DispatchEvent[] = [];
          const pings = { ...st.pendingPings };
          let pingsChanged = false;

          // mutable working copies of the care points
          const cps = new Map(
            st.carePoints.map((c) => [c.id, { ...c, servedBy: [...c.servedBy] }]),
          );

          const dropRoute = (busId: string) => {
            if (routes[busId]) {
              delete routes[busId];
              routesChanged = true;
            }
          };
          // patrol check-ins at black spots this tick
          const bsVisits = new Map<string, number>();

          // ---- 1) movement + arrivals + refill completion ----
          let buses: Bus[] = st.buses.map((b) => {
            if (b.status === "refilling") {
              if (b.refillUntil && now >= b.refillUntil) {
                log.push(ev("refilled", b.callsign));
                return {
                  ...b,
                  status: "standby" as const,
                  loadout: freshLoadout(),
                  fuelPct: 100,
                  refillUntil: undefined,
                };
              }
              return b;
            }

            // patrol whose zone was switched off: back to the pool
            if (b.roamZoneId && !st.blackoutZones.some((z) => z.id === b.roamZoneId)) {
              dropRoute(b.id);
              return { ...b, roamZoneId: null, status: "standby" as const };
            }

            if (b.status !== "enroute") return b;

            const target = resolveBusTarget(b, st);
            if (!target) return b;

            // arrived?
            const distToTarget = Math.hypot(target.pos[0] - b.pos[0], target.pos[1] - b.pos[1]);
            if (distToTarget < ARRIVE_EPS) {
              dropRoute(b.id);
              if (b.headingToDepot) {
                return {
                  ...b,
                  pos: target.pos,
                  status: "refilling" as const,
                  headingToDepot: false,
                  refillUntil: now + REFILL_MS,
                };
              }
              if (b.assignedCarePointId) {
                const cpx = cps.get(b.assignedCarePointId);
                if (cpx && cpx.status === "open") cpx.status = "being-served";
                log.push(ev("arrive", b.callsign, cpx?.name));
                // park in a ring AROUND the hub — the house marker stays
                // visible instead of being buried under three bus icons
                const idx = Math.max(0, cpx ? cpx.servedBy.indexOf(b.id) : 0);
                const a = (idx / 3) * 2 * Math.PI + Math.PI / 6;
                const parked: LatLng = cpx
                  ? [cpx.pos[0] + Math.sin(a) * 0.0011, cpx.pos[1] + Math.cos(a) * 0.0011 * 1.6]
                  : target.pos;
                return { ...b, pos: parked, status: "deployed" as const };
              }
              // patrol sweep: pause at the request, hand out supplies
              // (drive-by resolution), then head for the next one
              if (b.roamZoneId) {
                // reached a black spot: log the check-in, care for the
                // immobile residents, then continue the round
                if (target.id.startsWith("roam-bs-")) {
                  bsVisits.set(target.id.slice(8), now);
                }
                return { ...b, pos: target.pos };
              }
              // patrol buses keep driving: head for the next stop in the cycle
              if (b.patrol && b.patrol.length > 1) {
                const i = b.patrol.indexOf(b.assignedLighthouseId ?? "");
                const next = b.patrol[(i + 1) % b.patrol.length];
                return { ...b, pos: target.pos, assignedLighthouseId: next };
              }
              return { ...b, status: "deployed" as const, pos: target.pos, occupancy: 0 };
            }

            // depot legs run at double speed: resupply logistics must not
            // eat into time actually spent helping people
            const step = b.headingToDepot ? STEP * 2 : STEP;
            const route = routes[b.id];
            if (route && route.targetId === target.id) {
              // follow the street polyline at constant step
              let [lat, lng] = b.pos;
              let budget = step;
              let idx = route.idx;
              while (budget > 0 && idx < route.points.length) {
                const [wLat, wLng] = route.points[idx];
                const d = Math.hypot(wLat - lat, wLng - lng);
                if (d <= budget) {
                  lat = wLat;
                  lng = wLng;
                  budget -= d;
                  idx += 1;
                } else {
                  lat += ((wLat - lat) / d) * budget;
                  lng += ((wLng - lng) / d) * budget;
                  budget = 0;
                }
              }
              if (idx !== route.idx) {
                routes[b.id] = { ...route, idx };
                routesChanged = true;
              }
              const next = idx < route.points.length ? route.points[idx] : target.pos;
              const heading = (Math.atan2(next[1] - lng, next[0] - lat) * 180) / Math.PI;
              return { ...b, pos: [lat, lng] as LatLng, heading };
            }

            // fallback: straight line toward target (no route available)
            const dLat = target.pos[0] - b.pos[0];
            const dLng = target.pos[1] - b.pos[1];
            const dist = Math.hypot(dLat, dLng);
            const heading = (Math.atan2(dLng, dLat) * 180) / Math.PI;
            return {
              ...b,
              pos: [b.pos[0] + (dLat / dist) * step, b.pos[1] + (dLng / dist) * step] as LatLng,
              heading,
            };
          });

          // ---- 2) serving: drain supplies, meet the need ----
          buses = buses.map((b) => {
            if (b.status !== "deployed" || !b.assignedCarePointId) return b;
            const cpx = cps.get(b.assignedCarePointId);
            if (!cpx || cpx.status === "served") return b;
            // stationed crew with an empty queue: stay posted, save supplies
            if (cpx.needScore <= 0) return b;
            const loadout = b.loadout.map((it) => ({
              ...it,
              quantity: Math.max(
                0,
                it.quantity - Math.max(1, Math.round(it.quantity * DRAIN_PCT_PER_TICK)),
              ),
            }));
            cpx.needScore = Math.max(0, cpx.needScore - SERVE_NEED_PER_TICK);
            if (cpx.needScore <= 0) {
              if (cpx.isHub) {
                // hubs are STANDING infrastructure: the crew never leaves,
                // new arrivals trickle in via the scenario tick
                cpx.status = "being-served";
              } else {
                cpx.status = "served";
                log.push(ev("served", b.callsign, cpx.name));
              }
            }
            return { ...b, loadout };
          });

          // ---- 3) release finished buses; deplete -> depot run ----
          buses = buses.map((b) => {
            if (b.assignedCarePointId) {
              const cpx = cps.get(b.assignedCarePointId);
              // manual override (driver set standby/resupply/offline): release the mission
              if (b.status !== "enroute" && b.status !== "deployed") {
                if (cpx) {
                  cpx.servedBy = cpx.servedBy.filter((x) => x !== b.id);
                  if (cpx.servedBy.length === 0 && cpx.status === "being-served") {
                    cpx.status = "open";
                  }
                }
                dropRoute(b.id);
                if (pings[b.id]) {
                  delete pings[b.id];
                  pingsChanged = true;
                }
                return { ...b, assignedCarePointId: null };
              }
              if (!cpx || cpx.status === "served") {
                if (cpx) cpx.servedBy = cpx.servedBy.filter((x) => x !== b.id);
                dropRoute(b.id);
                if (pings[b.id]) {
                  delete pings[b.id];
                  pingsChanged = true;
                }
                return { ...b, assignedCarePointId: null, status: "standby" as const };
              }
              if (needsDepotRun(b)) {
                cpx.servedBy = cpx.servedBy.filter((x) => x !== b.id);
                if (cpx.servedBy.length === 0 && cpx.status === "being-served") {
                  cpx.status = "open";
                }
                dropRoute(b.id);
                if (pings[b.id]) {
                  delete pings[b.id];
                  pingsChanged = true;
                }
                log.push(ev("to-depot", b.callsign, st.depot.name));
                return {
                  ...b,
                  assignedCarePointId: null,
                  // hub crews come BACK after refilling — the camp stays manned
                  homeCarePointId: cpx.isHub ? cpx.id : null,
                  headingToDepot: true,
                  status: "enroute" as const,
                };
              }
              return b;
            }
            // "needs resupply" buses head to the depot automatically
            if (b.status === "resupply" && !b.headingToDepot) {
              log.push(ev("to-depot", b.callsign, st.depot.name));
              return { ...b, headingToDepot: true, status: "enroute" as const };
            }
            // idle buses too depleted to take a mission refill proactively —
            // otherwise they'd idle forever between "dispatchable" (>= 3)
            // and "empty" (<= 1)
            if (
              (b.status === "standby" || b.status === "deployed") &&
              !b.headingToDepot &&
              !b.patrol &&
              computeSupplyScore(b) < MIN_DISPATCH_SCORE
            ) {
              log.push(ev("to-depot", b.callsign, st.depot.name));
              return { ...b, headingToDepot: true, status: "enroute" as const };
            }
            return b;
          });

          // (NO per-demand micro care points: the task model is HUBS —
          // few central, staffed sites; open requests are served by hub
          // crews, drive-bys and people walking in, and stay visible on
          // their own demand layer until then)

          // ---- 4) assignment: nearest capable bus per open care point ----
          // patrol buses are supply buses too: an open care point outranks
          // the routine lighthouse round (patrol is dropped on assignment)
          const available = (b: Bus) =>
            !b.headingToDepot &&
            !b.assignedCarePointId &&
            !b.roamZoneId && // patrols stay patrols
            (b.status === "standby" ||
              b.status === "deployed" ||
              (!!b.patrol && b.status === "enroute")) &&
            computeSupplyScore(b) >= MIN_DISPATCH_SCORE;

          const taken = new Set<string>();

          // homecoming first: a stationed crew returns to ITS hub after the
          // depot run — never re-dispatched across the city
          buses = buses.map((b) => {
            if (
              !b.homeCarePointId ||
              b.assignedCarePointId ||
              b.headingToDepot ||
              b.status !== "standby"
            )
              return b;
            const home = cps.get(b.homeCarePointId);
            if (!home || home.status === "served" || home.servedBy.length >= 3) {
              return { ...b, homeCarePointId: null };
            }
            home.servedBy.push(b.id);
            taken.add(b.id);
            pings[b.id] = { carePointId: home.id, ts: now };
            pingsChanged = true;
            log.push(ev("assign", b.callsign, home.name, home.needScore));
            return { ...b, assignedCarePointId: home.id, status: "enroute" as const };
          });

          // AUTO-ASSIST ONLY: the machine may fill crews on its own when the
          // commander has switched assistance on — default is manual dispatch
          if (st.autoAssist) {
          // worst-hit zones first: every care point inherits the priority
          // score of the blackout zone it sits in, need breaks ties
          const priorities = computeZonePriorities({ ...st, citizens: st.citizens });
          const cpPrio = new Map(
            [...cps.values()].map((c) => [c.id, priorityAt(c.pos, priorities, st.blackoutZones)]),
          );
          const openCps = [...cps.values()]
            .filter((c) => c.status !== "served")
            .sort(
              (a, b) =>
                (cpPrio.get(b.id) ?? 0) - (cpPrio.get(a.id) ?? 0) || b.needScore - a.needScore,
            );

          // round 1: one bus per open point (breadth first), round 2: top up —
          // hubs to 3, normal points to 2, so no capable bus stands around
          // while a care point still has unmet need
          for (const round of [1, 2] as const) {
            for (const cpx of openCps) {
              const cap = round === 1 ? Math.min(1, cpx.isHub ? 3 : 1) : cpx.isHub ? 3 : 2;
              // LOCAL response first: a fresh point waits for a bus from the
              // neighbourhood (line buses next to it get requisitioned within
              // seconds) — never pull a bus across the whole city; roads are
              // jammed in a disaster, distant units are not an option
              const maxDistKm = now - cpx.createdAt < 30_000 ? 2.5 : 4;
              while (cpx.servedBy.length < cap) {
                let best: Bus | null = null;
                let bestScore = Infinity;
                for (const b of buses) {
                  if (taken.has(b.id) || !available(b)) continue;
                  const dist = distanceKm(b.pos, cpx.pos);
                  if (dist > maxDistKm) continue;
                  const score = dist - computeSupplyScore(b) * 0.35;
                  if (score < bestScore) {
                    bestScore = score;
                    best = b;
                  }
                }
                if (!best) break;
                const chosen = best;
                taken.add(chosen.id);
                cpx.servedBy.push(chosen.id);
                buses = buses.map((b) =>
                  b.id === chosen.id
                    ? {
                        ...b,
                        assignedCarePointId: cpx.id,
                        status: "enroute" as const,
                        patrol: undefined,
                      }
                    : b,
                );
                pings[chosen.id] = { carePointId: cpx.id, ts: now };
                pingsChanged = true;
                log.push(ev("assign", chosen.callsign, cpx.name, cpx.needScore));
              }
            }
          }
          } // end auto-assist gate

          // ---- 5) AI context hints referencing real KRITIS sites ----
          for (const b of buses) {
            if (b.fuelPct < 25 && b.status !== "refilling" && !fuelHinted.has(b.id)) {
              const fuel = st.kritisSites
                .filter((k) => k.kind === "fuel")
                .sort((x, y) => distanceKm(x.pos, b.pos) - distanceKm(y.pos, b.pos))[0];
              if (fuel) {
                fuelHinted.add(b.id);
                log.push(ev("fuel-hint", b.callsign, fuel.name));
              }
            }
            if (b.fuelPct > 60) fuelHinted.delete(b.id); // refuelled -> re-arm
          }
          const openMedical = st.demand
            .filter((d) => !d.resolved && d.category === "medical")
            .reduce((n, d) => n + (d.count ?? 1), 0);
          if (openMedical >= 2 && now - lastMedHintTs > 180_000) {
            const anchor = st.demand.find((d) => !d.resolved && d.category === "medical");
            const hospital = anchor
              ? st.kritisSites
                  .filter((k) => k.kind === "hospital")
                  .sort(
                    (x, y) => distanceKm(x.pos, anchor.pos) - distanceKm(y.pos, anchor.pos),
                  )[0]
              : undefined;
            if (hospital) {
              lastMedHintTs = now;
              log.push(ev("med-hint", "KI", hospital.name, openMedical));
            }
          }

          // ---- 6) people actually get helped: ANY supply bus near an open
          // request shrinks it — deployed buses fastest, but a bus driving
          // past a demand spot hands out supplies too (drive-by drops) ----
          let demand = st.demand;
          let demandChanged = false;
          const shrink = (id: string) => {
            demandChanged = true;
            demand = demand.map((d) =>
              d.id === id
                ? (d.count ?? 1) > 1
                  ? { ...d, count: (d.count ?? 1) - 1 }
                  : { ...d, resolved: true }
                : d,
            );
          };
          // a bus has to actually BE there: serving buses clear their
          // surroundings, a passing bus only what's directly on its path —
          // demand never dissolves without a visible cause nearby
          for (const b of buses) {
            if (b.status === "offline" || b.status === "refilling") continue;
            const serving = b.status === "deployed" && !!b.assignedCarePointId;
            if (!serving && Math.random() > 0.5) continue;
            // hub crews run supply rounds into the surrounding blocks
            const radius = serving ? 1.2 : 0.25;
            const rounds = serving ? 3 : 1;
            for (let i = 0; i < rounds; i++) {
              const near = demand.find((d) => !d.resolved && distanceKm(d.pos, b.pos) < radius);
              if (!near) break;
              shrink(near.id);
            }
          }
          // people RIGHT NEXT to an open lighthouse walk over on their own
          // (slow trickle — not a magic city-wide vacuum)
          if (Math.random() < 0.12) {
            const walkIn = demand.find(
              (d) =>
                !d.resolved &&
                st.lighthouses.some(
                  (l) => l.status !== "crit" && distanceKm(l.pos, d.pos) < 0.35,
                ),
            );
            if (walkIn) shrink(walkIn.id);
          }
          // …and to a staffed care hub nearby
          if (Math.random() < 0.25) {
            const staffed = [...cps.values()].filter((c) => c.servedBy.length > 0);
            const hubWalk = demand.find(
              (d) =>
                !d.resolved && staffed.some((c) => distanceKm(c.pos, d.pos) < 0.6),
            );
            if (hubWalk) shrink(hubWalk.id);
          }

          // ---- commit ----
          const carePoints = st.carePoints.map((c) => cps.get(c.id) ?? c);
          const patch: Partial<AppState> = { buses, carePoints };
          if (demandChanged) patch.demand = demand;
          if (bsVisits.size > 0) {
            patch.blackSpots = st.blackSpots.map((s) =>
              bsVisits.has(s.id) ? { ...s, lastVisit: bsVisits.get(s.id) } : s,
            );
          }
          if (routesChanged) patch.busRoutes = routes;
          if (pingsChanged) patch.pendingPings = pings;
          if (log.length > 0) patch.dispatchLog = [...log.reverse(), ...st.dispatchLog].slice(0, 12);
          return patch;
        }),

      addAlert: (a) => {
        set((st) => ({
          alerts: [{ ...a, id: `al-${Date.now()}`, createdAt: Date.now() }, ...st.alerts],
          ...(a.area
            ? { alertFlash: { name: a.area.name, polygon: a.area.polygon, nonce: Date.now() } }
            : {}),
        }));
        get().logJournal(
          `Warnung „${a.title}“ (${a.zone}) ausgespielt${
            a.channels?.length ? ` via ${a.channels.join(", ")}` : ""
          }`,
        );
      },

      addLighthouse: (lh) => {
        const id = `lh-${Date.now()}`;
        set((st) => ({ lighthouses: [...st.lighthouses, { ...lh, id }] }));
        return id;
      },

      addDemand: (d) =>
        set((st) => {
          const citizen = st.citizens.find((c) => c.id === d.citizenId);
          const urgency = citizen
            ? bumpUrgencyForVulnerability(d.urgency, vulnerabilityScore(citizen))
            : d.urgency;
          const req = { ...d, urgency };
          // repeated taps aggregate into ONE growing request instead of
          // stacking markers on the map
          const existing = st.demand.find(
            (x) => !x.resolved && x.citizenId === req.citizenId && x.category === req.category,
          );
          if (existing) {
            return {
              demand: st.demand.map((x) =>
                x.id === existing.id
                  ? {
                      ...x,
                      count: (x.count ?? 1) + 1,
                      createdAt: Date.now(),
                      urgency:
                        URGENCY_RANK[req.urgency] > URGENCY_RANK[x.urgency] ? req.urgency : x.urgency,
                    }
                  : x,
              ),
            };
          }
          return {
            demand: [
              {
                ...req,
                id: `dr-${Date.now()}-${Math.round(Math.random() * 9999)}`,
                createdAt: Date.now(),
                resolved: false,
                count: 1,
              },
              ...st.demand,
            ],
          };
        }),

      resolveDemand: (id) =>
        set((st) => ({
          demand: st.demand.map((d) => (d.id === id ? { ...d, resolved: true } : d)),
        })),

      setCitizenInventory: (id, inventory, safeDays) =>
        set((st) => ({
          citizens: st.citizens.map((c) =>
            c.id === id ? { ...c, inventory, safeDays } : c,
          ),
        })),

      updateCitizen: (id, patch) =>
        set((st) => ({
          citizens: st.citizens.map((c) => {
            if (c.id !== id) return c;
            const base = normalizeCitizenProfile(c);
            const next: Citizen = { ...base, ...patch };
            if (patch.household) {
              next.household = { ...DEFAULT_HOUSEHOLD, ...base.household, ...patch.household };
              next.householdSize = householdHeadcount(next.household);
            }
            return normalizeCitizenProfile(next);
          }),
        })),

      applyDisabilityPass: (id, pass) =>
        set((st) => ({
          citizens: st.citizens.map((c) => {
            if (c.id !== id) return c;
            return normalizeCitizenProfile({
              ...c,
              disabilityVerification: {
                verified: true,
                passId: pass.passId,
                country: pass.country,
                issuer: pass.issuer,
                verifiedAt: pass.verifiedAt,
              },
              disabilities: entitlementsToDisabilityProfile(pass.entitlements),
            });
          }),
        })),

      revokeDisabilityPass: (id) =>
        set((st) => ({
          citizens: st.citizens.map((c) => {
            if (c.id !== id) return c;
            return normalizeCitizenProfile({
              ...c,
              disabilityVerification: { ...DEFAULT_DISABILITY_VERIFICATION },
              disabilities: { ...DEFAULT_DISABILITY },
            });
          }),
        })),

      logJournal: (text) =>
        set((st) => ({
          journal: [
            { id: `j-${Date.now()}-${Math.round(Math.random() * 999)}`, ts: Date.now(), text },
            ...st.journal,
          ].slice(0, 200),
        })),

      updateBus: (id, patch) =>
        set((st) => {
          const busRoutes =
            patch.status && patch.status !== "enroute"
              ? Object.fromEntries(Object.entries(st.busRoutes).filter(([k]) => k !== id))
              : st.busRoutes;
          return {
            buses: st.buses.map((b) => (b.id === id ? { ...b, ...patch } : b)),
            busRoutes,
          };
        }),

      resetAll: () =>
        set({
          city: {
            name: "Berlin",
            center: [52.52, 13.405] as LatLng,
            zoom: 11,
            population: 3878000,
            areaKm2: 891,
            density: 12000,
          },
          depot: { name: HQ_DEPOT.name, pos: HQ_DEPOT.pos as LatLng },
          buses: seedBuses,
          lighthouses: seedLighthouses,
          citizens: seedCitizens.map((c) => normalizeCitizenProfile(c)),
          alerts: [],
          demand: [],
          blackoutZones: [],
          containers: seedContainers,
          carePoints: [],
          substations: seedSubstations,
          dispatchLog: [],
          requisitionedTripIds: [],
          reserveSites: BERLIN_RESERVE_SITES,
          kritisSites: BERLIN_KRITIS,
          journal: [],
          auditLog: [],
          commanderId: "cmd-demo",
          offlinePackReady: false,
          scenarios: scenariosFromZones(seedBlackoutZones, seedCarePoints),
          blackSpots: [],
          inbox: [],
          cases: [],
          activeCaseId: null,
          selection: null,
          layers: initialLayers,
          busRoutes: {},
          proposals: [],
          draftPolygon: [],
          guideRoute: null,
          pendingPings: {},
          alertFlash: null,
          flyTo: { pos: [52.52, 13.405], zoom: 11, nonce: Date.now() },
        }),
    }),
    {
      // v19: audit trail + offline regional packs
      name: "beacon-state-v24",
      version: 24,
      migrate: (persisted, version) => {
        const s = persisted as Record<string, unknown>;
        if (version < 18 && s.role === "driver") s.role = "citizen";
        if (version < 19) {
          if (!s.auditLog) s.auditLog = [];
          if (!s.commanderId) s.commanderId = "cmd-demo";
          if (s.offlinePackReady === undefined) s.offlinePackReady = false;
        }
        if (version < 20) {
          if (s.commanderSession === undefined) s.commanderSession = null;
          if (s.role === "government" && !s.commanderSession) s.role = "citizen";
        }
        if (version < 24 && s.offlinePackLastSync === undefined) s.offlinePackLastSync = null;
        if (Array.isArray(s.citizens)) {
          const citizens = s.citizens as Citizen[];
          if (
            version < 22 ||
            version < 23 ||
            citizens.some((c) => citizenProfileNeedsMigration(c) || !c.disabilityVerification)
          ) {
            s.citizens = citizens.map((c) => {
              const n = normalizeCitizenProfile(c);
              if (!n.disabilityVerification?.verified) {
                return normalizeCitizenProfile({
                  ...n,
                  disabilities: { ...DEFAULT_DISABILITY },
                  disabilityVerification: { ...DEFAULT_DISABILITY_VERIFICATION },
                });
              }
              return n;
            });
          }
        }
        return s as typeof persisted;
      },
      onRehydrateStorage: () => (state) => {
        if (state?.city?.name && state.offlinePackLastSync == null) {
          const ls = getLastRegionPackSync(state.city.name);
          if (ls) state.offlinePackLastSync = ls;
        }
        if (!state?.citizens?.length) return;
        state.citizens = state.citizens.map((c) => {
          const n = normalizeCitizenProfile(c);
          if (!n.disabilityVerification?.verified) {
            return normalizeCitizenProfile({
              ...n,
              disabilities: { ...DEFAULT_DISABILITY },
              disabilityVerification: { ...DEFAULT_DISABILITY_VERIFICATION },
            });
          }
          return n;
        });
      },
      // keep everything except transient selection / routes / proposals
      partialize: (s) => ({
        role: s.role,
        online: s.online,
        lang: s.lang,
        city: s.city,
        depot: s.depot,
        currentCitizenId: s.currentCitizenId,
        currentBusId: s.currentBusId,
        buses: s.buses,
        lighthouses: s.lighthouses,
        citizens: s.citizens,
        alerts: s.alerts,
        demand: s.demand,
        blackoutZones: s.blackoutZones,
        containers: s.containers,
        carePoints: s.carePoints,
        substations: s.substations,
        dispatchLog: s.dispatchLog,
        requisitionedTripIds: s.requisitionedTripIds,
        reserveSites: s.reserveSites,
        kritisSites: s.kritisSites,
        journal: s.journal,
        auditLog: s.auditLog,
        commanderId: s.commanderId,
        commanderSession: s.commanderSession,
        offlinePackReady: s.offlinePackReady,
        offlinePackLastSync: s.offlinePackLastSync,
        scenarios: s.scenarios,
        blackSpots: s.blackSpots,
        inbox: s.inbox,
        cases: s.cases,
        activeCaseId: s.activeCaseId,
        autoAssist: s.autoAssist,
        layers: s.layers,
        mapStyle: s.mapStyle,
        guideRoute: s.guideRoute,
      }),
    },
  ),
);
