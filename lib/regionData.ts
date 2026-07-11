import type { BlackoutZone, LatLng, Lighthouse, Substation, ContainerUnit, KritisSite } from "./types";

// ============================================================
// Real-region data loader. When the user searches a region, the
// demo is rebuilt from live OpenStreetMap data instead of
// geometrically shifting the Berlin seed:
//   - Nominatim: region boundary, population, suburb polygons
//   - Overpass:  townhalls / fire stations / schools (lighthouse
//     sites), bunkers & emergency shelters, substations, stations,
//     bus stops — all at their real coordinates, so nothing ever
//     lands in water or keeps a Berlin name.
// ============================================================

export interface RegionInfo {
  name: string;
  center: LatLng;
  population: number | null;
  areaKm2: number | null;
  boundary: LatLng[] | null;
  radiusKm: number;
  zoom: number;
}

export interface RegionAssets {
  officials: Lighthouse[]; // real townhalls / fire stations / schools
  shelters: Lighthouse[]; // real bunkers / emergency shelters / gym-hall Notunterkünfte
  substations: Substation[];
  containers: ContainerUnit[];
  depot: { name: string; pos: LatLng } | null;
  busStops: { name: string; pos: LatLng; lines: string | null }[];
  blackoutZones: BlackoutZone[]; // real suburb boundaries where available
  /** real, not-yet-activated sites the AI proposes as alternative lighthouses */
  reserveSites: { name: string; pos: LatLng }[];
  /** real bus line numbers of the region (OSM route=bus relations) */
  lineRefs: string[];
  /** real critical infrastructure: hospitals, waterworks, fuel stations */
  kritis: KritisSite[];
}

// ---- deterministic PRNG (same region -> same picture) --------
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clampN = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function distKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function polygonAreaKm2(ring: LatLng[]): number {
  if (ring.length < 3) return 0;
  const kmLat = 111;
  const kmLng = 111 * Math.cos((ring[0][0] * Math.PI) / 180);
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [y1, x1] = ring[i];
    const [y2, x2] = ring[(i + 1) % ring.length];
    a += x1 * kmLng * y2 * kmLat - x2 * kmLng * y1 * kmLat;
  }
  return Math.abs(a) / 2;
}

function simplifyRing(ring: LatLng[], maxPts = 70): LatLng[] {
  if (ring.length <= maxPts) return ring;
  const step = Math.ceil(ring.length / maxPts);
  return ring.filter((_, i) => i % step === 0);
}

// GeoJSON -> largest outer ring as [lat, lng][]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function outerRing(geo: any): LatLng[] | null {
  if (!geo) return null;
  let rings: [number, number][][] = [];
  if (geo.type === "Polygon") rings = [geo.coordinates?.[0] ?? []];
  else if (geo.type === "MultiPolygon")
    rings = (geo.coordinates ?? []).map((p: [number, number][][]) => p[0]);
  else return null;
  let best: LatLng[] | null = null;
  let bestA = 0;
  for (const r of rings) {
    if (!r || r.length < 4) continue;
    const ring = r.map(([lng, lat]) => [lat, lng] as LatLng);
    const a = polygonAreaKm2(ring);
    if (a > bestA) {
      bestA = a;
      best = ring;
    }
  }
  return best;
}

/** Urban density estimate: admin areas include forests/fields, so the
    built-up density is well above population/adminArea. */
export function estimateDensity(info: Pick<RegionInfo, "population" | "areaKm2">): number {
  if (info.population && info.areaKm2 && info.areaKm2 > 0.5) {
    return clampN(Math.round((info.population / info.areaKm2) * 2.2), 1500, 14000);
  }
  return 4000;
}

