"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Polyline,
  Rectangle,
  Circle,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.heat";
import { useAppStore, resolveBusTarget } from "@/store/useAppStore";
import { distanceKm } from "@/lib/utils";
import { computeZonePriorities, TIER_HEX } from "@/lib/priority";
import { demandPriorityWeight } from "@/lib/vulnerability";
import {
  STATUS_HEX,
  busStatusColor,
  BUS_STATUS,
  URGENCY,
  hubState,
  HUB_STATE_STATUS,
  busCommState,
  COMM_STATE_STATUS,
} from "@/lib/status";
import { useT, translate } from "@/lib/i18n";
import {
  officialPinSvg,
  citizenPinSvg,
  shelterBadgeSvg,
  containerBadgeSvg,
  proposalPinSvg,
  bus3dHtml,
  busLabeledHtml,
  busDotHtml,
  demandHtml,
  carePointHtml,
  substationSvg,
  depotSvg,
  personWaveHtml,
  kritisBadgeSvg,
  blackSpotSvg,
} from "@/components/map/markerIcons";
import type {
  Bus,
  Lighthouse,
  Citizen,
  DemandRequest,
  ContainerUnit,
  LatLng,
  CarePoint,
  KritisKind,
} from "@/lib/types";

// ---------- icon builders (cached: stable references keep markers calm) ----------
const iconCache = new Map<string, L.DivIcon>();
function cachedIcon(key: string, make: () => L.DivIcon): L.DivIcon {
  let icon = iconCache.get(key);
  if (!icon) {
    icon = make();
    iconCache.set(key, icon);
  }
  return icon;
}

/** Zoom level-of-detail for buses: far = dot, mid = icon + line number,
    close (last ~3 zoom steps) = animated side-view bus. */
export type BusLod = "dot" | "label" | "3d";
export function lodForZoom(z: number): BusLod {
  if (z >= 16) return "3d";
  if (z >= 13) return "label";
  return "dot";
}

function busIcon(bus: Bus, lod: BusLod) {
  const color = busStatusColor(bus.status);
  if (lod === "dot") {
    return cachedIcon(`bus-dot-${bus.status}`, () =>
      L.divIcon({
        className: "beacon-marker",
        iconSize: [12, 12],
        iconAnchor: [6, 6],
        html: busDotHtml(color),
      }),
    );
  }
  if (lod === "label") {
    return cachedIcon(`bus-label-${bus.status}-${bus.callsign}`, () =>
      L.divIcon({
        className: "beacon-marker",
        iconSize: [56, 46],
        iconAnchor: [28, 17],
        html: busLabeledHtml(color, bus.callsign),
      }),
    );
  }
  // "3d": side-view bus; wheels spin while moving; flip when heading westwards
  const driving = bus.status === "enroute";
  const h = ((bus.heading % 360) + 360) % 360;
  const flip = h > 180;
  return cachedIcon(`bus-3d-${bus.status}-${bus.callsign}-${flip}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [58, 48],
      iconAnchor: [29, 26],
      html: bus3dHtml({ color, name: bus.callsign, driving, flip }),
    }),
  );
}

/** Lighthouses shrink to simple dots below zoom 12 so the live buses stay the stars. */
function lighthouseIcon(lh: Lighthouse, small: boolean) {
  if (small) {
    if (lh.type === "shelter") {
      return cachedIcon("lh-dot-shelter", () =>
        L.divIcon({
          className: "beacon-marker",
          iconSize: [12, 12],
          iconAnchor: [6, 6],
          popupAnchor: [0, -6],
          html: `<span style="display:block;width:11px;height:11px;border-radius:3px;background:#3f3f46;border:1.5px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.35);"></span>`,
        }),
      );
    }
    if (lh.type === "citizen") {
      return cachedIcon("lh-dot-citizen", () =>
        L.divIcon({
          className: "beacon-marker",
          iconSize: [10, 10],
          iconAnchor: [5, 5],
          popupAnchor: [0, -5],
          html: `<span style="display:block;width:9px;height:9px;border-radius:50%;background:#ffffff;border:1.5px solid #52525b;box-shadow:0 1px 3px rgba(0,0,0,.35);"></span>`,
        }),
      );
    }
    return cachedIcon(`lh-dot-official-${lh.status}`, () =>
      L.divIcon({
        className: "beacon-marker",
        iconSize: [13, 13],
        iconAnchor: [6, 6],
        popupAnchor: [0, -6],
        html: `<span style="display:block;width:12px;height:12px;border-radius:50%;background:#f97316;border:1.5px solid #ffffff;box-shadow:0 0 0 1px ${STATUS_HEX[lh.status]},0 1px 3px rgba(0,0,0,.4);"></span>`,
      }),
    );
  }
  if (lh.type === "shelter") {
    return cachedIcon("lh-shelter", () =>
      L.divIcon({
        className: "beacon-marker",
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -14],
        html: shelterBadgeSvg(30),
      }),
    );
  }
  if (lh.type === "citizen") {
    return cachedIcon("lh-citizen", () =>
      L.divIcon({
        className: "beacon-marker",
        iconSize: [24, 30],
        iconAnchor: [12, 29],
        popupAnchor: [0, -26],
        html: citizenPinSvg(30),
      }),
    );
  }
  return cachedIcon(`lh-official-${lh.status}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [30, 38],
      iconAnchor: [15, 37],
      popupAnchor: [0, -34],
      html: officialPinSvg(38, STATUS_HEX[lh.status]),
    }),
  );
}

