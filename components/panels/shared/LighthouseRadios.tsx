"use client";

import { useAppStore } from "@/store/useAppStore";
import { Card, SectionTitle, Pill, StatusDot } from "@/components/ui/primitives";
import { BUS_STATUS } from "@/lib/status";
import { useT } from "@/lib/i18n";
import type { Role } from "@/lib/types";
import { Radio, Bus, Landmark } from "lucide-react";

export default function LighthouseRadios({ role, compact }: { role: Role; compact?: boolean }) {
  const t = useT();
  const buses = useAppStore((s) => s.buses);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const select = useAppStore((s) => s.select);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  const official = lighthouses.filter((l) => l.type === "official" || l.type === "shelter");
  const limit = role === "driver" ? 4 : official.length;

  function busesForLighthouse(lhId: string) {
    const assigned = buses.filter((b) => b.assignedLighthouseId === lhId);
    const patrol = buses.filter((b) => b.patrol?.includes(lhId) && !assigned.some((a) => a.id === b.id));
    return [...assigned, ...patrol];
  }

  return (
    <div>
      <SectionTitle
        right={
          <span className="inline-flex items-center gap-1 text-[11px] text-dim">
            <Radio className="h-3 w-3" /> {official.length}
          </span>
        }
      >
        {t("radio.title")}
      </SectionTitle>
      <div className={`mt-2 space-y-2 ${compact ? "max-h-48 overflow-y-auto scroll-thin" : ""}`}>
        {official.slice(0, limit).map((lh) => {
          const linked = busesForLighthouse(lh.id);
          const deployed = linked.filter((b) => b.status === "deployed" || b.status === "enroute");
          return (
            <Card
              key={lh.id}
              onClick={() => {
                select({ kind: "lighthouse", id: lh.id });
                requestFlyTo(lh.pos, 15);
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-bg2">
                    <Landmark className="h-4 w-4 text-muted" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-fg">{lh.name}</div>
                    <div className="text-[11px] text-muted">
                      {lh.occupancy}/{lh.capacity} · {deployed.length} {t("radio.busesLinked")}
                    </div>
                  </div>
                </div>
                {role === "government" && lh.catchmentResidents && (
                  <span className="tabular shrink-0 text-[10px] text-dim">
                    ~{Math.round(lh.catchmentResidents / 1000)}k
                  </span>
                )}
              </div>
              {linked.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {linked.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        select({ kind: "bus", id: b.id });
                        requestFlyTo(b.pos, 16);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-2 py-1 text-[11px] font-medium text-fg hover:bg-bg2"
                    >
                      <Bus className="h-3 w-3 text-dim" />
                      {b.callsign}
                      <Pill status={BUS_STATUS[b.status].status} className="!px-1 !py-0 text-[9px]">
                        <StatusDot status={BUS_STATUS[b.status].status} />
                        {t(`bus.${b.status}`)}
                      </Pill>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-1.5 text-[11px] text-dim">{t("radio.noBus")}</div>
              )}
            </Card>
          );
        })}
      </div>
      {role === "driver" && (
        <div className="mt-2 text-[11px] text-dim">{t("radio.driverHint")}</div>
      )}
    </div>
  );
}