// ---- Nominatim ------------------------------------------------
const NOMINATIM = "https://nominatim.openstreetmap.org";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastNominatim = 0;
/** Nominatim usage policy: max 1 request/s. */
async function nominatim(path: string): Promise<unknown> {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await sleep(wait);
  lastNominatim = Date.now();
  const res = await fetch(`${NOMINATIM}${path}`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  return res.json();
}

export async function lookupRegion(
  name: string,
  center: LatLng,
  osm?: { type: string; id: number },
): Promise<RegionInfo> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let r: any = null;
  if (osm) {
    try {
      const prefix = osm.type === "relation" ? "R" : osm.type === "way" ? "W" : "N";
      const data = (await nominatim(
        `/lookup?format=jsonv2&extratags=1&polygon_geojson=1&osm_ids=${prefix}${osm.id}`,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      )) as any[];
      r = data?.[0] ?? null;
    } catch {
      r = null;
    }
  }
  if (!r) {
    try {
      const data = (await nominatim(
        `/search?format=jsonv2&extratags=1&polygon_geojson=1&limit=1&q=${encodeURIComponent(name)}`,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      )) as any[];
      r = data?.[0] ?? null;
    } catch {
      r = null;
    }
  }

  const boundaryFull = r ? outerRing(r.geojson) : null;
  const areaKm2 = boundaryFull ? polygonAreaKm2(boundaryFull) : null;
  const population = r?.extratags?.population ? parseInt(r.extratags.population, 10) || null : null;
  let radiusKm = 4;
  if (r?.boundingbox) {
    const [s, n, w, e] = r.boundingbox.map(parseFloat);
    const spanKm = Math.max((n - s) * 111, (e - w) * 111 * Math.cos((center[0] * Math.PI) / 180));
    radiusKm = clampN(spanKm / 2, 2.5, 8);
  }
  const zoom = areaKm2 == null ? 13 : areaKm2 > 250 ? 11 : areaKm2 > 50 ? 12 : 13;
  return {
    name,
    center: r ? [parseFloat(r.lat), parseFloat(r.lon)] : center,
    population,
    areaKm2,
    boundary: boundaryFull ? simplifyRing(boundaryFull) : null,
    radiusKm,
    zoom,
  };
}

// ---- Overpass -------------------------------------------------
const OVERPASS_HOSTS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

interface OsmElement {
  id: string;
  pos: LatLng;
  tags: Record<string, string>;
}