function containerIcon(c: ContainerUnit, small: boolean) {
  const w = small ? 24 : 34;
  return cachedIcon(`cu-${c.status}-${w}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [w, Math.round((26 / 34) * w)],
      iconAnchor: [w / 2, Math.round((13 / 34) * w)],
      popupAnchor: [0, -12],
      html: containerBadgeSvg(w, STATUS_HEX[c.status]),
    }),
  );
}

const PROPOSAL_ICON = L.divIcon({
  className: "beacon-marker",
  iconSize: [40, 56],
  iconAnchor: [20, 38],
  popupAnchor: [0, -36],
  html: `
    <div style="position:relative;width:40px;height:56px;">
      <span style="position:absolute;left:7px;top:25px;width:26px;height:26px;border-radius:50%;border:2px dashed #ffffff;background:rgba(24,24,27,.35);box-shadow:0 1px 4px rgba(0,0,0,.4);"></span>
      <div style="position:absolute;left:5px;top:0;">${proposalPinSvg(38)}</div>
    </div>`,
});

const PROPOSAL_CONTAINER_ICON = L.divIcon({
  className: "beacon-marker",
  iconSize: [46, 46],
  iconAnchor: [23, 23],
  popupAnchor: [0, -22],
  html: `
    <div style="position:relative;display:grid;place-items:center;width:46px;height:46px;">
      <span style="position:absolute;width:42px;height:42px;border-radius:50%;border:2px dashed #ffffff;background:rgba(24,24,27,.3);box-shadow:0 1px 4px rgba(0,0,0,.4);"></span>
      ${containerBadgeSvg(28)}
    </div>`,
});

const DRAFT_VERTEX_ICON = L.divIcon({
  className: "beacon-marker",
  iconSize: [12, 12],
  iconAnchor: [6, 6],
  html: `<span style="display:block;width:11px;height:11px;border-radius:50%;background:${STATUS_HEX.crit};border:2px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.4);"></span>`,
});

function citizenIcon(c: Citizen) {
  const danger = (c.safeDays ?? 0) < 1;
  const color = danger ? STATUS_HEX.crit : c.vulnerable ? STATUS_HEX.warn : STATUS_HEX.info;
  const shape = danger ? "50%" : c.vulnerable ? "2px" : "50%";
  return cachedIcon(`cit-${color}-${c.vulnerable}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [14, 14],
      iconAnchor: [7, 7],
      html: `<div style="width:11px;height:11px;border-radius:${shape};background:${color};border:1.5px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.35);"></div>`,
    }),
  );
}

function carePointIcon(c: CarePoint) {
  const size = c.isHub ? 44 : 32;
  const crew = c.servedBy.length;
  const ready = !!c.isHub && crew >= 3 && c.status !== "served";
  return cachedIcon(`cp-${c.status}-${c.isHub ? "hub" : "std"}-${crew}-${ready}`, () =>
    L.divIcon({
      className: "beacon-marker carepoint-marker",
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2],
      html: carePointHtml(c.status, !!c.isHub, 1, crew, ready),
    }),
  );
}

function substationIcon(failed: boolean) {
  return cachedIcon(`uw-${failed}`, () =>
    L.divIcon({
      className: "beacon-marker substation-marker",
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      popupAnchor: [0, -11],
      html: substationSvg(22, failed),
    }),
  );
}

/** citizen's own position: waving figure on a white halo */
function meIcon() {
  return cachedIcon("me-wave", () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [40, 40],
      iconAnchor: [20, 36],
      popupAnchor: [0, -32],
      html: personWaveHtml(40),
    }),
  );
}

function blackSpotIcon(kind: string, overdue: boolean) {
  return cachedIcon(`bs-${kind}-${overdue}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [26, 26],
      iconAnchor: [13, 13],
      popupAnchor: [0, -13],
      html: blackSpotSvg(kind, 26, overdue),
    }),
  );
}

function kritisIcon(kind: KritisKind) {
  return cachedIcon(`kritis-${kind}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      popupAnchor: [0, -12],
      html: kritisBadgeSvg(kind, 24),
    }),
  );
}

/** rank badge at a priority zone's centre: "P1 · 42k" pill (rank + people
    affected) in the tier colour — the score lives in the popup/panel */
function priorityBadgeIcon(rank: number, population: number, color: string) {
  const people =
    population >= 1000 ? `${Math.round(population / 1000)}k` : `${population}`;
  return cachedIcon(`prio-${rank}-${people}-${color}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [64, 24],
      iconAnchor: [32, 12],
      popupAnchor: [0, -12],
      html: `<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:${color};border:1.6px solid #ffffff;box-shadow:0 1px 5px rgba(0,0,0,.45);font:700 11px/1 system-ui;color:#ffffff;white-space:nowrap;">P${rank}<span style="font-weight:500;opacity:.85;">· ${people}</span></span>`,
    }),
  );
}

const DEPOT_ICON_KEY = "hq-depot";
function depotIcon() {
  return cachedIcon(DEPOT_ICON_KEY, () =>
    L.divIcon({
      className: "beacon-marker depot-marker",
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -14],
      html: depotSvg(30),
    }),
  );
}

function demandIcon(d: DemandRequest) {
  const color = STATUS_HEX[URGENCY[d.urgency].status];
  const count = Math.min(d.count ?? 1, 9); // aggregated size caps at 9+
  const size = Math.min(22 + (count - 1) * 5, 46);
  return cachedIcon(`dr-${d.urgency}-${count}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      html: demandHtml(color, count),
    }),
  );
}

// ---------- sub-layers ----------
/** Heat layer that updates its data in place via setLatLngs() — the layer is
    only re-created when its visual options change, never on data ticks. */
function HeatLayer({
  points,
  gradient,
  radius = 45,
  blur = 35,
  minOpacity = 0.2,
}: {
  points: [number, number, number][];
  gradient: Record<number, string>;
  radius?: number;
  blur?: number;
  minOpacity?: number;
}) {
  const map = useMap();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layerRef = useRef<any>(null);

  useEffect(() => {
    // @ts-expect-error leaflet.heat augments L at runtime
    const layer = L.heatLayer([], { radius, blur, maxZoom: 16, minOpacity, gradient });
    layer.addTo(map);
    layerRef.current = layer;
    return () => {
      // leaflet.heat leaves its queued animation frame behind on removal;
      // cancel it or _redraw fires with _map === null and crashes
      if (layer._frame) L.Util.cancelAnimFrame(layer._frame);
      map.removeLayer(layer);
      layerRef.current = null;
    };
  }, [map, gradient, radius, blur, minOpacity]);

  useEffect(() => {
    const layer = layerRef.current;
    if (layer && layer._map) layer.setLatLngs(points);
  }, [points]);

  return null;
}

// soft classic density gradient (blue -> green -> yellow -> orange -> red)
const DEMAND_GRADIENT: Record<number, string> = {
  0.15: "#60a5fa",
  0.35: "#4ade80",
  0.55: "#facc15",
  0.75: "#fb923c",
  1: "#ef4444",
};

// AI site analysis: cool blue→violet so it never reads as the demand map
const ANALYSIS_GRADIENT: Record<number, string> = {
  0.2: "#3b82f6",
  0.5: "#8b5cf6",
  0.8: "#d946ef",
  1: "#f0abfc",
};

// Population renders as a purple GRID (choropleth raster), not a second
// heatmap: two overlapping heat gradients are unreadable together, a crisp
// raster under the warm demand heat keeps both layers legible at once.
const POP_CELL_LAT = 0.0045; // ~500 m
const POP_CELL_LNG = 0.0045 * 1.65; // ~1/cos(52.5°) keeps cells square
const POP_COLOR = "#7c3aed";

/** Fetches OSRM street routes for enroute buses and caches them in the store.
    Targets can be care points, the HQ depot or lighthouses. */
function RouteFetcher() {
  const enrouteKey = useAppStore((s) =>
    s.buses
      .filter((b) => b.status === "enroute")
      .map((b) => {
        const t = resolveBusTarget(b, s);
        return t ? `${b.id}:${t.id}` : null;
      })
      .filter(Boolean)
      .join("|"),
  );
  const online = useAppStore((s) => s.online);
  const inflight = useRef<Set<string>>(new Set());
  const failed = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!online || !enrouteKey) return;
    const st = useAppStore.getState();
    const { buses, busRoutes, setBusRoute } = st;
    for (const b of buses) {
      if (b.status !== "enroute") continue;
      const target = resolveBusTarget(b, st);
      if (!target) continue;
      const key = `${b.id}:${target.id}`;
      const cached = busRoutes[b.id];
      if (cached && cached.targetId === target.id) continue;
      if (inflight.current.has(key) || failed.current.has(key)) continue;

      inflight.current.add(key);
      const url = `https://router.project-osrm.org/route/v1/driving/${b.pos[1]},${b.pos[0]};${target.pos[1]},${target.pos[0]}?overview=full&geometries=geojson`;
      fetch(url)
        .then((res) => res.json())
        .then((data) => {
          const coords: [number, number][] | undefined =
            data?.code === "Ok" ? data?.routes?.[0]?.geometry?.coordinates : undefined;
          if (!coords || coords.length < 2) throw new Error("no route");
          const points = coords.map(([lng, lat]) => [lat, lng] as LatLng);
          setBusRoute(b.id, { targetId: target.id, points, idx: 0 });
        })
        .catch(() => {
          // remember the failure -> tickBuses falls back to straight-line
          failed.current.add(key);
        })
        .finally(() => {
          inflight.current.delete(key);
        });
    }
  }, [enrouteKey, online]);
  return null;
}

