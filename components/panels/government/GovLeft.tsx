"use client";

import { useAppStore } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import BusList from "@/components/panels/shared/BusList";
import LighthouseRadios from "@/components/panels/shared/LighthouseRadios";
import { Stat, SectionTitle } from "@/components/ui/primitives";
import { timeAgo } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { Bus, TriangleAlert } from "lucide-react";
import type { Status } from "@/lib/types";

const ALERT_COLOR: Record<Status, string> = {
  crit: "text-crit",
  warn: "text-warn",
  ok: "text-dim",
  info: "text-dim",
};

export default function GovLeft() {
  const t = useT();
  const buses = useAppStore((s) => s.buses);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const alerts = useAppStore((s) => s.alerts);
  const blackout = useAppStore((s) => s.blackoutZones);
  const containers = useAppStore((s) => s.containers);
  const liveBusCount = useAppStore((s) => s.liveBusCount);
  const city = useAppStore((s) => s.city);
  const openDemand = useAppStore((s) => s.demand.filter((d) => !d.resolved).length);

  const deployed = buses.filter((b) => b.status === "deployed").length;
  const moving = buses.filter((b) => b.status === "enroute").length;
  const standby = buses.filter((b) => b.status === "standby").length;
  const sheltered =
    buses.reduce((n, b) => n + b.occupancy, 0) + lighthouses.reduce((n, l) => n + l.occupancy, 0);
  const affected = blackout.reduce((n, z) => n + z.populationEst, 0);
  const lockersFree = containers.reduce(
    (n, c) => n + (c.chargingLockers.total - c.chargingLockers.inUse),
    0,
  );

  // Population figures scale from the affected zones, NOT from the handful
  // of map markers (those are a sample). Berlin avg household 1.8 persons;
  // ~6% of affected households register within the first hours; BBK plans
  // for ~1% of residents needing active assistance.
  const AVG_HOUSEHOLD = 1.8;
  const REGISTRATION_RATE = 0.06;
  const regHouseholds = Math.round((affected / AVG_HOUSEHOLD) * REGISTRATION_RATE);
  const regPeople = Math.round(regHouseholds * AVG_HOUSEHOLD);
  const needHelp = Math.round(affected * 0.01);
  const locale = "de-DE";

  return (
    <>
      <PanelHeader
        title={t("gov.fleet")}
        sub={`${city.name} · live`}
        icon={<Bus className="h-4 w-4 text-muted" />}
      />
      <PanelBody>
        {/* 4 headline numbers — everything else stays on the map */}
        <div className="grid grid-cols-2 gap-2">
          <Stat label={t("gov.busesActive")} value={`${deployed}/${buses.length}`} sub={t("gov.enroute", { n: moving })} />
          <Stat label={t("gov.sheltered")} value={sheltered.toLocaleString(locale)} sub={t("gov.inHubs")} />
          <Stat label={t("gov.affected")} value={`${Math.round(affected / 1000)}k`} status="crit" sub={t("gov.inBlackout")} />
          <Stat label={t("gov.atRisk")} value={needHelp.toLocaleString(locale)} status={needHelp ? "warn" : undefined} sub={t("gov.lowSupplies")} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Stat label={t("gov.standby")} value={standby} sub={t("gov.ready")} />
          <Stat label={t("gov.openRequests")} value={openDemand} status={openDemand > 5 ? "warn" : undefined} sub={t("gov.citizenAsks")} />
          <Stat label={t("gov.lighthouses")} value={lighthouses.filter((l) => l.type === "official").length} sub={t("gov.radioSites")} />
        </div>
        {/* secondary figures in one quiet line */}
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 px-1 text-[11px] text-dim">
          <span>
            {regHouseholds.toLocaleString(locale)} {t("gov.households")} ({t("gov.people", { n: regPeople.toLocaleString(locale) })})
          </span>
          <span>· {containers.length}× Conterbase · {lockersFree} {t("gov.lockersFree")}</span>
          <span>· {liveBusCount} {t("gov.transitLive")}</span>
        </div>

        <LighthouseRadios role="government" />

        <div>
          <SectionTitle right={<span className="text-[11px] text-dim">{t("nearestFirst")}</span>}>
            {t("gov.busUnits")}
          </SectionTitle>
          <div className="mt-2">
            <BusList origin={city.center} variant="government" />
          </div>
        </div>

        <div>
          <SectionTitle right={<span className="text-[11px] text-dim">{alerts.length}</span>}>
            {t("gov.warnings")}
          </SectionTitle>
          <div className="mt-2 space-y-2">
            {alerts.slice(0, 4).map((a) => (
              <div key={a.id} className="flex gap-2.5 rounded-lg border border-line bg-panel p-2.5">
                <TriangleAlert className={`h-4 w-4 shrink-0 ${ALERT_COLOR[a.severity]}`} />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-fg">{a.title}</div>
                  <div className="truncate text-[11px] text-dim">
                    {a.zone} · {timeAgo(a.createdAt)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </PanelBody>
    </>
  );
}
