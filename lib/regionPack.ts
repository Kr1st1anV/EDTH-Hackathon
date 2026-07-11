import type {
  BlackoutZone,
  ContainerUnit,
  KritisSite,
  LatLng,
  Lighthouse,
  Substation,
} from "@/lib/types";
import { BEACON_CONFIG } from "@/lib/beaconConfig";

export const REGION_PACK_VERSION = 1;

export interface RegionPackManifest {
  version: typeof REGION_PACK_VERSION;
  exportedAt: number;
  region: string;
  center: LatLng;
  zoom: number;
  population: number | null;
  areaKm2: number | null;
  density: number;
  byteSize?: number;
}

export interface RegionPack {
  manifest: RegionPackManifest;
  config: typeof BEACON_CONFIG;
  lighthouses: Lighthouse[];
  substations: Substation[];
  containers: ContainerUnit[];
  blackoutZones: BlackoutZone[];
  reserveSites: { name: string; pos: LatLng }[];
  kritisSites: KritisSite[];
  depot: { name: string; pos: LatLng };
  /** Cached pedestrian routes keyed by target id */
  guideRoutes?: Record<
    string,
    { targetName: string; targetPos: LatLng; points: LatLng[] | null; distanceM: number; durationMin: number }
  >;
}

export interface RegionPackExportInput {
  city: {
    name: string;
    center: LatLng;
    zoom: number;
    population?: number | null;
    areaKm2?: number | null;
    density?: number;
  };
  lighthouses: Lighthouse[];
  substations: Substation[];
  containers: ContainerUnit[];
  blackoutZones: BlackoutZone[];
  reserveSites: { name: string; pos: LatLng }[];
  kritisSites: KritisSite[];
  depot: { name: string; pos: LatLng };
}

export function buildRegionPack(input: RegionPackExportInput): RegionPack {
  const manifest: RegionPackManifest = {
    version: REGION_PACK_VERSION,
    exportedAt: Date.now(),
    region: input.city.name,
    center: input.city.center,
    zoom: input.city.zoom,
    population: input.city.population ?? null,
    areaKm2: input.city.areaKm2 ?? null,
    density: input.city.density ?? 12000,
  };
  return {
    manifest,
    config: BEACON_CONFIG,
    lighthouses: input.lighthouses,
    substations: input.substations,
    containers: input.containers,
    blackoutZones: input.blackoutZones,
    reserveSites: input.reserveSites,
    kritisSites: input.kritisSites,
    depot: input.depot,
  };
}

export function packFileName(region: string): string {
  const slug = region.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `beacon-${slug || "region"}.pack.json`;
}

export function validateRegionPack(raw: unknown): RegionPack | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as RegionPack;
  if (p.manifest?.version !== REGION_PACK_VERSION) return null;
  if (!p.manifest.region || !Array.isArray(p.lighthouses)) return null;
  return p;
}
