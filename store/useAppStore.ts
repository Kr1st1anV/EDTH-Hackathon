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
} from "@/lib/types";
import {
  seedBuses,
  seedLighthouses,
  seedCitizens,
  seedAlerts,
  seedDemand,
  seedBlackoutZones,
  seedContainers,
  seedCarePoints,
  seedSubstations,
  HQ_DEPOT,
  freshLoadout,
  requisitionLoadout,
} from "@/lib/seed";
import { computeSupplyScore } from "@/lib/status";
import { distanceKm } from "@/lib/utils";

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
  kind: "lighthouse" | "container";
  pos: LatLng;
  name: string;
  reason: string;
  model?: ContainerUnit["model"]; // for container proposals
}

/** Dispatcher activity feed entry (structured -> i18n'd at render time). */
export interface DispatchEvent {
  id: string;
  ts: number;
  type: "assign" | "arrive" | "served" | "to-depot" | "refilled" | "requisition";
  bus: string; // callsign
  target?: string; // care point / depot / line name
  need?: number;
}

/** Phone-ping simulation: pending assignment alert per bus (transient). */
export interface DriverPing {
  carePointId: string;
  ts: number;
}

export type Theme = "dark" | "light";

interface AppState {
  role: Role;
  theme: Theme;
  /** Commander / Leitstelle — requires login on desktop */
  commanderAuthed: boolean;
  online: boolean;
  lang: Lang;
  /** active region — defaults to Berlin; region search relocates the demo here */
  city: { name: string; center: LatLng; zoom: number };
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

  // ui
  layers: {
    transit: boolean; // live VBB buses
    buses: boolean;
    carePoints: boolean;
    lighthouses: boolean;
    containers: boolean;
    infra: boolean; // substations
    heatmap: boolean;
    blackout: boolean;
    citizens: boolean;
    population: boolean;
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
    | "draw-blackout"
    | "draw-alert-area";
  pendingPoint: LatLng | null;
  flyTo: { pos: LatLng; zoom?: number; nonce: number } | null;
  busRoutes: Record<string, BusRoute>; // street routes for enroute buses
  proposals: SiteProposal[]; // AI-proposed assets
  draftPolygon: LatLng[]; // blackout-editor points while drawing
  liveBusCount: number; // live VBB buses currently in view
  pendingPings: Record<string, DriverPing>; // busId -> unacknowledged assignment
  alertFlash: { name: string; polygon: LatLng[]; nonce: number } | null;

  // actions
  setRole: (r: Role) => void;
  setTheme: (t: Theme) => void;
  setCommanderAuthed: (v: boolean) => void;
  loginCommander: (code: string) => boolean;
  setOnline: (v: boolean) => void;
  setLang: (l: Lang) => void;
  /** move the whole demo (all assets) to a new region center */
  relocateTo: (name: string, center: LatLng) => void;
  /** remove all open requests of one citizen (un-spams the map) */
  clearMyDemand: (citizenId: string) => void;
  setCurrentCitizen: (id: string) => void;
  setCurrentBus: (id: string) => void;
  select: (s: Selection) => void;
  toggleLayer: (k: keyof AppState["layers"]) => void;
  setMapStyle: (s: AppState["mapStyle"]) => void;
  setMapMode: (m: AppState["mapMode"]) => void;
  setPendingPoint: (p: LatLng | null) => void;
  requestFlyTo: (pos: LatLng, zoom?: number) => void;

  setBusRoute: (busId: string, route: BusRoute) => void;
  clearBusRoute: (busId: string) => void;
  setProposals: (p: SiteProposal[]) => void;
  removeProposal: (id: string) => void;
  guideTo: (targetName: string, targetPos: LatLng, from: LatLng) => Promise<void>;
  clearGuide: () => void;
  addDraftPoint: (p: LatLng) => void;
  clearDraft: () => void;
  addBlackoutZone: (z: { name: string; severity: "warn" | "crit"; polygon: LatLng[] }) => string;
  addContainer: (c: Omit<ContainerUnit, "id">) => string;
  setLiveBusCount: (n: number) => void;

  /** create a care point; needScore derived from density + demand + blackout severity */
  addCarePoint: (p: { name: string; pos: LatLng; isHub?: boolean; createdBy?: "command" | "ai"; needScore?: number }) => string;
  /** click a substation -> blackout zone + care points appear, dispatcher reacts */
  simulateSubstationFailure: (id: string) => void;
  /** convert a live VBB bus into a fleet care bus (BUS-07, BUS-08, …) */
  requisitionLiveBus: (tripId: string, lineName: string, pos: LatLng) => void;
  /** driver acknowledged the assignment ping */
  acceptPing: (busId: string) => void;
  clearAlertFlash: () => void;

  tickBuses: () => void;

  addAlert: (a: Omit<Alert, "id" | "createdAt">) => void;
  addLighthouse: (lh: Omit<Lighthouse, "id">) => string;
  addDemand: (d: { pos: LatLng; category: SupplyCategory; label: string; urgency: Urgency; citizenId: string }) => void;
  resolveDemand: (id: string) => void;

  setCitizenInventory: (id: string, inventory: SupplyItem[], safeDays: number | null) => void;
  updateBus: (id: string, patch: Partial<Bus>) => void;

  resetAll: () => void;
}

const initialLayers = {
  transit: true,
  buses: true,
  carePoints: true,
  lighthouses: true,
  containers: true,
  infra: true,
  heatmap: true,
  blackout: true,
  citizens: true,
  population: false,
};

/** step per tick in degree-space (~110 m every 2 s — keeps dispatch cycles
    watchable: assignment -> arrival within ~½ min for typical distances) */
const STEP = 0.001;

/** walking speed used for time estimates */
const WALK_KMH = 4.5;

/** dispatcher tuning */
const ARRIVE_EPS = 0.0008;
const SERVE_NEED_PER_TICK = 12; // people served per bus per 2 s tick
const DRAIN_PCT_PER_TICK = 0.1; // loadout drain while serving
const REFILL_MS = 20_000; // depot refill duration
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

/** Rough population estimate for a drawn polygon (shoelace area × Berlin
    inner-city density ~8000/km²). Demo-grade, clearly approximate. */
function estimatePopulation(polygon: LatLng[]): number {
  if (polygon.length < 3) return 0;
  const kmPerLat = 111;
  const kmPerLng = 111 * Math.cos((52.5 * Math.PI) / 180);
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [aLat, aLng] = polygon[i];
    const [bLat, bLng] = polygon[(i + 1) % polygon.length];
    area += aLng * kmPerLng * (bLat * kmPerLat) - bLng * kmPerLng * (aLat * kmPerLat);
  }
  const km2 = Math.abs(area) / 2;
  // inner-Berlin residential density is ~11-14k/km² (Amt für Statistik
  // Berlin-Brandenburg); 12k is a defensible city-centre approximation
  return Math.max(500, Math.round((km2 * 12000) / 100) * 100);
}

