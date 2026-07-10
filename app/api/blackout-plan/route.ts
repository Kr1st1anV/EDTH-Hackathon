import { NextRequest } from "next/server";
import { completeJSON, hasKey } from "@/lib/ai";

export const runtime = "nodejs";

// Structured response plan: lighthouse activations + container placements.
// (OpenAI strict mode: additionalProperties:false, every property required.)
const SCHEMA = {
  type: "object",
  properties: {
    lighthouses: {
      type: "array",
      items: {
        type: "object",
        properties: {
          lat: { type: "number" },
          lng: { type: "number" },
          name: { type: "string" },
          reason: { type: "string" },
        },
        required: ["lat", "lng", "name", "reason"],
        additionalProperties: false,
      },
    },
    containers: {
      type: "array",
      items: {
        type: "object",
        properties: {
          lat: { type: "number" },
          lng: { type: "number" },
          model: { type: "string", enum: ["C2 Smart", "C8 Max"] },
          reason: { type: "string" },
        },
        required: ["lat", "lng", "model", "reason"],
        additionalProperties: false,
      },
    },
    summary: { type: "string" },
  },
  required: ["lighthouses", "containers", "summary"],
  additionalProperties: false,
};

type LatLng = [number, number];
interface ZoneIn {
  name?: string;
  severity?: string;
  polygon?: LatLng[];
  populationEst?: number;
}
interface CitizenIn {
  pos?: LatLng;
  checkedIn?: boolean;
  vulnerable?: boolean;
  safeDays?: number | null;
}
interface AssetIn {
  pos?: LatLng;
  name?: string;
}
interface Plan {
  lighthouses: { lat: number; lng: number; name: string; reason: string }[];
  containers: { lat: number; lng: number; model: "C2 Smart" | "C8 Max"; reason: string }[];
  summary: string;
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

function centroid(poly: LatLng[]): LatLng {
  const lat = poly.reduce((n, p) => n + p[0], 0) / poly.length;
  const lng = poly.reduce((n, p) => n + p[1], 0) / poly.length;
  return [lat, lng];
}

/**
 * Geometric mock fallback: cluster citizens inside/near the drawn polygon and
 * propose lighthouse activations at the cluster centroids plus container
 * modules at the midpoints of the two longest zone edges (reachable from the
 * powered side of the boundary).
 */
function mockPlan(zone: ZoneIn, citizens: CitizenIn[]): Plan {
  const poly = zone.polygon ?? [];
  const center = poly.length ? centroid(poly) : ([52.52, 13.405] as LatLng);

  // citizens inside the zone or within ~600 m of its centroid-scaled bbox
  const affected = citizens.filter((c) => {
    if (!Array.isArray(c.pos)) return false;
    if (poly.length >= 3 && pointInPolygon(c.pos, poly)) return true;
    return Math.hypot(c.pos[0] - center[0], c.pos[1] - center[1]) < 0.012;
  });

  // greedy clustering (~900 m)
  const clusters: { latSum: number; lngSum: number; w: number; n: number }[] = [];
  for (const c of affected) {
    const [lat, lng] = c.pos!;
    const w = c.vulnerable ? 2 : 1;
    const near = clusters.find(
      (cl) => Math.hypot(cl.latSum / cl.w - lat, cl.lngSum / cl.w - lng) < 0.008,
    );
    if (near) {
      near.latSum += lat * w;
      near.lngSum += lng * w;
      near.w += w;
      near.n += 1;
    } else {
      clusters.push({ latSum: lat * w, lngSum: lng * w, w, n: 1 });
    }
  }
  if (clusters.length === 0) clusters.push({ latSum: center[0], lngSum: center[1], w: 1, n: 0 });

  const letters = ["A", "B"];
  const lighthouses = clusters
    .sort((a, b) => b.w - a.w)
    .slice(0, 2)
    .map((cl, i) => ({
      lat: Number((cl.latSum / cl.w).toFixed(5)),
      lng: Number((cl.lngSum / cl.w).toFixed(5)),
      name: `Leuchtturm-Aktivierung ${letters[i]} (${zone.name ?? "Zone"})`,
      reason: `${Math.max(cl.n, 1)} affected household cluster; public building here covers the 3-4 km BBK walking radius (~1% of residents will need assistance).`,
    }));

  // containers at the midpoints of the two longest edges (zone boundary)
  const edges = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length];
    return { mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as LatLng, len: Math.hypot(q[0] - p[0], q[1] - p[1]) };
  });
  const big = (zone.populationEst ?? 0) > 8000;
  const containers = edges
    .sort((a, b) => b.len - a.len)
    .slice(0, 2)
    .map((e, i) => ({
      lat: Number(e.mid[0].toFixed(5)),
      lng: Number(e.mid[1].toFixed(5)),
      model: (i === 0 && big ? "C8 Max" : "C2 Smart") as "C2 Smart" | "C8 Max",
      reason: "Zone-edge placement: charging lockers + satcom info point, still reachable from the powered grid side.",
    }));

  return {
    lighthouses,
    containers,
    summary: `Geometric plan for "${zone.name ?? "zone"}": ${lighthouses.length} lighthouse activation(s) at citizen clusters, ${containers.length} container module(s) at the zone edge. Demo mode without AI.`,
  };
}

export async function POST(req: NextRequest) {
  let zone: ZoneIn = {};
  let citizens: CitizenIn[] = [];
  try {
    const body = await req.json();
    zone = body.zone ?? {};
    citizens = Array.isArray(body.citizens) ? body.citizens : [];
    const lighthouses: AssetIn[] = Array.isArray(body.lighthouses) ? body.lighthouses : [];
    const containers: AssetIn[] = Array.isArray(body.containers) ? body.containers : [];

    if (!hasKey()) {
      return Response.json({ ...mockPlan(zone, citizens), mock: true });
    }

    const parsed = await completeJSON<Plan>({
      schemaName: "blackout_plan",
      schema: SCHEMA,
      prompt: `You are an AI civil-protection planner for Berlin, following the official BBK "Katastrophenleuchttürme" planning rules:
- Sites must be public, well-known, barrier-free buildings (Rathaus, Schule, Sporthalle, Feuerwache).
- Each site covers max 3-4 km walking distance and ~5000-8000 residents.
- Expect ~1% of affected residents to actively need assistance.
- Container support modules (Conterbase "C2 Smart" = compact info/charging point, "C8 Max" = 120 charging lockers + 20 kW generator) belong at zone edges / major squares, reachable from the powered side.

A new blackout zone was just declared:
Zone: ${JSON.stringify(zone)}
Citizens (pos [lat,lng], vulnerable, safeDays, checkedIn): ${JSON.stringify(citizens)}
Existing lighthouses: ${JSON.stringify(lighthouses.slice(0, 40))}
Existing container units: ${JSON.stringify(containers)}

Propose a response plan: 1-3 lighthouse activations/sites (exact lat/lng inside or at the edge of the zone polygon, near citizen clusters, NOT duplicating an existing asset) and 1-2 container-module placements (lat/lng at the zone edge, choose model C2 Smart or C8 Max by expected load). Give each a short German-style name and a one-line reason referencing the BBK rules. Plus a one-sentence summary. Return JSON only.`,
    });

    if (!parsed || !Array.isArray(parsed.lighthouses) || !Array.isArray(parsed.containers)) {
      return Response.json({ ...mockPlan(zone, citizens), mock: true });
    }
    return Response.json(parsed);
  } catch (e) {
    return Response.json(
      { ...mockPlan(zone, citizens), mock: true, error: e instanceof Error ? e.message : "Plan failed" },
      { status: 200 },
    );
  }
}