// ---------- live transit layer: every line bus is a supply bus ----------
// Radar host chain: VBB (all of Berlin/Brandenburg incl. Umland) first,
// then DB (nationwide, when its radar is available), then BVG — the first
// host that returns vehicles for the bbox wins, so the layer works wherever
// coverage exists; the AI requisitions these line buses into the care fleet
// when demand outgrows it (no artificial extra buses).
const RADAR_HOSTS = [
  "https://v6.vbb.transport.rest",
  "https://v6.db.transport.rest",
  "https://v6.bvg.transport.rest",
];
const TRANSIT_POLL_MS = 10_000;
const LIVE_GREEN = "#059669";

function liveBusIcon(name: string, lod: BusLod): L.DivIcon {
  if (lod === "dot") {
    return cachedIcon("live-dot", () =>
      L.divIcon({
        className: "beacon-marker live-bus-marker",
        iconSize: [10, 10],
        iconAnchor: [5, 5],
        html: `<span style="display:block;width:8px;height:8px;border-radius:50%;background:${LIVE_GREEN};border:1.3px solid #ffffff;box-shadow:0 0 3px rgba(0,0,0,.45);"></span>`,
      }),
    );
  }
  if (lod === "label") {
    // same labelled bus icon as the care fleet: line buses ARE supply buses
    return cachedIcon(`live-label-${name}`, () =>
      L.divIcon({
        className: "beacon-marker live-bus-marker",
        iconSize: [56, 46],
        iconAnchor: [28, 17],
        html: busLabeledHtml(LIVE_GREEN, name),
      }),
    );
  }
  // close zoom: animated side-view bus with the line number
  return cachedIcon(`live-3d-${name}`, () =>
    L.divIcon({
      className: "beacon-marker live-bus-marker",
      iconSize: [52, 44],
      iconAnchor: [26, 24],
      html: bus3dHtml({ color: LIVE_GREEN, name, driving: true, flip: false, size: 46 }),
    }),
  );
}

/** Popup content for a live supply bus: every line bus carries a basic
    loadout; command can pull it fully into the care fleet.
    Plain DOM because these markers are imperative leaflet objects. */
function supplyBusPopup(
  tripId: string,
  name: string,
  marker: L.Marker,
  government: boolean,
  onRequisitioned: () => void,
): HTMLElement {
  const lang = useAppStore.getState().lang;
  const el = document.createElement("div");
  const title = document.createElement("b");
  title.textContent = `${translate(lang, "rq.supplyBus")} · ${translate(lang, "rq.line")} ${name}`;
  el.appendChild(title);
  const note = document.createElement("div");
  note.textContent = translate(lang, "rq.supplyNote");
  note.style.cssText = "margin-top:4px;font-size:11px;color:#71717a;max-width:190px;";
  el.appendChild(note);
  if (government) {
    const btn = document.createElement("button");
    btn.textContent = translate(lang, "rq.button");
    btn.style.cssText =
      "display:block;margin-top:8px;padding:5px 12px;border-radius:8px;background:#16a34a;color:#ffffff;font-size:11px;font-weight:600;border:none;cursor:pointer;";
    btn.onclick = () => {
      const pos = marker.getLatLng();
      useAppStore.getState().requisitionLiveBus(tripId, name, [pos.lat, pos.lng]);
      marker.closePopup();
      onRequisitioned();
    };
    el.appendChild(btn);
  }
  return el;
}

/** Live line buses from the free transport.rest radar APIs — tried
    nationwide (DB) first, regional hosts as fallback, so tracking works in
    every region. Every tracked bus is rendered and treated as a supply bus.
    Imperative leaflet markers: positions glide via CSS transition, the layer
    keeps last-known dots on fetch errors and never crashes the map. */
