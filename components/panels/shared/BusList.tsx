"use client";

import { useAppStore } from "@/store/useAppStore";
import { Card, Pill, StatusDot, Meter } from "@/components/ui/primitives";
import { BUS_STATUS, occupancyStatus, computeSupplyScore, supplyScoreStatus } from "@/lib/status";
import { distanceKm } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { LatLng } from "@/lib/types";
import { Bus } from "lucide-react";

const WALK_KMH = 4.5;

/**
 * Bus-first list: nearest units first with a walking-time estimate
 * (more useful than raw km for citizens), occupancy, and a clear
 * "deployable" tag for standby units. `limit` keeps citizen views short.
 */
export default function BusList({ origin, limit }: { origin: LatLng; limit?: number }) {
  const t = useT();
  const buses = useAppStore((s) => s.buses);
  const select = useAppStore((s) => s.select);
  const selection = useAppStore((s) => s.selection);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  const sorted = buses
    .map((b) => ({ ...b, km: distanceKm(b.pos, origin) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, limit ?? buses.length);

  return (
    <div className="space-y-2">
      {sorted.map((b) => {
        const active = selection?.kind === "bus" && selection.id === b.id;
        const deployable = b.status === "standby";
        const walkMin = Math.max(1, Math.round((b.km / WALK_KMH) * 60));
        return (
          <Card
            key={b.id}
            active={active}
            onClick={() => {
              select({ kind: "bus", id: b.id });
              requestFlyTo(b.pos, 15);
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-line">
                  <Bus className="h-3.5 w-3.5 text-dim" strokeWidth={1.5} />
                </span>
                <div className="leading-tight">
                  <div className="text-sm font-semibold text-fg">{b.callsign}</div>
                  <div className="text-xs text-muted tabular">
                    {t("walk.min", { n: walkMin })} · {b.km.toFixed(1)} km
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                {deployable ? (
                  <Pill status="info" className="border-fg/30 text-fg">
                    {t("deployable")}
                  </Pill>
                ) : (
                  <Pill status={BUS_STATUS[b.status].status}>{t(`bus.${b.status}`)}</Pill>
                )}
              </div>
            </div>
            <div className="mt-2 flex items-center gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <StatusDot status={occupancyStatus(b.occupancy, b.capacity)} />
                <span className="tabular">{b.occupancy}/{b.capacity}</span> {t("aboard")}
              </span>
              {b.assignedZone && <span>{b.assignedZone}</span>}
            </div>
            <div className="mt-2">
              <Meter
                label={t("supplies")}
                right={`${computeSupplyScore(b)}/10`}
                value={computeSupplyScore(b)}
                max={10}
                status={supplyScoreStatus(computeSupplyScore(b))}
              />
            </div>
          </Card>
        );
      })}
    </div>
  );
}
