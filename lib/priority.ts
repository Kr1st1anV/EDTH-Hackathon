import type { BlackoutZone, DemandRequest, CarePoint, Bus, Lighthouse, ContainerUnit, LatLng, Citizen } from "./types";
import { pointInPolygon } from "@/lib/utils";
import { demandPriorityWeight } from "@/lib/vulnerability";

// ============================================================
// Zone priority: deterministic, explainable 0-100 score per
// blackout zone so command targets the worst-hit areas first.
// The same score drives the map outline layer, the ranked list
// in the situation panel and the dispatcher's assignment order.
// ============================================================

export type PriorityTier = "p1" | "p2" | "p3";

export interface ZonePriority {
  zoneId: string;
  name: string;
  severity: BlackoutZone["severity"];
  score: number; // 0-100
  rank: number; // 1 = most urgent
  tier: PriorityTier;
  centroid: LatLng;
  // breakdown shown in the panel / popup
  populationEst: number;
  openRequests: number;
  medicalRequests: number;
  unmetNeed: number; // open care-point need inside the zone
  responders: number; // buses + active sites already working the zone
  hoursSince: number;
}

export const TIER_HEX: Record<PriorityTier, string> = {
  p1: "#0a0a0a",
  p2: "#525252",
  p3: "#a3a3a3",
};

function tierFor(score: number): PriorityTier {
  if (score >= 65) return "p1";
  if (score >= 40) return "p2";
  return "p3";
}

const URGENCY_WEIGHT = { low: 1, medium: 2, high: 3 } as const;

export interface PriorityInput {
  blackoutZones: BlackoutZone[];
  demand: DemandRequest[];
  carePoints: CarePoint[];
  buses: Bus[];
  lighthouses: Lighthouse[];
  containers: ContainerUnit[];
  citizens?: Citizen[];
}

export function computeZonePriorities(st: PriorityInput): ZonePriority[] {
  const now = Date.now();
  const scored = st.blackoutZones.map((z) => {
    const inZone = (pos: LatLng) => pointInPolygon(pos, z.polygon);

    let openRequests = 0;
    let medicalRequests = 0;
    let requestWeight = 0;
    for (const d of st.demand) {
      if (d.resolved || !inZone(d.pos)) continue;
      const n = d.count ?? 1;
      openRequests += n;
      const vulnWeight = st.citizens?.length
        ? demandPriorityWeight(d, st.citizens)
        : n * URGENCY_WEIGHT[d.urgency];
      requestWeight += vulnWeight;
      if (d.category === "medical") {
        medicalRequests += n;
        requestWeight += n * 1.5;
      }
    }

    const zoneCps = st.carePoints.filter((c) => c.status !== "served" && inZone(c.pos));
    const unmetNeed = zoneCps.reduce((n, c) => n + c.needScore, 0);

    // relief already in the zone: buses working its care points, open
    // lighthouses and container modules inside the boundary
    const cpIds = new Set(zoneCps.map((c) => c.id));
    const busesWorking = st.buses.filter(
      (b) =>
        (b.assignedCarePointId && cpIds.has(b.assignedCarePointId)) ||
        ((b.status === "deployed" || b.status === "enroute") && inZone(b.pos)),
    ).length;
    const sites =
      st.lighthouses.filter((l) => l.status !== "crit" && inZone(l.pos)).length +
      st.containers.filter((c) => inZone(c.pos)).length;
    const responders = busesWorking + sites;

    const hoursSince = Math.max(0, (now - z.since) / 3_600_000);

    const score = Math.max(
      5,
      Math.min(
        100,
        Math.round(
          (z.severity === "crit" ? 30 : 15) + // outage severity
            Math.min(25, z.populationEst / 2000) + // people affected
            Math.min(20, requestWeight * 1.5) + // open help requests
            Math.min(15, unmetNeed / 40) + // unserved care-point need
            Math.min(10, hoursSince * 1.5) - // outage duration
            Math.min(20, responders * 3), // relief already on site
        ),
      ),
    );

    return {
      zoneId: z.id,
      name: z.name,
      severity: z.severity,
      score,
      rank: 0,
      tier: tierFor(score),
      centroid: [
        z.polygon.reduce((s, p) => s + p[0], 0) / z.polygon.length,
        z.polygon.reduce((s, p) => s + p[1], 0) / z.polygon.length,
      ] as LatLng,
      populationEst: z.populationEst,
      openRequests,
      medicalRequests,
      unmetNeed,
      responders,
      hoursSince,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  scored.forEach((s, i) => (s.rank = i + 1));
  return scored;
}

/** population index: how many staffed care hubs an area needs — dense
    metros (Berlin: >100k affected) get up to 8, a small town 1-2 (BBK
    lighthouse planning: one staffed site per ~10k affected). */
export function hubTargetFor(populationEst: number): number {
  return Math.min(8, Math.max(1, Math.round(populationEst / 10000)));
}

/** Priority score of the zone containing a position (0 = no zone). */
export function priorityAt(pos: LatLng, priorities: ZonePriority[], zones: BlackoutZone[]): number {
  for (const z of zones) {
    if (pointInPolygon(pos, z.polygon)) {
      return priorities.find((p) => p.zoneId === z.id)?.score ?? 0;
    }
  }
  return 0;
}