async function fetchOverpassElements(
  info: RegionInfo,
): Promise<{ elements: OsmElement[]; lineRefs: string[] }> {
  const r = Math.round(info.radiusKm * 1000);
  const [la, lo] = info.center;
  const q = `[out:json][timeout:25];
(
  nwr["amenity"="townhall"](around:${r},${la},${lo});
  nwr["amenity"="fire_station"](around:${r},${la},${lo});
  nwr["amenity"="community_centre"](around:${r},${la},${lo});
  nwr["amenity"="school"](around:${r},${la},${lo});
  nwr["leisure"="sports_centre"](around:${r},${la},${lo});
  nwr["emergency"="shelter"](around:${r},${la},${lo});
  nwr["building"="bunker"](around:${r},${la},${lo});
  nwr["military"="bunker"](around:${r},${la},${lo});
  nwr["power"="substation"](around:${r},${la},${lo});
  nwr["amenity"="hospital"](around:${r},${la},${lo});
  nwr["man_made"="water_works"](around:${r},${la},${lo});
  nwr["amenity"="fuel"](around:${r},${la},${lo});
  nwr["railway"="station"](around:${r},${la},${lo});
  nwr["amenity"="bus_station"](around:${r},${la},${lo});
  node["place"~"^(suburb|quarter|neighbourhood|village|town)$"](around:${Math.round(r * 1.2)},${la},${lo});
);
out center 600;
node["highway"="bus_stop"]["name"](around:${r},${la},${lo});
out 80;
relation["route"="bus"]["ref"](around:${r},${la},${lo});
out tags 30;`;

  let lastErr: unknown = null;
  for (const host of OVERPASS_HOSTS) {
    try {
      const post = () =>
        fetch(host, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: `data=${encodeURIComponent(q)}`,
          signal: AbortSignal.timeout(30_000),
        });
      let res = await post();
      if (res.status === 429) {
        // momentary rate limit: one retry after a short pause
        await sleep(2500);
        res = await post();
      }
      if (!res.ok) throw new Error(`overpass ${res.status}`);
      const data = (await res.json()) as {
        elements?: {
          type: string;
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }[];
      };
      const out: OsmElement[] = [];
      const lineRefs = new Set<string>();
      for (const e of data.elements ?? []) {
        // bus-route relations carry the region's real line numbers
        if (e.type === "relation" && e.tags?.route === "bus" && e.tags.ref) {
          lineRefs.add(e.tags.ref.trim());
          continue;
        }
        const lat = e.lat ?? e.center?.lat;
        const lon = e.lon ?? e.center?.lon;
        if (lat == null || lon == null) continue;
        out.push({ id: `${e.type}/${e.id}`, pos: [lat, lon], tags: e.tags ?? {} });
      }
      return { elements: out, lineRefs: [...lineRefs] };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error("overpass unavailable");
}

/** Real gathering places near a point — used to snap simulation hubs and
    emergency lighthouses onto actual buildings (schools, halls, townhalls,
    churches, stations) instead of bare coordinates that may sit in a lake. */
export async function fetchStrategicSites(
  center: LatLng,
  radiusM: number,
): Promise<{ name: string; pos: LatLng }[]> {
  const [la, lo] = center;
  const q = `[out:json][timeout:20];
(
  nwr["amenity"~"^(school|community_centre|townhall|place_of_worship)$"](around:${radiusM},${la},${lo});
  nwr["leisure"~"^(sports_centre|sports_hall)$"](around:${radiusM},${la},${lo});
  nwr["railway"="station"](around:${radiusM},${la},${lo});
);
out center 60;`;
  for (const host of OVERPASS_HOSTS) {
    try {
      const res = await fetch(host, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`overpass ${res.status}`);
      const data = (await res.json()) as {
        elements?: {
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }[];
      };
      const out: { name: string; pos: LatLng }[] = [];
      for (const e of data.elements ?? []) {
        const lat = e.lat ?? e.center?.lat;
        const lon = e.lon ?? e.center?.lon;
        if (lat == null || lon == null) continue;
        out.push({ name: e.tags?.name ?? "Sammelpunkt", pos: [lat, lon] as LatLng });
      }
      return out;
    } catch {
      // try the next mirror
    }
  }
  return [];
}

/** Places whose people cannot simply walk to a hub — care homes, hospitals —
    plus stations (stranded travellers): auto-marked as black spots when a
    case opens, so patrol buses check on them without anyone clicking. */
export async function fetchBlackSpotSites(
  center: LatLng,
  radiusM: number,
): Promise<{ name: string; pos: LatLng; kind: "care-home" | "hospital" | "station" }[]> {
  const [la, lo] = center;
  const q = `[out:json][timeout:20];
(
  nwr["amenity"~"^(nursing_home|social_facility)$"](around:${radiusM},${la},${lo});
  nwr["amenity"="hospital"](around:${radiusM},${la},${lo});
  nwr["railway"~"^(station|halt)$"](around:${radiusM},${la},${lo});
  nwr["station"="subway"](around:${radiusM},${la},${lo});
);
out center 80;`;
  for (const host of OVERPASS_HOSTS) {
    try {
      const res = await fetch(host, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`overpass ${res.status}`);
      const data = (await res.json()) as {
        elements?: {
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }[];
      };
      const out: { name: string; pos: LatLng; kind: "care-home" | "hospital" | "station" }[] = [];
      for (const e of data.elements ?? []) {
        const lat = e.lat ?? e.center?.lat;
        const lon = e.lon ?? e.center?.lon;
        if (lat == null || lon == null || !e.tags?.name) continue;
        const kind =
          e.tags.amenity === "hospital"
            ? ("hospital" as const)
            : e.tags.railway || e.tags.station
              ? ("station" as const)
              : ("care-home" as const);
        out.push({ name: e.tags.name, pos: [lat, lon] as LatLng, kind });
      }
      return out;
    } catch {
      // try the next mirror
    }
  }
  return [];
}

// ---- classification & asset building --------------------------
/** Greedy pick with a minimum spacing so sites spread over the region. */
function pickSpread<T extends { pos: LatLng }>(items: T[], max: number, minKm: number): T[] {
  const out: T[] = [];
  for (const it of items) {
    if (out.length >= max) break;
    if (out.every((o) => distKm(o.pos, it.pos) >= minKm)) out.push(it);
  }
  return out;
}

const SVC_FULL = ["info", "medical", "coordination", "heat", "charging"];
const SVC_STD = ["info", "medical", "heat", "charging"];
const SVC_COORD = ["info", "medical", "coordination", "charging"];
const SVC_BASE = ["info", "charging"];

interface Classified {
  officials: Lighthouse[];
  shelters: Lighthouse[];
  substations: Substation[];
  containers: ContainerUnit[];
  depot: { name: string; pos: LatLng } | null;
  busStops: { name: string; pos: LatLng; lines: string | null }[];
  suburbs: { name: string; pos: LatLng; population: number | null }[];
  reserveSites: { name: string; pos: LatLng }[];
  kritis: KritisSite[];
}

export function classifyElements(info: RegionInfo, elements: OsmElement[]): Classified {
  const rnd = mulberry32(hashSeed(info.name));
  const named = (e: OsmElement) => !!e.tags.name;

  // -- official lighthouse sites (BBK Katastrophenleuchtturm concept) --
  const kinds: { match: (t: Record<string, string>) => boolean; services: string[]; prio: number }[] = [
    { match: (t) => t.amenity === "townhall", services: SVC_FULL, prio: 0 },
    { match: (t) => t.amenity === "fire_station", services: SVC_COORD, prio: 1 },
    { match: (t) => t.amenity === "community_centre", services: SVC_STD, prio: 2 },
    { match: (t) => t.amenity === "school", services: SVC_BASE, prio: 3 },
    { match: (t) => t.leisure === "sports_centre", services: SVC_BASE, prio: 4 },
  ];
  const officialCands = elements
    .filter(named)
    .map((e) => {
      const kind = kinds.find((k) => k.match(e.tags));
      return kind ? { e, kind } : null;
    })
    .filter(Boolean) as { e: OsmElement; kind: (typeof kinds)[number] }[];
  officialCands.sort(
    (a, b) =>
      a.kind.prio - b.kind.prio || distKm(a.e.pos, info.center) - distKm(b.e.pos, info.center),
  );
  let officialPick = pickSpread(
    officialCands.map((c) => ({ pos: c.e.pos, c })),
    12,
    0.8,
  );
  if (officialPick.length < 6) {
    officialPick = pickSpread(officialCands.map((c) => ({ pos: c.e.pos, c })), 12, 0.3);
  }
  const usedIds = new Set(officialPick.map((p) => p.c.e.id));
  const catchment = info.population
    ? clampN(Math.round(info.population / Math.max(4, officialPick.length) / 100) * 100, 2500, 9000)
    : 5500;
  const officials: Lighthouse[] = officialPick.map(({ c }, i) => {
    const capacity = 90 + Math.round(rnd() * 90);
    const occupancy = Math.round(rnd() * capacity * 0.85);
    return {
      id: `lh-r${i + 1}`,
      name: c.e.tags.name,
      type: "official",
      pos: c.e.pos,
      status: occupancy > capacity * 0.75 ? "warn" : "ok",
      services: c.kind.services,
      occupancy,
      capacity,
      languages: ["DE", "EN"],
      accessible: rnd() > 0.25,
      catchmentResidents: catchment,
    };
  });

  // -- shelters: real bunkers / emergency shelters first --------------
  const shelterCands = elements.filter(
    (e) =>
      e.tags.emergency === "shelter" || e.tags.building === "bunker" || e.tags.military === "bunker",
  );
  const shelterPick = pickSpread(shelterCands, 5, 0.35);
  const shelters: Lighthouse[] = shelterPick.map((e, i) => {
    const capacity = parseInt(e.tags.capacity ?? "", 10) || 200 + Math.round(rnd() * 250);
    return {
      id: `lh-rs${i + 1}`,
      name: e.tags.name ?? `Schutzraum ${info.name} ${i + 1}`,
      type: "shelter",
      pos: e.pos,
      status: rnd() > 0.8 ? "warn" : "ok",
      services: ["heat", "water", "info"],
      occupancy: Math.round(rnd() * capacity * 0.5),
      capacity,
      note: e.tags.name
        ? `Fester Schutzraum (OSM: ${e.tags.emergency === "shelter" ? "emergency=shelter" : "Bunker"}).`
        : "Bunkeranlage laut OpenStreetMap-Bestand.",
      languages: ["DE", "EN"],
      accessible: rnd() > 0.5,
    };
  });
  // few/no real bunkers (normal outside big cities): activate real schools /
  // sports halls as Notunterkünfte — real buildings, real coordinates.
  if (shelters.length < 3) {
    const fallback = officialCands
      .filter(
        (c) =>
          !usedIds.has(c.e.id) && (c.e.tags.amenity === "school" || c.e.tags.leisure === "sports_centre"),
      )
      .slice(0, 4 - shelters.length);
    for (const c of fallback) {
      usedIds.add(c.e.id);
      shelters.push({
        id: `lh-rs${shelters.length + 1}`,
        name: `Notunterkunft ${c.e.tags.name}`,
        type: "shelter",
        pos: c.e.pos,
        status: "ok",
        services: ["heat", "water", "info"],
        occupancy: Math.round(rnd() * 120),
        capacity: 250,
        note: "Als Notunterkunft aktivierte Turnhalle / Schule (winterfest, Feldbetten).",
        languages: ["DE", "EN"],
        accessible: true,
      });
    }
  }

  // -- substations ------------------------------------------------
  const subCands = elements.filter(
    (e) => e.tags.power === "substation" && e.tags.substation !== "minor",
  );
  subCands.sort((a, b) => Number(!!b.tags.name) - Number(!!a.tags.name));
  const substations: Substation[] = pickSpread(subCands, 6, 0.9).map((e, i) => ({
    id: `uw-r${i + 1}`,
    name: e.tags.name ?? `Umspannwerk ${info.name} ${i + 1}`,
    pos: e.pos,
  }));

  // -- container modules at real stations --------------------------
  const stationCands = elements.filter(
    (e) => named(e) && (e.tags.railway === "station" || e.tags.amenity === "bus_station"),
  );
  const stations = pickSpread(stationCands, 4, 0.7);
  const containers: ContainerUnit[] = stations.map((e, i) => {
    const big = i < 2;
    const total = big ? 120 : 40;
    return {
      id: `cu-r${i + 1}`,
      name: `${big ? "C8" : "C2"}-${e.tags.name}`,
      model: big ? "C8 Max" : "C2 Smart",
      pos: e.pos,
      status: "ok",
      chargingLockers: { total, inUse: Math.round(rnd() * total * 0.8) },
      satcom: true,
      signage: big,
      powerOutputKw: big ? 20 : 3,
      batteryKwh: big ? 15 : 5,
      services: big ? ["charging", "power", "info", "light", "weather"] : ["charging", "info", "light"],
    };
  });
  // no station in range: put modules at the two central lighthouse sites
  if (containers.length === 0) {
    for (let i = 0; i < Math.min(2, officials.length); i++) {
      containers.push({
        id: `cu-r${i + 1}`,
        name: `C2-${officials[i].name}`,
        model: "C2 Smart",
        pos: officials[i].pos,
        status: "ok",
        chargingLockers: { total: 40, inUse: Math.round(rnd() * 30) },
        satcom: true,
        signage: false,
        powerOutputKw: 3,
        batteryKwh: 5,
        services: ["charging", "info", "light"],
      });
    }
  }

  // -- depot: bus station > railway station -------------------------
  const depotEl =
    stationCands.find((e) => e.tags.amenity === "bus_station") ?? stationCands[0] ?? null;
  const depot = depotEl
    ? { name: `Betriebshof ${depotEl.tags.name}`, pos: depotEl.pos }
    : null;

  // -- real bus stops (spawn points for line supply buses) ----------
  const stopCands = elements.filter((e) => e.tags.highway === "bus_stop" && named(e));
  const busStops = pickSpread(stopCands, 6, 0.6).map((e) => ({
    name: e.tags.name,
    pos: e.pos,
    lines: e.tags.route_ref ?? e.tags.ref ?? null,
  }));

  // -- reserve sites: real buildings NOT activated as lighthouses — the
  // AI proposes them as alternatives when a new blackout zone appears
  const reserveCands = officialCands.filter((c) => !usedIds.has(c.e.id));
  const reserveSites = pickSpread(
    reserveCands.map((c) => ({ pos: c.e.pos, name: c.e.tags.name })),
    8,
    0.5,
  ).map((r) => ({ name: r.name, pos: r.pos }));

  // -- critical infrastructure: hospitals / waterworks / fuel --------
  const kritis: KritisSite[] = [
    ...pickSpread(elements.filter((e) => e.tags.amenity === "hospital" && named(e)), 4, 0.6).map(
      (e, i) => ({ id: `kr-h${i + 1}`, name: e.tags.name, pos: e.pos, kind: "hospital" as const }),
    ),
    ...pickSpread(elements.filter((e) => e.tags.man_made === "water_works"), 3, 0.8).map((e, i) => ({
      id: `kr-w${i + 1}`,
      name: e.tags.name ?? `Wasserwerk ${info.name}`,
      pos: e.pos,
      kind: "water" as const,
    })),
    ...pickSpread(elements.filter((e) => e.tags.amenity === "fuel"), 5, 0.9).map((e, i) => ({
      id: `kr-f${i + 1}`,
      name: e.tags.name ? `Tankstelle ${e.tags.name}` : `Tankstelle ${info.name} ${i + 1}`,
      pos: e.pos,
      kind: "fuel" as const,
    })),
  ];

  // -- suburbs (candidates for real blackout-zone boundaries) -------
  const suburbs = elements
    .filter((e) => named(e) && !!e.tags.place)
    .map((e) => ({
      name: e.tags.name,
      pos: e.pos,
      population: parseInt(e.tags.population ?? "", 10) || null,
    }))
    .filter((s) => s.name.toLowerCase() !== info.name.toLowerCase())
    .sort((a, b) => distKm(a.pos, info.center) - distKm(b.pos, info.center));

  return { officials, shelters, substations, containers, depot, busStops, suburbs, reserveSites, kritis };
}

// ---- blackout zones from real boundaries -----------------------
async function suburbPolygon(name: string, region: string, near: LatLng): Promise<LatLng[] | null> {
  try {
    const data = (await nominatim(
      `/search?format=jsonv2&polygon_geojson=1&limit=1&q=${encodeURIComponent(`${name}, ${region}`)}`,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    )) as any[];
    const r = data?.[0];
    const ring = r ? outerRing(r.geojson) : null;
    if (!ring) return null;
    const centroid: LatLng = [
      ring.reduce((s, p) => s + p[0], 0) / ring.length,
      ring.reduce((s, p) => s + p[1], 0) / ring.length,
    ];
    if (distKm(centroid, near) > 15) return null; // wrong hit somewhere else
    return simplifyRing(ring, 60);
  } catch {
    return null;
  }
}

/** Organic (non-rectangular) fallback polygon when no admin boundary exists. */
function organicZone(center: LatLng, rKm: number, rnd: () => number): LatLng[] {
  const rLat = rKm / 111;
  const rLng = rKm / (111 * Math.cos((center[0] * Math.PI) / 180));
  return Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * 2 * Math.PI;
    const f = 0.7 + rnd() * 0.6;
    return [center[0] + Math.sin(a) * rLat * f, center[1] + Math.cos(a) * rLng * f] as LatLng;
  });
}

