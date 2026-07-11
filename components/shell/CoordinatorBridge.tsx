"use client";

import { useEffect, useRef } from "react";
import { useAppStore, pointInPolygon } from "@/store/useAppStore";
import { computeZonePriorities } from "@/lib/priority";
import { computeSupplyScore, hubState } from "@/lib/status";
import { distanceKm } from "@/lib/utils";

const CYCLE_MS = 75_000; // one coordination pass ≈ every 75 s
const BROADCAST_COOLDOWN_MS = 5 * 60_000;

/** The AI incident coordinator: while at least one scenario is active, the
    situation picture is sent to /api/coordinate (gpt-5.1 with the BEACON
    operations briefing) and the returned decisions are applied — new hubs
    only into real gaps, broadcasts throttled, everything journaled. The
    deterministic dispatcher keeps running regardless; the coordinator is
    the organisation layer on top, never a hard dependency. */
export default function CoordinatorBridge() {
  const busy = useRef(false);
  const lastBroadcast = useRef(0);

  useEffect(() => {
    const run = async () => {
      const st = useAppStore.getState();
      // the coordinator is part of OPTIONAL Auto-Assist — with it off, the
      // human commander runs the response alone
      if (busy.current || !st.online || !st.autoAssist) return;
      const activeScenarios = st.scenarios.filter((s) => s.active);
      if (activeScenarios.length === 0) return;
      busy.current = true;
      try {
        const priorities = computeZonePriorities(st);
        const situation = {
          region: st.city.name,
          zones: priorities.map((p) => ({
            name: p.name,
            rank: p.rank,
            score: p.score,
            affected: p.populationEst,
            openRequests: p.openRequests,
            medical: p.medicalRequests,
            respondersOnSite: p.responders,
            center: p.centroid,
          })),
          hubs: st.carePoints.map((c) => ({
            name: c.name,
            pos: c.pos,
            hub: !!c.isHub,
            state: hubState(c, st.buses),
            crew: c.servedBy.length,
            openNeed: c.needScore,
          })),
          fleet: {
            total: st.buses.length,
            deployed: st.buses.filter((b) => b.status === "deployed").length,
            enroute: st.buses.filter((b) => b.status === "enroute").length,
            idleCapable: st.buses.filter(
              (b) =>
                !b.assignedCarePointId &&
                (b.status === "standby" || b.status === "deployed") &&
                computeSupplyScore(b) >= 3,
            ).length,
            lineBusesInView: st.liveBusCount,
          },
          openDemand: st.demand
            .filter((d) => !d.resolved)
            .map((d) => ({ pos: d.pos, category: d.category, count: d.count ?? 1 })),
          lighthousesOpen: st.lighthouses.filter((l) => l.status !== "crit").length,
        };

        const res = await fetch("/api/coordinate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ situation }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          summary?: string;
          actions?: {
            type: string;
            name: string;
            lat: number;
            lng: number;
            reason: string;
            title: string;
            message: string;
          }[];
          mock?: boolean;
        };
        if (data.mock) return; // quiet in mock mode

        const s = useAppStore.getState();
        if (data.summary) s.logJournal(`KI-Koordinator: ${data.summary}`);

        let hubsCreated = 0;
        for (const a of (data.actions ?? []).slice(0, 3)) {
          if (a.type === "note" && a.reason) {
            s.logJournal(`KI-Koordinator: ${a.reason}`);
          } else if (a.type === "create-hub" && hubsCreated < 2 && a.lat && a.lng) {
            const pos: [number, number] = [a.lat, a.lng];
            // guardrails: inside an active zone, real gap, cap respected
            const inZone = s.blackoutZones.some((z) => pointInPolygon(pos, z.polygon));
            const gap = !s.carePoints.some(
              (c) => c.status !== "served" && distanceKm(c.pos, pos) < 0.8,
            );
            if (!inZone || !gap) continue;
            const id = s.addCarePoint({
              name: a.name?.trim() || "Care Hub (KI-Koordinator)",
              pos,
              isHub: true,
              createdBy: "ai",
            });
            // the owning scenario adopts the hub so toggling off cleans up
            const owner = s.scenarios.find(
              (sc) =>
                sc.active &&
                s.blackoutZones.some(
                  (z) => sc.zoneIds.includes(z.id) && pointInPolygon(pos, z.polygon),
                ),
            );
            if (owner) {
              useAppStore.setState((cur) => ({
                scenarios: cur.scenarios.map((sc) =>
                  sc.id === owner.id
                    ? { ...sc, carePointIds: [...sc.carePointIds, id] }
                    : sc,
                ),
              }));
            }
            s.logJournal(`KI-Koordinator richtet „${a.name}“ ein — ${a.reason}`);
            hubsCreated++;
          } else if (
            a.type === "broadcast" &&
            a.title &&
            Date.now() - lastBroadcast.current > BROADCAST_COOLDOWN_MS
          ) {
            lastBroadcast.current = Date.now();
            s.addAlert({
              severity: "info",
              title: a.title,
              message: a.message || a.reason,
              zone: s.city.name,
              audience: "all",
              channels: ["Cell Broadcast", "App-Push"],
            });
          }
        }
      } catch {
        // network/model hiccup: next cycle tries again
      } finally {
        busy.current = false;
      }
    };

    const t = setInterval(run, CYCLE_MS);
    // first pass shortly after a scenario starts, not a full cycle later
    const kick = setTimeout(run, 12_000);
    return () => {
      clearInterval(t);
      clearTimeout(kick);
    };
  }, []);

  return null;
}
