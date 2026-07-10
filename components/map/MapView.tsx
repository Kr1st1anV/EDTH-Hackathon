"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Polyline,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.heat";
import { useAppStore, resolveBusTarget } from "@/store/useAppStore";
import { STATUS_HEX, busStatusColor, BUS_STATUS, URGENCY } from "@/lib/status";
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
} from "@/components/map/markerIcons";
import type {
  Bus,
  Lighthouse,
  Citizen,
  DemandRequest,
  ContainerUnit,
  LatLng,
  CarePoint,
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
  html: `<span style="display:block;width:11px;height:11px;border-radius:50%;background:#b91c1c;border:2px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.4);"></span>`,
});

function citizenIcon(c: Citizen) {
  const danger = (c.safeDays ?? 0) < 1;
  const color = danger ? STATUS_HEX.crit : c.vulnerable ? STATUS_HEX.warn : "#71717a";
  return cachedIcon(`cit-${color}`, () =>
    L.divIcon({
      className: "beacon-marker",
      iconSize: [14, 14],
      iconAnchor: [7, 7],
      html: `<div style="width:11px;height:11px;border-radius:50%;background:${color};border:1.5px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.35);"></div>`,
    }),
  );
}

function carePointIcon(c: CarePoint) {
  const size = c.isHub ? 40 : 28;
  return cachedIcon(`cp-${c.status}-${c.isHub ? "hub" : "std"}`, () =>
    L.divIcon({
      className: "beacon-marker carepoint-marker",
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2],
      html: carePointHtml(c.status, !!c.isHub),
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

// cooler blue -> purple gradient for the population layer
const POPULATION_GRADIENT: Record<number, string> = {
  0.2: "#93c5fd",
  0.45: "#818cf8",
  0.7: "#a78bfa",
  1: "#7c3aed",
};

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

// ---------- live VBB/BVG transit layer ----------
const BERLIN_BBOX = { north: 52.68, west: 13.08, south: 52.33, east: 13.76 };
const TRANSIT_POLL_MS = 20_000;
const VBB_BLUE = "#2563eb";

function liveBusIcon(name: string, lod: BusLod): L.DivIcon {
  if (lod === "dot") {
    return cachedIcon("vbb-dot", () =>
      L.divIcon({
        className: "beacon-marker live-bus-marker",
        iconSize: [10, 10],
        iconAnchor: [5, 5],
        html: `<span style="display:block;width:8px;height:8px;border-radius:50%;background:${VBB_BLUE};border:1.3px solid #ffffff;box-shadow:0 0 3px rgba(0,0,0,.45);"></span>`,
      }),
    );
  }
  if (lod === "label") {
    return cachedIcon(`vbb-label-${name}`, () =>
      L.divIcon({
        className: "beacon-marker live-bus-marker",
        iconSize: [46, 14],
        iconAnchor: [23, 7],
        html: `
        <div style="display:flex;align-items:center;justify-content:center;gap:3px;">
          <span style="width:10px;height:10px;border-radius:50%;background:${VBB_BLUE};border:1.5px solid #ffffff;box-shadow:0 0 3px rgba(0,0,0,.45);flex-shrink:0;"></span>
          <span style="font-size:9px;font-weight:700;line-height:1.3;color:#ffffff;background:${VBB_BLUE};border-radius:4px;padding:0 3px;box-shadow:0 1px 2px rgba(0,0,0,.3);white-space:nowrap;">${name}</span>
        </div>`,
      }),
    );
  }
  // close zoom: animated side-view bus with the line number
  return cachedIcon(`vbb-3d-${name}`, () =>
    L.divIcon({
      className: "beacon-marker live-bus-marker",
      iconSize: [52, 44],
      iconAnchor: [26, 24],
      html: bus3dHtml({ color: VBB_BLUE, name, driving: true, flip: false, size: 46 }),
    }),
  );
}

/** Popup content for a live bus: command can requisition it as a care bus.
    Plain DOM because these markers are imperative leaflet objects. */
function requisitionPopup(
  tripId: string,
  name: string,
  marker: L.Marker,
  onRequisitioned: () => void,
): HTMLElement {
  const lang = useAppStore.getState().lang;
  const el = document.createElement("div");
  const title = document.createElement("b");
  title.textContent = `${translate(lang, "rq.line")} ${name} · VBB`;
  el.appendChild(title);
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
  return el;
}

/** Live VBB/BVG buses from the free transport.rest radar API.
    Imperative leaflet markers: positions glide via CSS transition, the layer
    keeps last-known dots on fetch errors and never crashes the map.
    In command role each dot can be requisitioned into the care fleet. */
function LiveTransitLayer() {
  const map = useMap();
  const enabled = useAppStore((s) => s.layers.transit);
  const role = useAppStore((s) => s.role);
  const setLiveBusCount = useAppStore((s) => s.setLiveBusCount);
  const markersRef = useRef<Map<string, { marker: L.Marker; name: string }>>(new Map());
  const lodRef = useRef<BusLod>("dot");

  useEffect(() => {
    const markers = markersRef.current;
    if (!enabled) {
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
        const useBerlin = map.getZoom() <= 11;
        const b = useBerlin
          ? BERLIN_BBOX
          : {
              north: map.getBounds().getNorth(),
              west: map.getBounds().getWest(),
              south: map.getBounds().getSouth(),
              east: map.getBounds().getEast(),
            };
        const url = `https://v6.bvg.transport.rest/radar?north=${b.north}&west=${b.west}&south=${b.south}&east=${b.east}&results=250&duration=30&frames=0`;
        const res = await fetch(url, { signal: ac.signal });
        if (!res.ok) throw new Error(`radar ${res.status}`);
        const data = (await res.json()) as {
          movements?: {
            tripId?: string;
            direction?: string;
            line?: { name?: string; product?: string };
            location?: { latitude?: number; longitude?: number };
          }[];
        };
        if (cancelled) return;

        // tripId is the only stable per-vehicle key. Movements without one
        // are dropped: a line|direction fallback merges two different
        // vehicles into one marker, which then "flies" back and forth.
        // Requisitioned vehicles left the line service -> hide their dots.
        const requisitioned = useAppStore.getState().requisitionedTripIds;
        const buses = (data.movements ?? []).filter(
          (m) =>
            m?.line?.product === "bus" &&
            m.tripId &&
            m.location?.latitude &&
            m.location?.longitude &&
            !requisitioned.includes(m.tripId),
        );
        const lod = lodForZoom(map.getZoom());
        lodRef.current = lod;
        const seen = new Set<string>();
        for (const m of buses) {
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
              interactive: role === "government",
              keyboard: false,
            }).addTo(map);
            if (role === "government") {
              marker.bindPopup(
                requisitionPopup(id, name, marker, () => {
                  map.removeLayer(marker);
                  markers.delete(id);
                }),
              );
            }
            markers.set(id, { marker, name });
          }
        }
        for (const [id, { marker }] of markers) {
          if (!seen.has(id)) {
            map.removeLayer(marker);
            markers.delete(id);
          }
        }
        setLiveBusCount(buses.length);
      } catch {
        // network error / abort: keep last-known positions, retry next cycle
      }
    };

    const onMoveEnd = () => {
      // re-icon when crossing a zoom LOD threshold, then refetch the viewport
      const lod = lodForZoom(map.getZoom());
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
  }, [map, enabled, role, setLiveBusCount]);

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
  const mapMode = useAppStore((s) => s.mapMode);
  const setPendingPoint = useAppStore((s) => s.setPendingPoint);
  const setMapMode = useAppStore((s) => s.setMapMode);
  const addDraftPoint = useAppStore((s) => s.addDraftPoint);
  useMapEvents({
    click(e) {
      if (mapMode === "none") return;
      if (mapMode === "draw-blackout" || mapMode === "draw-alert-area") {
        addDraftPoint([e.latlng.lat, e.latlng.lng]);
        return; // keep drawing until Finish/Cancel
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

/** Expand each heat point into itself + two concentric rings of interpolated
    sub-points so neighboring points fuse into organic, zone-shaped areas
    instead of reading as blobs around individual markers. */
const LNG_SCALE = 1.65; // ~1/cos(52.5°), keeps the rings circular
function zonePoints(base: [number, number, number][]): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const [lat, lng, w] of base) {
    out.push([lat, lng, w * 0.85]);
    for (const [r, f, n] of [
      [0.0013, 0.45, 6],
      [0.0026, 0.22, 8],
    ] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 * Math.PI + (n === 8 ? Math.PI / 8 : 0);
        out.push([lat + Math.sin(a) * r, lng + Math.cos(a) * r * LNG_SCALE, w * f]);
      }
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
  } = useAppStore();
  const t = useT();

  const [zoom, setZoom] = useState(city.zoom);
  const smallIcons = zoom < 12;
  const busLod = lodForZoom(zoom);

  const heatPoints = useMemo<[number, number, number][]>(
    () =>
      zonePoints(
        demand
          .filter((d) => !d.resolved)
          .map((d) => [d.pos[0], d.pos[1], URGENCY[d.urgency].weight]),
      ),
    [demand],
  );

  const populationPoints = useMemo<[number, number, number][]>(
    () => zonePoints(citizens.map((c) => [c.pos[0], c.pos[1], Math.min(1, c.householdSize / 5)])),
    [citizens],
  );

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
      <CursorMode />
      <RouteFetcher />
      <ZoomWatcher onZoom={setZoom} />
      <LiveTransitLayer />
      <AlertFlashLayer />

      {/* blackout zones */}
      {layers.blackout &&
        blackoutZones.map((z) => (
          <Polygon
            key={z.id}
            positions={z.polygon}
            pathOptions={{
              color: STATUS_HEX[z.severity],
              weight: 1.5,
              fillColor: STATUS_HEX[z.severity],
              fillOpacity: 0.1,
              dashArray: "6 6",
            }}
          >
            <Popup>
              <b>{z.name}</b>
              <br />~{z.populationEst.toLocaleString()} people affected
            </Popup>
          </Polygon>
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

      {/* demand heatmap (zone-style coverage) */}
      {layers.heatmap && (
        <HeatLayer points={heatPoints} gradient={DEMAND_GRADIENT} radius={55} blur={45} minOpacity={0.15} />
      )}

      {/* population density (heat only — cluster badges removed by request) */}
      {layers.population && (
        <HeatLayer
          points={populationPoints}
          gradient={POPULATION_GRADIENT}
          radius={60}
          blur={50}
          minOpacity={0.25}
        />
      )}

      {/* demand markers */}
      {layers.heatmap &&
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

      {/* lighthouses & shelters (compact dots when zoomed out) */}
      {layers.lighthouses &&
        lighthouses.map((lhx) => (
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
        containers.map((c) => (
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

      {/* in-app pedestrian guidance */}
      {guideRoute && (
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

      {/* care points (dispatcher targets) */}
      {layers.carePoints &&
        carePoints.map((c) => (
          <Marker
            key={`${c.id}-${c.status}-${c.isHub ? "h" : "n"}`}
            position={c.pos}
            icon={carePointIcon(c)}
            eventHandlers={{ click: () => select({ kind: "carepoint", id: c.id }) }}
          >
            <Popup>
              <b>{c.name}</b>
              {c.isHub ? ` — ${t("cp.hubBadge")}` : ""}
              <br />
              {t(`cp.${c.status}`)} ·{" "}
              {c.status === "served"
                ? t("cp.expected", { n: c.needTotal })
                : t("cp.expected", { n: c.needScore })}
            </Popup>
          </Marker>
        ))}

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

      {/* street routes of enroute buses */}
      {layers.buses &&
        buses
          .filter((b) => b.status === "enroute" && busRoutes[b.id])
          .map((b) => {
            const r = busRoutes[b.id];
            const remaining = [b.pos, ...r.points.slice(r.idx)];
            return (
              <Polyline
                key={`route-${b.id}`}
                positions={remaining}
                pathOptions={{ color: routeColor, weight: 2, opacity: 0.6, dashArray: "4 6" }}
              />
            );
          })}

      {/* BEACON fleet buses (zoom LOD: dot -> labelled icon -> animated 3D) */}
      {layers.buses &&
        buses.map((b) => (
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
            </Popup>
          </Marker>
        ))}
    </MapContainer>
  );
}