export async function buildBlackoutZones(
  info: RegionInfo,
  suburbs: Classified["suburbs"],
  density: number,
): Promise<BlackoutZone[]> {
  const rnd = mulberry32(hashSeed(`${info.name}-zones`));
  const zones: BlackoutZone[] = [];
  const wanted = suburbs
    .sort((a, b) => Number(!!b.population) - Number(!!a.population))
    .slice(0, 2);

  for (let i = 0; i < wanted.length; i++) {
    const s = wanted[i];
    const polygon = await suburbPolygon(s.name, info.name, s.pos);
    if (!polygon) continue;
    const populationEst =
      s.population ?? Math.max(500, Math.round((polygonAreaKm2(polygon) * density) / 100) * 100);
    zones.push({
      id: `bz-r${zones.length + 1}`,
      name: `${s.name} — ${zones.length === 0 ? "Netzausfall" : "instabil"}`,
      severity: zones.length === 0 ? "crit" : "warn",
      polygon,
      populationEst,
      since: Date.now() - 1000 * 60 * 60 * (6 - zones.length * 3),
    });
    if (zones.length >= 2) break;
  }

  // no suburb boundary found: small towns -> the whole real town boundary
  if (zones.length === 0 && info.boundary && (info.areaKm2 ?? 999) <= 220) {
    zones.push({
      id: "bz-r1",
      name: `${info.name} — Netzausfall`,
      severity: "crit",
      polygon: info.boundary,
      populationEst:
        info.population ??
        Math.max(500, Math.round(((info.areaKm2 ?? 10) * density) / 100) * 100),
      since: Date.now() - 1000 * 60 * 60 * 6,
    });
  }
  // last resort: organic shape around the centre (never a rectangle)
  if (zones.length === 0) {
    const polygon = organicZone(info.center, 1.4, rnd);
    zones.push({
      id: "bz-r1",
      name: `${info.name} Zentrum — Netzausfall`,
      severity: "crit",
      polygon,
      populationEst: Math.max(500, Math.round((polygonAreaKm2(polygon) * density) / 100) * 100),
      since: Date.now() - 1000 * 60 * 60 * 6,
    });
  }
  return zones;
}