function LiveTransitLayer() {
  const map = useMap();
  const enabled = useAppStore((s) => s.layers.transit);
  const role = useAppStore((s) => s.role);
  const driverView = useAppStore((s) => s.driverView);
  const setLiveBusCount = useAppStore((s) => s.setLiveBusCount);
  const markersRef = useRef<Map<string, { marker: L.Marker; name: string }>>(new Map());
  const lodRef = useRef<BusLod>("dot");
  const hostRef = useRef(0); // last radar host that returned vehicles

  useEffect(() => {
    const markers = markersRef.current;
    // citizens always get labelled bus icons, never anonymous dots
    const lodFor = (z: number): BusLod =>
      role === "citizen" ? (z >= 16 ? "3d" : "label") : lodForZoom(z);
    // driver "my bus" focus: no foreign vehicles on the map
    const active = enabled;
    if (!active) {
      for (const { marker } of markers.values()) map.removeLayer(marker);
      markers.clear();
      setLiveBusCount(0);
      return;
    }

    let cancelled = false;
    let abort: AbortController | null = null;
    let moveTimer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      if (cancelled || !useAppStore.getState().online) return; // offline: keep last positions
      abort?.abort(); // one request in flight at a time
      const ac = new AbortController();
      abort = ac;
      try {
        // zoomed out: query around the active region centre (works for any
        // searched region, not just Berlin); zoomed in: the viewport
        const zoomedOut = map.getZoom() <= 11;
        const cc = useAppStore.getState().city.center;
        const b = zoomedOut
          ? { north: cc[0] + 0.16, west: cc[1] - 0.3, south: cc[0] - 0.16, east: cc[1] + 0.3 }
          : {
              north: map.getBounds().getNorth(),
              west: map.getBounds().getWest(),
              south: map.getBounds().getSouth(),
              east: map.getBounds().getEast(),
            };
        type Movement = {
          tripId?: string;
          direction?: string;
          line?: { name?: string; product?: string };
          location?: { latitude?: number; longitude?: number };
        };
        // host chain: start at the last host that worked, fall through to
        // the others until one returns vehicles for this bbox
        let movements: Movement[] = [];
        for (let attempt = 0; attempt < RADAR_HOSTS.length; attempt++) {
          const idx = (hostRef.current + attempt) % RADAR_HOSTS.length;
          try {
            const url = `${RADAR_HOSTS[idx]}/radar?north=${b.north}&west=${b.west}&south=${b.south}&east=${b.east}&results=250&duration=30&frames=0`;
            const res = await fetch(url, { signal: ac.signal });
            if (!res.ok) throw new Error(`radar ${res.status}`);
            const data = (await res.json()) as { movements?: Movement[] };
            if (data.movements?.length) {
              movements = data.movements;
              hostRef.current = idx;
              break;
            }
          } catch (err) {
            if (ac.signal.aborted) throw err;
          }
        }
        if (cancelled) return;

        // tripId is the only stable per-vehicle key. Movements without one
        // are dropped: a line|direction fallback merges two different
        // vehicles into one marker, which then "flies" back and forth.
        // Requisitioned vehicles left the line service -> hide their dots.
        const requisitioned = useAppStore.getState().requisitionedTripIds;
        const buses = movements.filter(
          (m) =>
            m?.line?.product === "bus" &&
            m.tripId &&
            m.location?.latitude &&
            m.location?.longitude &&
            !requisitioned.includes(m.tripId),
        );
        // hand the visible line buses to the store: the pool for MANUAL
        // requisition (command dispatch) — and for the AI dispatcher when
        // Auto-Assist is switched on
        const candidateList = buses.map((m) => ({
          tripId: m.tripId!,
          name: m.line?.name ?? "Bus",
          pos: [m.location!.latitude!, m.location!.longitude!] as LatLng,
        }));
        useAppStore.getState().setLiveCandidates(candidateList);
        useAppStore.getState().autoRequisitionCheck(candidateList);
        const stNow = useAppStore.getState();
        const nowRequisitioned = stNow.requisitionedTripIds;
        let visible = buses.filter((m) => !nowRequisitioned.includes(m.tripId!));
        // citizen phone view: only line buses within 4 km of "me" — the AI
        // scopes the map to the personal action radius (saves the device)
        if (role === "citizen") {
          const meC =
            stNow.citizens.find((c) => c.id === stNow.currentCitizenId) ?? stNow.citizens[0];
          if (meC) {
            visible = visible.filter(
              (m) =>
                distanceKm([m.location!.latitude!, m.location!.longitude!], meC.pos) <= 4,
            );
          }
        }

        const lod = lodFor(map.getZoom());
        lodRef.current = lod;
        const seen = new Set<string>();
        for (const m of visible) {
          const id = m.tripId!;
          if (seen.has(id)) continue;
          seen.add(id);
          const pos: LatLng = [m.location!.latitude!, m.location!.longitude!];
          const name = m.line?.name ?? "Bus";
          const entry = markers.get(id);
          if (entry) {
            entry.marker.setLatLng(pos); // CSS-transitioned glide
            entry.marker.setIcon(liveBusIcon(name, lod));
          } else {
            const marker = L.marker(pos, {
              icon: liveBusIcon(name, lod),
              keyboard: false,
            }).addTo(map);
            marker.bindPopup(
              supplyBusPopup(id, name, marker, role === "government", () => {
                map.removeLayer(marker);
                markers.delete(id);
              }),
            );
            markers.set(id, { marker, name });
          }
        }
        for (const [id, { marker }] of markers) {
          if (!seen.has(id)) {
            map.removeLayer(marker);
            markers.delete(id);
          }
        }
        setLiveBusCount(visible.length);
      } catch {
        // network error / abort: keep last-known positions, retry next cycle
      }
    };

    const onMoveEnd = () => {
      // re-icon when crossing a zoom LOD threshold, then refetch the viewport
      const lod = lodFor(map.getZoom());
      if (lod !== lodRef.current) {
        lodRef.current = lod;
        for (const { marker, name } of markers.values()) marker.setIcon(liveBusIcon(name, lod));
      }
      if (moveTimer) clearTimeout(moveTimer);
      moveTimer = setTimeout(poll, 600);
    };

    void poll();
    const interval = setInterval(poll, TRANSIT_POLL_MS);
    map.on("moveend", onMoveEnd);

    return () => {
      cancelled = true;
      abort?.abort();
      clearInterval(interval);
      if (moveTimer) clearTimeout(moveTimer);
      map.off("moveend", onMoveEnd);
      for (const { marker } of markers.values()) map.removeLayer(marker);
      markers.clear();
    };
  }, [map, enabled, role, driverView, setLiveBusCount]);

  return null;
}

/** Broadcast-with-area: briefly tints the attached zone when an alert goes out. */
function AlertFlashLayer() {
  const flash = useAppStore((s) => s.alertFlash);
  const clearAlertFlash = useAppStore((s) => s.clearAlertFlash);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(clearAlertFlash, 4500);
    return () => clearTimeout(t);
  }, [flash, clearAlertFlash]);
  if (!flash) return null;
  return (
    <Polygon
      key={flash.nonce}
      interactive={false}
      positions={flash.polygon}
      pathOptions={{
        className: "alert-flash-path",
        color: "#b91c1c",
        weight: 2.5,
        fillColor: "#b91c1c",
        fillOpacity: 0.3,
      }}
    />
  );
}

