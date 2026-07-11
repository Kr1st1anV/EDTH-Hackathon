"use client";

import { buildRegionPack, type RegionPack, type RegionPackExportInput } from "@/lib/regionPack";
import { saveRegionPack } from "@/lib/offlineStore";

export const OFFLINE_PACK_INTERVAL_MS = 60 * 60 * 1000;

export type SyncRegionPackResult =
  | { ok: true; region: string; byteSize: number; savedAt: number; pack: RegionPack }
  | { ok: false; error: string };

function syncStorageKey(region: string) {
  return `beacon-offline-sync-at-${region}`;
}

export function getLastRegionPackSync(region: string): number | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(syncStorageKey(region));
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function isRegionPackSyncDue(
  region: string,
  storeLastSync: number | null = null,
  now = Date.now(),
): boolean {
  const last = storeLastSync ?? getLastRegionPackSync(region);
  if (!last) return true;
  return now - last >= OFFLINE_PACK_INTERVAL_MS;
}

export function msUntilNextRegionPackSync(lastSync: number | null, now = Date.now()): number {
  if (!lastSync) return 0;
  return Math.max(0, OFFLINE_PACK_INTERVAL_MS - (now - lastSync));
}

/** Fetch + cache the current region pack in IndexedDB (and SW cache when available). */
export async function syncRegionPack(input: RegionPackExportInput): Promise<SyncRegionPackResult> {
  try {
    const res = await fetch("/api/region-pack", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, store: true }),
    });
    const data = (await res.json()) as { pack?: RegionPack; byteSize?: number; error?: string };
    if (!res.ok) throw new Error(data.error || "Export failed");

    const pack = data.pack ?? buildRegionPack(input);
    await saveRegionPack(pack);

    const savedAt = Date.now();
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(syncStorageKey(input.city.name), String(savedAt));
    }

    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: "CACHE_REGION_PACK",
        url: "/api/region-pack",
        body: { ok: true, pack },
      });
    }

    const byteSize = data.byteSize ?? JSON.stringify(pack).length;
    return { ok: true, region: input.city.name, byteSize, savedAt, pack };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "sync failed" };
  }
}
