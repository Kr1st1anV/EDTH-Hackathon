"use client";

import { useAppStore } from "@/store/useAppStore";
import { Card, Pill, StatusDot, Meter } from "@/components/ui/primitives";
import { BUS_STATUS, occupancyStatus, computeSupplyScore, supplyScoreStatus } from "@/lib/status";
import { distanceKm } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { LatLng, Role } from "@/lib/types";
import { Bus, Footprints } from "lucide-react";

const WALK_KMH = 4.5;

export default function BusList({
  origin,
  limit,
  variant = "government",
}: {
  origin: LatLng;
  limit?: number;
  variant?: Role | "government";
}) {
  const t = useT();
  const buses = useAppStore((s) => s.buses);
  const select = useAppStore((s) => s.select);
  const selection = useAppStore((s) => s.selection);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const guideTo = useAppStore((s) => s.guideTo);
  const citizens = useAppStore((s) => s.citizens);
  const currentCitizenId = useAppStore((s) => s.currentCitizenId);

  const isCitizen = variant === "citizen";
  const isDriver = variant === "driver";
  const me = citizens.find((c) => c.id === currentCitizenId) ?? citizens[0];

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

        if (isCitizen) {
          return (
            <Card
              key={b.id}
              active={active}
              className="p-4"
              onClick={() => {
                select({ kind: "bus", id: b.id });
                requestFlyTo(b.pos, 15);
              }}
            >
              <div className="flex items-center justify-between">
                <div className="text-base font-semibold text-fg">{b.callsign}</div>
                <span className="tabular text-lg font-bold text-fg">{t("walk.min", { n: walkMin })}</span>
              </div>
              {me && (
                <button
                  type="button"
                  className="citizen-cta mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-ok py-3 text-sm font-semibold text-white"
                  onClick={(e) => {
                    e.stopPropagation();
                    void guideTo(b.callsign, b.pos, me.pos);
                    requestFlyTo(b.pos, 16);
                  }}
                >
                  <Footprints className="h-4 w-4" /> {t("guideMe")}
                </button>
              )}
            </Card>
          );
        }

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
                <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2">
                  <Bus className="h-4 w-4 text-muted" />
                </span>
                <div className="leading-tight">
                  <div className="text-sm font-semibold text-fg">{b.callsign}</div>
                  <div className="text-xs text-muted tabular">
                    {t("walk.min", { n: walkMin })} · {b.km.toFixed(1)} km
                    {isDriver && b.assignedZone ? ` · ${b.assignedZone}` : ""}
                  </div>
                </div>
              </div>
              <Pill status={deployable ? "info" : BUS_STATUS[b.status].status}>
                {deployable ? t("deployable") : t(`bus.${b.status}`)}
              </Pill>
            </div>
            <div className="mt-2 flex items-center gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <StatusDot status={occupancyStatus(b.occupancy, b.capacity)} />
                <span className="tabular">{b.occupancy}/{b.capacity}</span> {t("aboard")}
              </span>
              {!isDriver && b.assignedZone && <span>{b.assignedZone}</span>}
              {isDriver && (
                <span className="tabular">
                  {t("supplies")}: {computeSupplyScore(b)}/10 · {b.fuelPct}% fuel
                </span>
              )}
            </div>
            {!isDriver && (
              <div className="mt-2">
                <Meter
                  label={t("supplies")}
                  right={`${computeSupplyScore(b)}/10`}
                  value={computeSupplyScore(b)}
                  max={10}
                  status={supplyScoreStatus(computeSupplyScore(b))}
                />
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