function ClickHandler() {
  const role = useAppStore((s) => s.role);
  const mapMode = useAppStore((s) => s.mapMode);
  const setPendingPoint = useAppStore((s) => s.setPendingPoint);
  const setMapMode = useAppStore((s) => s.setMapMode);
  const setCommandMenu = useAppStore((s) => s.setCommandMenu);
  const addDraftPoint = useAppStore((s) => s.addDraftPoint);
  const completeMove = useAppStore((s) => s.completeMove);
  const setMyLocation = useAppStore((s) => s.setMyLocation);
  useMapEvents({
    click(e) {
      if (mapMode === "none") {
        if (role === "government") {
          setCommandMenu([e.latlng.lat, e.latlng.lng]);
        }
        return;
      }
      if (mapMode === "draw-blackout" || mapMode === "draw-alert-area") {
        addDraftPoint([e.latlng.lat, e.latlng.lng]);
        return; // keep drawing until Finish/Cancel
      }
      if (mapMode === "move-asset") {
        completeMove([e.latlng.lat, e.latlng.lng]);
        return;
      }
      if (mapMode === "set-my-location") {
        setMyLocation([e.latlng.lat, e.latlng.lng]);
        return;
      }
      if (mapMode === "pick-scenario") {
        const { pendingScenarioKind, startScenario, armScenario } = useAppStore.getState();
        if (pendingScenarioKind) startScenario(pendingScenarioKind, [e.latlng.lat, e.latlng.lng]);
        else armScenario(null);
        return;
      }
      if (mapMode === "pick-hub") {
        useAppStore.getState().placeHub([e.latlng.lat, e.latlng.lng]);
        return;
      }
      if (mapMode === "pick-blackspot") {
        const { pendingBlackSpotKind, addBlackSpot, armBlackSpot } = useAppStore.getState();
        if (pendingBlackSpotKind) {
          addBlackSpot({ kind: pendingBlackSpotKind, pos: [e.latlng.lat, e.latlng.lng] });
        } else {
          armBlackSpot(null);
        }
        return;
      }
      setPendingPoint([e.latlng.lat, e.latlng.lng]);
      setMapMode("none");
    },
  });
  return null;
}

function FlyController() {
  const map = useMap();
  const flyTo = useAppStore((s) => s.flyTo);
  useEffect(() => {
    if (flyTo) map.flyTo(flyTo.pos, flyTo.zoom ?? map.getZoom(), { duration: 0.8 });
  }, [flyTo, map]);
  return null;
}

/** Driver "my bus": the camera follows the vehicle like a nav app —
    centred on the bus, smooth pan on every telemetry tick. */
function FollowMyBus() {
  const map = useMap();
  const following = false;
  // primitive selector: only changes when my bus actually moves
  const posKey = useAppStore((s) => {
    if (s.role !== "government") return null;
    const b = s.buses.find((x) => x.id === s.currentBusId);
    return b ? `${b.pos[0]},${b.pos[1]}` : null;
  });

  // entering follow mode: jump to nav zoom once
  useEffect(() => {
    if (!following) return;
    const st = useAppStore.getState();
    const b = st.buses.find((x) => x.id === st.currentBusId);
    if (b) map.setView(b.pos, Math.max(map.getZoom(), 15), { animate: true });
  }, [following, map]);

  // every tick: keep the bus centred
  useEffect(() => {
    if (!posKey) return;
    const [lat, lng] = posKey.split(",").map(Number);
    map.panTo([lat, lng], { animate: true, duration: 0.6 });
  }, [posKey, map]);

  return null;
}

function CursorMode() {
  const map = useMap();
  const mapMode = useAppStore((s) => s.mapMode);
  useEffect(() => {
    const el = map.getContainer();
    el.style.cursor = mapMode === "none" ? "" : "crosshair";
  }, [map, mapMode]);
  return null;
}

function ZoomWatcher({ onZoom }: { onZoom: (z: number) => void }) {
  useMapEvents({
    zoomend(e) {
      onZoom(e.target.getZoom());
    },
  });
  return null;
}

/** Expand each heat point into itself + ONE small ring of interpolated
    sub-points — a quiet glow around real requests, not a city-wide paint
    job (the heatmap is a hint, the markers are the information). */
const LNG_SCALE = 1.65; // ~1/cos(52.5°), keeps the rings circular
function zonePoints(base: [number, number, number][]): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const [lat, lng, w] of base) {
    out.push([lat, lng, w * 0.7]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 2 * Math.PI;
      out.push([lat + Math.sin(a) * 0.001, lng + Math.cos(a) * 0.001 * LNG_SCALE, w * 0.3]);
    }
  }
  return out;
}