/** Real enclosing area (suburb-level) for a point — used so a substation
    failure tints the actual district instead of a drawn octagon. */
export async function fetchAreaPolygonAt(
  pos: LatLng,
): Promise<{ name: string; polygon: LatLng[]; population: number | null } | null> {
  try {
    const r = (await nominatim(
      `/reverse?format=jsonv2&lat=${pos[0]}&lon=${pos[1]}&zoom=14&polygon_geojson=1&extratags=1`,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    )) as any;
    const ring = outerRing(r?.geojson);
    if (!ring || polygonAreaKm2(ring) > 80) return null;
    const name: string =
      r?.name || r?.address?.suburb || r?.address?.town || r?.display_name?.split(",")[0] || "Gebiet";
    const population = r?.extratags?.population
      ? parseInt(r.extratags.population, 10) || null
      : null;
    return { name, polygon: simplifyRing(ring, 60), population };
  } catch {
    return null;
  }
}

// ---- top-level loader ------------------------------------------
export async function loadRegion(
  name: string,
  center: LatLng,
  osm?: { type: string; id: number },
): Promise<{ info: RegionInfo; assets: RegionAssets }> {
  const info = await lookupRegion(name, center, osm);
  const { elements, lineRefs } = await fetchOverpassElements(info);
  const parts = classifyElements(info, elements);
  const blackoutZones = await buildBlackoutZones(info, parts.suburbs, estimateDensity(info));
  return {
    info,
    assets: {
      officials: parts.officials,
      shelters: parts.shelters,
      substations: parts.substations,
      containers: parts.containers,
      depot: parts.depot,
      busStops: parts.busStops,
      blackoutZones,
      reserveSites: parts.reserveSites,
      lineRefs,
      kritis: parts.kritis,
    },
  };
}
