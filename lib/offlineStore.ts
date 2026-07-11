"use client";

import type { RegionPack } from "@/lib/regionPack";
import { validateRegionPack } from "@/lib/regionPack";

const DB_NAME = "beacon-offline";
const DB_VERSION = 1;
const PACKS = "region-packs";
const ROUTES = "guide-routes";

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable"));
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PACKS)) db.createObjectStore(PACKS, { keyPath: "region" });
      if (!db.objectStoreNames.contains(ROUTES)) db.createObjectStore(ROUTES, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRegionPack(pack: RegionPack): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PACKS, "readwrite");
  tx.objectStore(PACKS).put({ region: pack.manifest.region, pack, savedAt: Date.now() });
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

export async function loadRegionPack(region: string): Promise<RegionPack | null> {
  const db = await openDb();
  const tx = db.transaction(PACKS, "readonly");
  const req = tx.objectStore(PACKS).get(region);
  const row = await new Promise<{ pack: unknown } | undefined>((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  db.close();
  return row ? validateRegionPack(row.pack) : null;
}

export async function listRegionPacks(): Promise<{ region: string; savedAt: number; byteSize: number }[]> {
  try {
    const db = await openDb();
    const tx = db.transaction(PACKS, "readonly");
    const req = tx.objectStore(PACKS).getAll();
    const rows = await new Promise<{ region: string; pack: RegionPack; savedAt: number }[]>((res, rej) => {
      req.onsuccess = () => res(req.result ?? []);
      req.onerror = () => rej(req.error);
    });
    db.close();
    return rows.map((r) => ({
      region: r.region,
      savedAt: r.savedAt,
      byteSize: JSON.stringify(r.pack).length,
    }));
  } catch {
    return [];
  }
}

export async function cacheGuideRoute(
  id: string,
  route: {
    targetName: string;
    targetPos: [number, number];
    points: [number, number][] | null;
    distanceM: number;
    durationMin: number;
  },
): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(ROUTES, "readwrite");
  tx.objectStore(ROUTES).put({ id, ...route, cachedAt: Date.now() });
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

export async function getCachedGuideRoute(id: string) {
  const db = await openDb();
  const tx = db.transaction(ROUTES, "readonly");
  const req = tx.objectStore(ROUTES).get(id);
  const row = await new Promise<Record<string, unknown> | undefined>((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  db.close();
  return row ?? null;
}