function pointInPolygon(p: LatLng, poly: LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** People expected at a care point: population density (nearby households as
    sample) + open supply requests + blackout severity at the location. */
function deriveNeedScore(
  pos: LatLng,
  st: Pick<AppState, "citizens" | "demand" | "blackoutZones">,
): number {
  const households = st.citizens.filter((c) => distanceKm(c.pos, pos) < 1.2).length;
  const requests = st.demand
    .filter((d) => !d.resolved && distanceKm(d.pos, pos) < 1.2)
    .reduce((n, d) => n + (d.count ?? 1), 0);
  const zone = st.blackoutZones.find((z) => pointInPolygon(pos, z.polygon));
  const zoneBoost = zone ? (zone.severity === "crit" ? 240 : 120) : 40;
  return Math.max(60, Math.round((60 + households * 6 + requests * 30 + zoneBoost) / 10) * 10);
}

/** Where an enroute bus is heading: care point > depot > lighthouse. */
export function resolveBusTarget(
  b: Bus,
  st: Pick<AppState, "carePoints" | "lighthouses" | "depot">,
): { id: string; pos: LatLng } | null {
  if (b.headingToDepot) return { id: "depot", pos: st.depot.pos };
  if (b.assignedCarePointId) {
    const cp = st.carePoints.find((c) => c.id === b.assignedCarePointId);
    return cp ? { id: cp.id, pos: cp.pos } : null;
  }
  const lh = st.lighthouses.find((l) => l.id === b.assignedLighthouseId);
  return lh ? { id: lh.id, pos: lh.pos } : null;
}

/** urgency ranking for aggregation (keep the higher one) */
const URGENCY_RANK: Record<Urgency, number> = { low: 0, medium: 1, high: 2 };

let evSeq = 0;
function ev(
  type: DispatchEvent["type"],
  bus: string,
  target?: string,
  need?: number,
): DispatchEvent {
  return { id: `de-${Date.now()}-${evSeq++}`, ts: Date.now(), type, bus, target, need };
}

/** next free fleet number for requisitioned buses: BUS-07, BUS-08, … */
function nextCallsign(buses: Bus[]): string {
  const max = buses.reduce((n, b) => {
    const m = /BUS-(\d+)/.exec(b.callsign);
    return m ? Math.max(n, parseInt(m[1], 10)) : n;
  }, 0);
  return `BUS-${String(max + 1).padStart(2, "0")}`;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      role: "citizen",
      theme: "dark",
      commanderAuthed: false,
      online: true,
      lang: "de",
      city: { name: "Berlin", center: [52.52, 13.405] as LatLng, zoom: 11 },
      depot: { name: HQ_DEPOT.name, pos: HQ_DEPOT.pos as LatLng },
      currentCitizenId: "cit-1",
      currentBusId: "bus-1",
      selection: null,

      buses: seedBuses,
      lighthouses: seedLighthouses,
      citizens: seedCitizens,
      alerts: seedAlerts,
      demand: seedDemand,
      blackoutZones: seedBlackoutZones,
      containers: seedContainers,
      carePoints: seedCarePoints,
      substations: seedSubstations,
      dispatchLog: [],
      requisitionedTripIds: [],

      layers: initialLayers,
      mapStyle: "satellite",
      guideRoute: null,

      mapMode: "none",
      pendingPoint: null,
      flyTo: null,
      busRoutes: {},
      proposals: [],
      draftPolygon: [],
      liveBusCount: 0,
      pendingPings: {},
      alertFlash: null,

      setRole: (r) => set({ role: r, selection: null }),
      setTheme: (t) => set({ theme: t }),
      setCommanderAuthed: (v) => set({ commanderAuthed: v }),
      loginCommander: (code) => {
        const ok = code.trim().length >= 4;
        if (ok) set({ commanderAuthed: true, role: "government" });
        return ok;
      },
      setLang: (l) => set({ lang: l }),

      relocateTo: (name, center) => {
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
          busRoutes: {}, // old street routes belong to the old region
          guideRoute: null,
          proposals: [],
          selection: null,
          flyTo: { pos: center, zoom: 12, nonce: Date.now() },
        }));
      },

      clearMyDemand: (citizenId) =>
        set((st) => ({ demand: st.demand.filter((d) => d.citizenId !== citizenId) })),

      setMapMode: (m) => set({ mapMode: m }),
      setPendingPoint: (p) => set({ pendingPoint: p }),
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

      guideTo: async (targetName, targetPos, from) => {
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
        if (!get().online) return bearingFallback();
        try {
          const url = `https://router.project-osrm.org/route/v1/foot/${from[1]},${from[0]};${targetPos[1]},${targetPos[0]}?overview=full&geometries=geojson`;
          const res = await fetch(url);
          const data = await res.json();
          const route = data?.code === "Ok" ? data?.routes?.[0] : undefined;
          const coords: [number, number][] | undefined = route?.geometry?.coordinates;
          if (!coords || coords.length < 2) throw new Error("no route");
          set({
            guideRoute: {
              targetName,
              targetPos,
              from,
              points: coords.map(([lng, lat]) => [lat, lng] as LatLng),
              distanceM: Math.round(route.distance),
              // derive from distance: the public OSRM demo routes "foot" with
              // car timings, which would be misleading for pedestrians
              durationMin: Math.max(1, Math.round((route.distance / 1000 / WALK_KMH) * 60)),
              mode: "street",
            },
          });
        } catch {
          bearingFallback();
        }
      },
      clearGuide: () => set({ guideRoute: null }),

      addDraftPoint: (p) => set((st) => ({ draftPolygon: [...st.draftPolygon, p] })),
      clearDraft: () => set({ draftPolygon: [] }),
      addBlackoutZone: (z) => {
        const id = `bz-${Date.now()}`;
        set((st) => ({
          blackoutZones: [
            ...st.blackoutZones,
            { ...z, id, populationEst: estimatePopulation(z.polygon), since: Date.now() },
          ],
        }));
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
        return id;
      },

      simulateSubstationFailure: (id) => {
        const st = get();
        const sub = st.substations.find((s) => s.id === id);
        if (!sub || sub.failed) return;
        // ~1.3 km radius octagon around the substation
        const rLat = 1.3 / 111;
        const rLng = 1.3 / (111 * Math.cos((sub.pos[0] * Math.PI) / 180));
        const polygon: LatLng[] = Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * 2 * Math.PI;
          return [sub.pos[0] + Math.sin(a) * rLat, sub.pos[1] + Math.cos(a) * rLng] as LatLng;
        });
        const populationEst = estimatePopulation(polygon);
        const zoneName = `${sub.name.replace("Umspannwerk", "").trim()} — Netzausfall`;
        const zone: BlackoutZone = {
          id: `bz-${Date.now()}`,
          name: zoneName,
          severity: "crit",
          polygon,
          populationEst,
          since: Date.now(),
        };
        // 2-3 care points at plausible high-density offsets inside the zone
        const spots: { dLat: number; dLng: number; tag: string }[] = [
          { dLat: rLat * 0.45, dLng: rLng * 0.25, tag: "Nord" },
          { dLat: -rLat * 0.4, dLng: -rLng * 0.35, tag: "Süd" },
          { dLat: 0.05 * rLat, dLng: rLng * 0.55, tag: "Ost" },
        ];
        const perPoint = Math.max(120, Math.round(populationEst * 0.01 / spots.length / 10) * 10);
        const points: CarePoint[] = spots.map((s, i) => ({
          id: `cp-${Date.now()}-${i}`,
          name: `Care Point ${sub.name.replace("Umspannwerk", "").trim()} ${s.tag}`,
          pos: [sub.pos[0] + s.dLat, sub.pos[1] + s.dLng] as LatLng,
          status: "open" as const,
          needScore: perPoint,
          needTotal: perPoint,
          createdBy: "ai" as const,
          servedBy: [],
          createdAt: Date.now(),
        }));
        set((s) => ({
          substations: s.substations.map((x) => (x.id === id ? { ...x, failed: true } : x)),
          blackoutZones: [...s.blackoutZones, zone],
          carePoints: [...s.carePoints, ...points],
          alerts: [
            {
              id: `al-${Date.now()}`,
              severity: "crit" as const,
              title: `${sub.name} ausgefallen`,
              message: `Netzausfall im Umkreis ~1,3 km. ~${populationEst.toLocaleString("de-DE")} Personen betroffen. Care-Busse werden automatisch disponiert.`,
              zone: zoneName,
              createdAt: Date.now(),
              audience: "all" as const,
              area: { name: zoneName, polygon },
            },
            ...s.alerts,
          ],
          flyTo: { pos: sub.pos, zoom: 13, nonce: Date.now() },
          alertFlash: { name: zoneName, polygon, nonce: Date.now() },
        }));
      },

      requisitionLiveBus: (tripId, lineName, pos) => {
        set((st) => {
          if (st.requisitionedTripIds.includes(tripId)) return st;
          const callsign = nextCallsign(st.buses);
          const bus: Bus = {
            id: `bus-rq-${Date.now()}`,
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
                return { ...b, pos: target.pos, status: "deployed" as const };
              }
              // patrol buses keep driving: head for the next stop in the cycle
              if (b.patrol && b.patrol.length > 1) {
                const i = b.patrol.indexOf(b.assignedLighthouseId ?? "");
                const next = b.patrol[(i + 1) % b.patrol.length];
                return { ...b, pos: target.pos, assignedLighthouseId: next };
              }
              return { ...b, status: "deployed" as const, pos: target.pos, occupancy: 0 };
            }

            const route = routes[b.id];
            if (route && route.targetId === target.id) {
              // follow the street polyline at constant step
              let [lat, lng] = b.pos;
              let budget = STEP;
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
              pos: [b.pos[0] + (dLat / dist) * STEP, b.pos[1] + (dLng / dist) * STEP] as LatLng,
              heading,
            };
          });

          // ---- 2) serving: drain supplies, meet the need ----
          buses = buses.map((b) => {
            if (b.status !== "deployed" || !b.assignedCarePointId) return b;
            const cpx = cps.get(b.assignedCarePointId);
            if (!cpx || cpx.status === "served") return b;
            const loadout = b.loadout.map((it) => ({
              ...it,
              quantity: Math.max(
                0,
                it.quantity - Math.max(1, Math.round(it.quantity * DRAIN_PCT_PER_TICK)),
              ),
            }));
            cpx.needScore = Math.max(0, cpx.needScore - SERVE_NEED_PER_TICK);
            if (cpx.needScore <= 0) {
              cpx.status = "served";
              log.push(ev("served", b.callsign, cpx.name));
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

          // ---- 4) assignment: nearest capable bus per open care point ----
          const available = (b: Bus) =>
            !b.headingToDepot &&
            !b.assignedCarePointId &&
            !b.patrol &&
            (b.status === "standby" || b.status === "deployed") &&
            computeSupplyScore(b) >= MIN_DISPATCH_SCORE;

          const taken = new Set<string>();
          const openCps = [...cps.values()]
            .filter((c) => c.status !== "served")
            .sort((a, b) => b.needScore - a.needScore);

          // round 1: one bus per open point (breadth first),
          // round 2: top hubs up to their networked-cluster size of 3
          for (const round of [1, 2] as const) {
            for (const cpx of openCps) {
              const cap = round === 1 ? Math.min(1, cpx.isHub ? 3 : 1) : cpx.isHub ? 3 : 1;
              while (cpx.servedBy.length < cap) {
                let best: Bus | null = null;
                let bestScore = Infinity;
                for (const b of buses) {
                  if (taken.has(b.id) || !available(b)) continue;
                  const score = distanceKm(b.pos, cpx.pos) - computeSupplyScore(b) * 0.35;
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
                    ? { ...b, assignedCarePointId: cpx.id, status: "enroute" as const }
                    : b,
                );
                pings[chosen.id] = { carePointId: cpx.id, ts: now };
                pingsChanged = true;
                log.push(ev("assign", chosen.callsign, cpx.name, cpx.needScore));
              }
            }
          }

          // ---- commit ----
          const carePoints = st.carePoints.map((c) => cps.get(c.id) ?? c);
          const patch: Partial<AppState> = { buses, carePoints };
          if (routesChanged) patch.busRoutes = routes;
          if (pingsChanged) patch.pendingPings = pings;
          if (log.length > 0) patch.dispatchLog = [...log.reverse(), ...st.dispatchLog].slice(0, 12);
          return patch;
        }),

      addAlert: (a) =>
        set((st) => ({
          alerts: [{ ...a, id: `al-${Date.now()}`, createdAt: Date.now() }, ...st.alerts],
          ...(a.area
            ? { alertFlash: { name: a.area.name, polygon: a.area.polygon, nonce: Date.now() } }
            : {}),
        })),

      addLighthouse: (lh) => {
        const id = `lh-${Date.now()}`;
        set((st) => ({ lighthouses: [...st.lighthouses, { ...lh, id }] }));
        return id;
      },

      addDemand: (d) =>
        set((st) => {
          // repeated taps aggregate into ONE growing request instead of
          // stacking markers on the map
          const existing = st.demand.find(
            (x) => !x.resolved && x.citizenId === d.citizenId && x.category === d.category,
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
                        URGENCY_RANK[d.urgency] > URGENCY_RANK[x.urgency] ? d.urgency : x.urgency,
                    }
                  : x,
              ),
            };
          }
          return {
            demand: [
              { ...d, id: `dr-${Date.now()}`, createdAt: Date.now(), resolved: false, count: 1 },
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
          city: { name: "Berlin", center: [52.52, 13.405] as LatLng, zoom: 11 },
          depot: { name: HQ_DEPOT.name, pos: HQ_DEPOT.pos as LatLng },
          buses: seedBuses,
          lighthouses: seedLighthouses,
          citizens: seedCitizens,
          alerts: seedAlerts,
          demand: seedDemand,
          blackoutZones: seedBlackoutZones,
          containers: seedContainers,
          carePoints: seedCarePoints,
          substations: seedSubstations,
          dispatchLog: [],
          requisitionedTripIds: [],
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
      name: "beacon-state-v7",
      // keep everything except transient selection / routes / proposals
      partialize: (s) => ({
        role: s.role,
        theme: s.theme,
        commanderAuthed: s.commanderAuthed,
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
        layers: s.layers,
        mapStyle: s.mapStyle,
        guideRoute: s.guideRoute,
      }),
    },
  ),
);
