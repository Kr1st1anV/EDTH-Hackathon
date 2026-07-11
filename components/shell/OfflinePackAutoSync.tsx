"use client";

import { useEffect, useRef } from "react";
import { useAppStore } from "@/store/useAppStore";
import {
  OFFLINE_PACK_INTERVAL_MS,
  isRegionPackSyncDue,
  syncRegionPack,
} from "@/lib/syncRegionPack";

/** Background hourly region-pack cache for citizens — keeps shelters/maps ready before a blackout. */
export default function OfflinePackAutoSync() {
  const syncing = useRef(false);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;

    async function run(force = false) {
      if (syncing.current || cancelled) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;

      const st = useAppStore.getState();
      if (!force && !isRegionPackSyncDue(st.city.name, st.offlinePackLastSync)) return;

      syncing.current = true;
      try {
        const result = await syncRegionPack({
          city: st.city,
          lighthouses: st.lighthouses,
          substations: st.substations,
          containers: st.containers,
          blackoutZones: st.blackoutZones,
          reserveSites: st.reserveSites,
          kritisSites: st.kritisSites,
          depot: st.depot,
        });
        if (result.ok) {
          st.setOfflinePackReady(true);
          st.setOfflinePackLastSync(result.savedAt);
        }
      } catch {
        /* network or storage failure — retry on next interval */
      } finally {
        syncing.current = false;
      }
    }

    const onOnline = () => void run(true);

    function start() {
      if (cancelled) return;
      void run(true);
      interval = setInterval(() => void run(false), OFFLINE_PACK_INTERVAL_MS);
      window.addEventListener("online", onOnline);
    }

    if (useAppStore.persist.hasHydrated()) {
      start();
    } else {
      const unsub = useAppStore.persist.onFinishHydration(start);
      return () => {
        cancelled = true;
        unsub();
        if (interval) clearInterval(interval);
        window.removeEventListener("online", onOnline);
      };
    }

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return null;
}
