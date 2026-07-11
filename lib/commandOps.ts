import type { DemandRequest, LatLng, Citizen } from "./types";
import { distanceKm } from "./utils";
import { demandPriorityWeight } from "./vulnerability";

/** Unresolved demand weight within ~500 m — vulnerability-aware. */
export function demandWeightAt(
  pos: LatLng,
  demand: DemandRequest[],
  radiusKm = 0.5,
  citizens: Citizen[] = [],
): number {
  let w = 0;
  for (const d of demand) {
    if (d.resolved) continue;
    const km = distanceKm(pos, d.pos);
    if (km > radiusKm) continue;
    const urgency = citizens.length
      ? demandPriorityWeight(d, citizens)
      : (d.urgency === "high" ? 3 : d.urgency === "medium" ? 2 : 1) * (d.count ?? 1);
    w += urgency * Math.max(0.2, 1 - km / radiusKm);
  }
  return w;
}

/** Rank map positions by local demand — commander heatmap rescue hints. */
export function topDemandHotspots(
  demand: DemandRequest[],
  seeds: LatLng[],
  limit = 5,
  citizens: Citizen[] = [],
): { pos: LatLng; weight: number }[] {
  const seen = new Set<string>();
  const out: { pos: LatLng; weight: number }[] = [];
  for (const s of seeds) {
    const key = `${s[0].toFixed(4)},${s[1].toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ pos: s, weight: demandWeightAt(s, demand, 0.5, citizens) });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, limit);
}