// ---------- main ----------
export default function MapView() {
  const {
    buses,
    lighthouses,
    citizens,
    demand,
    blackoutZones,
    layers,
    role,
    select,
    mapStyle,
    busRoutes,
    proposals,
    containers,
    carePoints,
    substations,
    depot,
    simulateSubstationFailure,
    guideRoute,
    draftPolygon,
    city,
    requestFlyTo,
    currentCitizenId,
    currentBusId,
    driverView,
    kritisSites,
    online,
    blackSpots,
    removeBlackSpot,
    mapMode,
    analysisHeatmap,
  } = useAppStore();
  const me = citizens.find((c) => c.id === currentCitizenId) ?? citizens[0];

  // citizen view = the phone app: only render what is within 4 km of me —
  // keeps the map calm and saves the device's resources
  const CITIZEN_RADIUS_KM = 4;
  const inMyRadius = (pos: LatLng) =>
    role !== "citizen" || !me || distanceKm(pos, me.pos) <= CITIZEN_RADIUS_KM;

  // driver "my bus" = Uber-style focus: only my own bus, my mission and the
  // fixed sites — no demand noise, no other vehicles
  const driverFocus = false;
  const myBus = buses.find((b) => b.id === currentBusId);
  const t = useT();

  const [zoom, setZoom] = useState(city.zoom);
  // slow clock for "visit overdue" checks (render must stay pure)
  const [nowTs, setNowTs] = useState(0);
  useEffect(() => {
    const tick = () => setNowTs(Date.now());
    const first = setTimeout(tick, 50);
    const t = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  // citizen (phone) view: never shrink markers to cryptic dots — the 4 km
  // radius keeps the count small, so full icons stay readable at any zoom
  const smallIcons = zoom < 12 && role !== "citizen";
  const busLod: BusLod =
    role === "citizen" ? (zoom >= 16 ? "3d" : "label") : lodForZoom(zoom);

  // priority scores per blackout zone (command only): drives the coloured
  // outline layer + rank badges so the worst-hit areas are targeted first
  const showPriority = layers.priority && role === "government";
  const zonePriorities = useMemo(
    () =>
      showPriority
        ? computeZonePriorities({
            blackoutZones,
            demand,
            carePoints,
            buses,
            lighthouses,
            containers,
            citizens,
          })
        : [],
    [showPriority, blackoutZones, demand, carePoints, buses, lighthouses, containers, citizens],
  );
  const prioByZone = useMemo(
    () => new Map(zonePriorities.map((p) => [p.zoneId, p])),
    [zonePriorities],
  );

  const heatPoints = useMemo<[number, number, number][]>(
    () =>
      zonePoints(
        demand
          .filter((d) => !d.resolved)
          .map((d) => [d.pos[0], d.pos[1], demandPriorityWeight(d, citizens) / 4]),
      ),
    [demand, citizens],
  );

  // AI site analysis: everything usable folded into ONE advisory heat
  // picture (households, open demand, black spots) — the hotspots without
  // a hub are where the human should place one
  const analysisPoints = useMemo<[number, number, number][]>(() => {
    if (!analysisHeatmap) return [];
    const pts: [number, number, number][] = [];
    for (const c of citizens) pts.push([c.pos[0], c.pos[1], Math.min(3, c.householdSize) * 0.5]);
    for (const d of demand) {
      if (!d.resolved) pts.push([d.pos[0], d.pos[1], (d.count ?? 1) * 1.4]);
    }
    for (const b of blackSpots) pts.push([b.pos[0], b.pos[1], 2.5]);
    return pts;
  }, [analysisHeatmap, citizens, demand, blackSpots]);

  // population grid: bin households into ~500 m cells, opacity = density
  const populationCells = useMemo(() => {
    const cells = new Map<string, { lat: number; lng: number; w: number }>();
    for (const c of citizens) {
      const i = Math.floor(c.pos[0] / POP_CELL_LAT);
      const j = Math.floor(c.pos[1] / POP_CELL_LNG);
      const key = `${i}:${j}`;
      const cell = cells.get(key) ?? { lat: i * POP_CELL_LAT, lng: j * POP_CELL_LNG, w: 0 };
      cell.w += c.householdSize;
      cells.set(key, cell);
    }
    const max = Math.max(1, ...[...cells.values()].map((c) => c.w));
    return [...cells.values()].map((c) => ({ ...c, f: c.w / max }));
  }, [citizens]);

  const routeColor = mapStyle === "satellite" ? "#ffffff" : "#18181b";

  return (
    <MapContainer
      center={city.center}
      zoom={city.zoom}
      zoomControl={false}
      className="h-full w-full"
      preferCanvas
    >
      {mapStyle === "satellite" ? (
        <>
          <TileLayer
            key="esri"
            attribution="Imagery © Esri"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
          {/* label overlay for orientation on satellite imagery */}
          <TileLayer
            key="labels"
            url="https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png"
            opacity={0.9}
          />
        </>
      ) : (
        <TileLayer
          key="osm"
          attribution="© OpenStreetMap contributors"
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
      )}

      <ClickHandler />
      <FlyController />
      <FollowMyBus />
      <CursorMode />
      <RouteFetcher />
      <ZoomWatcher onZoom={setZoom} />
      <LiveTransitLayer />
      <AlertFlashLayer />

      {/* blackout zones — with the priority layer on, the outline colour and
          fill intensity encode the zone's rank so command targets worst first.
          While ANY placement mode is armed (set location, hub, black spot …)
          the polygons let clicks fall through to the map — otherwise you
          could never place anything INSIDE a crisis area */}
      {layers.blackout &&
        blackoutZones.map((z) => {
          const p = prioByZone.get(z.id);
          return (
            <Polygon
              key={`${z.id}${p ? `-p${p.rank}` : ""}-${mapMode !== "none" || role !== "government" ? "i0" : "i1"}`}
              interactive={mapMode === "none" && role === "government"}
              positions={z.polygon}
              pathOptions={
                p
                  ? {
                      color: TIER_HEX[p.tier],
                      weight: p.rank === 1 ? 3.5 : 2.5,
                      fillColor: TIER_HEX[p.tier],
                      fillOpacity: 0.08 + (p.score / 100) * 0.18,
                    }
                  : {
                      color: STATUS_HEX[z.severity],
                      weight: 1.5,
                      fillColor: STATUS_HEX[z.severity],
                      fillOpacity: 0.1,
                      dashArray: "6 6",
                    }
              }
            >
              <Popup>
                <b>{z.name}</b>
                {p && (
                  <>
                    <br />
                    <span style={{ color: TIER_HEX[p.tier], fontWeight: 700 }}>
                      {t("prio.rank", { n: p.rank })} · {t("prio.score")} {p.score}/100
                    </span>
                  </>
                )}
                <br />~{z.populationEst.toLocaleString()} {t("prio.affected")}
                {p && (
                  <>
                    <br />
                    {t("prio.requests", { n: p.openRequests })}
                    {p.medicalRequests > 0 ? ` (${p.medicalRequests} ${t("prio.medical")})` : ""}
                    <br />
                    {t("prio.responders", { n: p.responders })}
                  </>
                )}
              </Popup>
            </Polygon>
          );
        })}

      {/* priority rank badges at the zone centres */}
      {layers.blackout &&
        zonePriorities.map((p) => (
          <Marker
            key={`prio-${p.zoneId}`}
            position={p.centroid}
            icon={priorityBadgeIcon(p.rank, p.populationEst, TIER_HEX[p.tier])}
            zIndexOffset={500}
          >
            <Popup>
              <b>{p.name}</b>
              <br />
              <span style={{ color: TIER_HEX[p.tier], fontWeight: 700 }}>
                {t("prio.rank", { n: p.rank })} · {t("prio.score")} {p.score}/100
              </span>
              <br />~{p.populationEst.toLocaleString()} {t("prio.affected")}
              <br />
              {t("prio.requests", { n: p.openRequests })}
              {p.medicalRequests > 0 ? ` (${p.medicalRequests} ${t("prio.medical")})` : ""}
              <br />
              {t("prio.responders", { n: p.responders })}
            </Popup>
          </Marker>
        ))}

      {/* blackout editor: rubber-band draft polygon */}
      {draftPolygon.length > 0 && (
        <>
          {draftPolygon.length >= 3 ? (
            <Polygon
              positions={draftPolygon}
              pathOptions={{
                color: "#b91c1c",
                weight: 2,
                dashArray: "5 5",
                fillColor: "#b91c1c",
                fillOpacity: 0.08,
              }}
            />
          ) : (
            <Polyline
              positions={draftPolygon}
              pathOptions={{ color: "#b91c1c", weight: 2, dashArray: "5 5" }}
            />
          )}
          {draftPolygon.map((p, i) => (
            <Marker key={`draft-${i}`} position={p} icon={DRAFT_VERTEX_ICON} interactive={false} />
          ))}
        </>
      )}

      {/* demand heatmap — a subtle glow, not a paint job; command only */}
      {layers.heatmap && !driverFocus && role !== "citizen" && (
        <HeatLayer points={heatPoints} gradient={DEMAND_GRADIENT} radius={26} blur={20} minOpacity={0.06} />
      )}

      {/* AI site-analysis overlay (advisory): where would hubs sit best */}
      {analysisHeatmap && role === "government" && (
        <HeatLayer
          points={analysisPoints}
          gradient={ANALYSIS_GRADIENT}
          radius={44}
          blur={34}
          minOpacity={0.12}
        />
      )}

      {/* population density as a raster grid — stays readable under the
          warm demand heatmap when both layers are on */}
      {layers.population &&
        populationCells.map((c) => (
          <Rectangle
            key={`pop-${c.lat.toFixed(4)}-${c.lng.toFixed(4)}`}
            bounds={[
              [c.lat, c.lng],
              [c.lat + POP_CELL_LAT, c.lng + POP_CELL_LNG],
            ]}
            interactive={false}
            pathOptions={{
              color: POP_COLOR,
              weight: 0.8,
              opacity: 0.25 + c.f * 0.35,
              fillColor: POP_COLOR,
              fillOpacity: 0.06 + c.f * 0.3,
            }}
          />
        ))}

      {/* demand markers — command only; the citizen phone stays clean */}
      {layers.heatmap &&
        !driverFocus &&
        role !== "citizen" &&
        demand
          .filter((d) => !d.resolved)
          .map((d) => (
            <Marker
              key={d.id}
              position={d.pos}
              icon={demandIcon(d)}
              eventHandlers={{ click: () => select({ kind: "demand", id: d.id }) }}
            />
          ))}

      {/* citizens (government sees all; others see their own) */}
      {layers.citizens &&
        role === "government" &&
        citizens.map((c) => (
          <Marker
            key={c.id}
            position={c.pos}
            icon={citizenIcon(c)}
            eventHandlers={{ click: () => select({ kind: "citizen", id: c.id }) }}
          />
        ))}

      {/* my own position (citizen view): waving figure + 4 km action radius */}
      {role === "citizen" && me && (
        <>
          <Circle
            center={me.pos}
            radius={CITIZEN_RADIUS_KM * 1000}
            interactive={false}
            pathOptions={{
              color: "#2563eb",
              weight: 1.2,
              dashArray: "6 8",
              fillColor: "#2563eb",
              fillOpacity: 0.03,
            }}
          />
          <Marker position={me.pos} icon={meIcon()} zIndexOffset={600}>
            <Popup>
              <b>{me.name}</b>
            </Popup>
          </Marker>
        </>
      )}

      {/* lighthouses & shelters (compact dots when zoomed out) */}
      {layers.lighthouses &&
        lighthouses.filter((l) => inMyRadius(l.pos)).map((lhx) => (
          <Marker
            key={`${lhx.id}-${smallIcons ? "s" : "l"}`}
            position={lhx.pos}
            icon={lighthouseIcon(lhx, smallIcons)}
            eventHandlers={{ click: () => select({ kind: "lighthouse", id: lhx.id }) }}
          >
            <Popup>
              <b>{lhx.name}</b>
              <br />
              {lhx.type === "shelter"
                ? "Public shelter (bunker)"
                : lhx.type === "citizen"
                  ? "Citizen safe space (private)"
                  : "Official lighthouse (BBK Katastrophenleuchtturm)"}
              <br />
              {lhx.type === "official" && lhx.catchmentResidents
                ? `Catchment ≈ ${lhx.catchmentResidents.toLocaleString()} residents · ${lhx.services.join(", ")}`
                : `${lhx.occupancy}/${lhx.capacity} · ${lhx.services.join(", ")}`}
            </Popup>
          </Marker>
        ))}

      {/* Conterbase container modules */}
      {layers.containers &&
        containers.filter((c) => inMyRadius(c.pos)).map((c) => (
          <Marker
            key={`${c.id}-${smallIcons ? "s" : "l"}`}
            position={c.pos}
            icon={containerIcon(c, smallIcons)}
            eventHandlers={{ click: () => select({ kind: "container", id: c.id }) }}
          >
            <Popup>
              <b>{c.name}</b> — Conterbase {c.model}
              <br />
              Mobile support module · {c.chargingLockers.total - c.chargingLockers.inUse}/
              {c.chargingLockers.total} lockers free
              <br />
              {c.satcom ? "Satellite uplink · " : ""}
              {c.services.join(", ")}
            </Popup>
          </Marker>
        ))}

      {/* in-app pedestrian guidance (citizen phone view only) */}
      {guideRoute && role === "citizen" && (
        <Polyline
          positions={
            guideRoute.mode === "street" && guideRoute.points
              ? guideRoute.points
              : [guideRoute.from, guideRoute.targetPos]
          }
          pathOptions={
            guideRoute.mode === "street"
              ? { color: "#2563eb", weight: 4, opacity: 0.85 }
              : { color: "#2563eb", weight: 3, opacity: 0.8, dashArray: "6 8" }
          }
        />
      )}

      {/* AI-proposed sites (lighthouse activations + container placements) */}
      {proposals.map((p) => (
        <Marker
          key={p.id}
          position={p.pos}
          icon={p.kind === "container" ? PROPOSAL_CONTAINER_ICON : PROPOSAL_ICON}
        >
          <Popup>
            <b>AI proposal — {p.name}</b>
            {p.kind === "container" && (
              <>
                <br />
                Conterbase {p.model ?? "C2 Smart"} container module
              </>
            )}
            <br />
            {p.reason}
            <br />
            <span style={{ color: "#71717a" }}>Approve or dismiss in Command Actions.</span>
          </Popup>
        </Marker>
      ))}

      {/* care points (dispatcher targets) — citizens only see the OPEN hubs
          within their action radius, not every dispatch target in the city */}
      {layers.carePoints &&
        carePoints
          .filter((c) => {
            if (driverFocus) return c.id === myBus?.assignedCarePointId;
            if (role === "citizen") return c.status !== "served" && inMyRadius(c.pos);
            return true;
          })
          .map((c) => (
          <Marker
            key={`${c.id}-${c.status}-${c.isHub ? "h" : "n"}-${c.servedBy.length}`}
            position={c.pos}
            icon={carePointIcon(c)}
            // hubs render ABOVE the parked bus icons — the house must win
            zIndexOffset={c.isHub ? 750 : 400}
            eventHandlers={{ click: () => select({ kind: "carepoint", id: c.id }) }}
          >
            <Popup>
              <b>{c.name}</b>
              {c.isHub ? ` — ${t("cp.hubBadge")}` : ""}
              <br />
              {(() => {
                const hs = hubState(c, buses);
                return (
                  <span style={{ color: STATUS_HEX[HUB_STATE_STATUS[hs]], fontWeight: 600 }}>
                    {t(`hub.state.${hs}`)}
                  </span>
                );
              })()}
              {" · "}
              {t("hub.crew", { n: c.servedBy.length })}
              <br />
              {c.status === "served"
                ? t("cp.expected", { n: c.needTotal })
                : t("cp.expected", { n: c.needScore })}
            </Popup>
          </Marker>
        ))}

      {/* black spots: care homes / hospitals — immobile people, patrols
          come to them (command role) */}
      {role === "government" &&
        blackSpots.map((s) => {
          const overdue = !s.lastVisit || (nowTs > 0 && nowTs - s.lastVisit > 240_000);
          return (
            <Marker
              key={`${s.id}-${overdue}`}
              position={s.pos}
              icon={blackSpotIcon(s.kind, overdue)}
              zIndexOffset={650}
            >
              <Popup>
                <b>{s.name}</b>
                <br />
                {t(`bs.${s.kind}`)} — {t("bs.note")}
                <br />
                {s.lastVisit
                  ? `${t("bs.lastVisit")}: ${new Date(s.lastVisit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`
                  : t("bs.noVisit")}
                <br />
                <button
                  onClick={() => removeBlackSpot(s.id)}
                  style={{
                    marginTop: 6,
                    padding: "4px 10px",
                    borderRadius: 8,
                    background: "#f4f4f5",
                    border: "1px solid #d4d4d8",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  {t("bs.remove")}
                </button>
              </Popup>
            </Marker>
          );
        })}

      {/* grid substations (command role: click -> simulate failure) */}
      {layers.infra &&
        role === "government" &&
        substations.map((s) => (
          <Marker
            key={`${s.id}-${s.failed ? "f" : "ok"}`}
            position={s.pos}
            icon={substationIcon(!!s.failed)}
          >
            <Popup>
              <b>{s.name}</b>
              <br />
              {s.failed ? t("infra.failed") : t("infra.substation")}
              {!s.failed && (
                <button
                  onClick={() => simulateSubstationFailure(s.id)}
                  style={{
                    display: "block",
                    marginTop: 8,
                    padding: "5px 12px",
                    borderRadius: 8,
                    background: "#b91c1c",
                    color: "#ffffff",
                    fontSize: 11,
                    fontWeight: 600,
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  {t("infra.simulate")}
                </button>
              )}
            </Popup>
          </Marker>
        ))}

      {/* critical infrastructure: hospitals / waterworks / fuel (command) */}
      {layers.kritis &&
        role === "government" &&
        kritisSites.map((k) => (
          <Marker key={k.id} position={k.pos} icon={kritisIcon(k.kind)}>
            <Popup>
              <b>{k.name}</b>
              <br />
              {k.kind === "hospital"
                ? "Krankenhaus (KRITIS)"
                : k.kind === "water"
                  ? "Wasserwerk (KRITIS)"
                  : "Tankstelle (KRITIS)"}
            </Popup>
          </Marker>
        ))}

      {/* HQ depot (refill point for the fleet) */}
      {layers.buses && (
        <Marker position={depot.pos} icon={depotIcon()}>
          <Popup>
            <b>{depot.name}</b>
            <br />
            {t("depot.refill")}
          </Popup>
        </Marker>
      )}

      {/* street routes of enroute buses — the driver's own route renders
          like a nav app: solid blue and thick; others stay subtle */}
      {layers.buses &&
        buses
          .filter(
            (b) =>
              b.status === "enroute" &&
              busRoutes[b.id] &&
              (!driverFocus || b.id === currentBusId),
          )
          .map((b) => {
            const r = busRoutes[b.id];
            const remaining = [b.pos, ...r.points.slice(r.idx)];
            const mine = false;
            return (
              <Polyline
                key={`route-${b.id}`}
                positions={remaining}
                pathOptions={
                  mine
                    ? { color: "#2563eb", weight: 6, opacity: 0.9 }
                    : { color: routeColor, weight: 2, opacity: 0.6, dashArray: "4 6" }
                }
              />
            );
          })}

      {/* BEACON fleet buses (zoom LOD: dot -> labelled icon -> animated 3D) */}
      {layers.buses &&
        buses
          .filter((b) => (driverFocus ? b.id === currentBusId : inMyRadius(b.pos)))
          .map((b) => (
          <Marker
            key={`${b.id}-${busLod}`}
            position={b.pos}
            icon={busIcon(b, busLod)}
            eventHandlers={{
              click: () => {
                select({ kind: "bus", id: b.id });
                requestFlyTo(b.pos, Math.max(zoom, 15));
              },
            }}
          >
            <Popup>
              <b>{b.callsign}</b> — {BUS_STATUS[b.status].label}
              <br />
              {b.occupancy}/{b.capacity} aboard · fuel {b.fuelPct}%
              <br />
              {(() => {
                const cs = busCommState(b, online);
                return (
                  <>
                    Beacon Wi-Fi:{" "}
                    <span style={{ color: STATUS_HEX[COMM_STATE_STATUS[cs]], fontWeight: 600 }}>
                      {t(`comm.${cs}`)}
                    </span>
                  </>
                );
              })()}
            </Popup>
          </Marker>
        ))}
    </MapContainer>
  );
}
