"use client";

import { useAppStore } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import LighthouseRadios from "@/components/panels/shared/LighthouseRadios";
import { Card, SectionTitle, Meter, Pill, StatusDot, Btn, Stat } from "@/components/ui/primitives";
import { BUS_STATUS, fuelStatus, occupancyStatus, computeSupplyScore, supplyScoreStatus } from "@/lib/status";
import { useT } from "@/lib/i18n";
import { distanceKm, timeAgo } from "@/lib/utils";
import type { Status } from "@/lib/types";
import { Bus, Navigation, Thermometer, Landmark, TriangleAlert, BellRing, Check, Warehouse, CircleDot } from "lucide-react";

const ALERT_BORDER: Record<Status, string> = {
  crit: "border-l-crit",
  warn: "border-l-warn",
  ok: "border-l-line2",
  info: "border-l-line2",
};

const ALERT_ICON: Record<Status, string> = {
  crit: "text-crit",
  warn: "text-warn",
  ok: "text-dim",
  info: "text-dim",
};

export default function DriverLeft() {
  const t = useT();
  const buses = useAppStore((s) => s.buses);
  const currentBusId = useAppStore((s) => s.currentBusId);
  const setCurrentBus = useAppStore((s) => s.setCurrentBus);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const carePoints = useAppStore((s) => s.carePoints);
  const depot = useAppStore((s) => s.depot);
  const pendingPings = useAppStore((s) => s.pendingPings);
  const acceptPing = useAppStore((s) => s.acceptPing);
  const alerts = useAppStore((s) => s.alerts);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  const bus = buses.find((b) => b.id === currentBusId) ?? buses[0];
  const supplyScore = computeSupplyScore(bus);
  const fleetDeployed = buses.filter((b) => b.status === "deployed").length;
  const fleetEnroute = buses.filter((b) => b.status === "enroute").length;

  // dispatcher-aware destination: care point > depot run > lighthouse
  const cpTarget = carePoints.find((c) => c.id === bus.assignedCarePointId);
  const lhTarget = lighthouses.find((l) => l.id === bus.assignedLighthouseId);
  const depotRun = bus.headingToDepot || bus.status === "refilling";
  const target = depotRun
    ? { name: depot.name, pos: depot.pos }
    : cpTarget
      ? { name: cpTarget.name, pos: cpTarget.pos }
      : lhTarget
        ? { name: lhTarget.name, pos: lhTarget.pos }
        : null;
  const distToTarget = target ? distanceKm(bus.pos, target.pos) : null;

  // unacknowledged assignment ping for MY bus (phone-ping simulation)
  const ping = pendingPings[bus.id];
  const pingCp = ping ? carePoints.find((c) => c.id === ping.carePointId) : undefined;

  const driverAlerts = alerts
    .filter((a) => a.audience === "all" || a.audience.includes("driver"))
    .sort((a, b) => b.createdAt - a.createdAt);

  return (
    <>
      <PanelHeader
        title={bus.callsign}
        sub={`Signed in as crew of ${bus.callsign} · ${bus.assignedZone ?? "unassigned"}`}
        icon={<Bus className="h-4 w-4 text-muted" />}
      />
      <PanelBody>
        {/* dispatcher assignment ping (phone-ping simulation) */}
        {ping && pingCp && (
          <div className="ping-card rounded-lg border border-crit/40 bg-critdim p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-crit">
              <BellRing className="h-4 w-4 pulse" /> {t("ping.title")}
            </div>
            <div className="mt-1.5 text-xs leading-relaxed text-fg">
              {t("ping.body", {
                name: pingCp.name,
                n: pingCp.needScore,
                km: distanceKm(bus.pos, pingCp.pos).toFixed(1),
              })}
            </div>
            <Btn
              variant="primary"
              className="mt-2 w-full"
              onClick={() => {
                acceptPing(bus.id);
                requestFlyTo(pingCp.pos, 14);
              }}
            >
              <Check className="h-4 w-4" /> {t("ping.accept")}
            </Btn>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Stat label={t("drv.fleetActive")} value={fleetDeployed} sub={t("drv.deployed")} />
          <Stat label={t("drv.fleetMoving")} value={fleetEnroute} sub={t("drv.enroute")} />
          <Stat label={t("drv.mySupplies")} value={`${supplyScore}/10`} status={supplyScore < 4 ? "warn" : undefined} />
        </div>

        <Card>
          <div className="flex items-center justify-between">
            <Pill status={BUS_STATUS[bus.status].status}>
              <StatusDot status={BUS_STATUS[bus.status].status} />
              {t(`bus.${bus.status}`)}
            </Pill>
            <span className="flex items-center gap-1.5 text-[11px] text-muted">
              <StatusDot status="ok" pulse /> live GPS
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <div className="text-[11px] text-dim">Position</div>
              <div className="tabular text-xs text-fg">{bus.pos[0].toFixed(4)}, {bus.pos[1].toFixed(4)}</div>
            </div>
            <div>
              <div className="text-[11px] text-dim">Heading</div>
              <div className="tabular text-xs text-fg">{Math.round(bus.heading)}°</div>
            </div>
          </div>
        </Card>

        {target && (
          <Card onClick={() => requestFlyTo(target.pos, 15)}>
            <SectionTitle>{t("drv.assignment")}</SectionTitle>
            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2">
                  {depotRun ? (
                    <Warehouse className="h-4 w-4 text-muted" />
                  ) : cpTarget ? (
                    <CircleDot className="h-4 w-4 text-muted" />
                  ) : (
                    <Landmark className="h-4 w-4 text-muted" />
                  )}
                </span>
                <div className="leading-tight">
                  <div className="text-sm font-semibold text-fg">{target.name}</div>
                  <div className="text-[11px] text-dim tabular">{distToTarget?.toFixed(1)} km · ETA {Math.max(1, Math.round((distToTarget ?? 0) / 0.5))} min</div>
                  {depotRun && <div className="text-[11px] text-warn">{t("drv.depotRun")}</div>}
                  {!depotRun && cpTarget && (
                    <div className="text-[11px] text-dim">
                      {t("cp.expected", { n: cpTarget.needScore })}
                    </div>
                  )}
                </div>
              </div>
              <Navigation className="h-4 w-4 text-dim" />
            </div>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Card>
            <Meter label={t("occupancy")} right={`${bus.occupancy}/${bus.capacity}`} value={bus.occupancy} max={bus.capacity} status={occupancyStatus(bus.occupancy, bus.capacity)} />
          </Card>
          <Card>
            <Meter label="Fuel" right={`${bus.fuelPct}%`} value={bus.fuelPct} status={fuelStatus(bus.fuelPct)} />
          </Card>
        </div>

        <Card>
          <Meter
            label={t("supplies")}
            right={`${supplyScore}/10`}
            value={supplyScore}
            max={10}
            status={supplyScoreStatus(supplyScore)}
          />
        </Card>

        <Card>
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-muted"><Thermometer className="h-4 w-4 text-dim" /> {t("drv.cabin")}</span>
            <span className="tabular font-medium text-fg">{bus.cabinTempC}°C</span>
          </div>
        </Card>

        <LighthouseRadios role="driver" compact />

        <div>
          <SectionTitle right={<span className="text-[11px] text-dim">{driverAlerts.length}</span>}>
            {t("drv.alerts")}
          </SectionTitle>
          <div className="mt-2 space-y-2">
            {driverAlerts.length === 0 && (
              <div className="rounded-lg border border-dashed border-line py-4 text-center text-xs text-dim">
                {t("drv.noAlerts")}
              </div>
            )}
            {driverAlerts.slice(0, 6).map((a) => (
              <div
                key={a.id}
                className={`flex gap-2.5 rounded-lg border border-line border-l-2 bg-panel p-2.5 ${ALERT_BORDER[a.severity]}`}
              >
                <TriangleAlert className={`h-4 w-4 shrink-0 ${ALERT_ICON[a.severity]}`} />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-fg">{a.title}</div>
                  <div className="text-[11px] leading-relaxed text-muted">{a.message}</div>
                  <div className="mt-0.5 text-[10px] text-dim">{a.zone} · {timeAgo(a.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* demo-only: switch driver identity for the pitch */}
        <div className="mt-auto border-t border-line pt-3">
          <label className="flex items-center justify-between gap-2 text-[11px] text-dim">
            Demo: driver identity
            <select
              value={bus.id}
              onChange={(e) => setCurrentBus(e.target.value)}
              className="rounded-md border border-line bg-bg px-2 py-1 text-[11px] text-muted outline-none focus:border-fg/40"
            >
              {buses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.callsign}
                </option>
              ))}
            </select>
          </label>
        </div>
      </PanelBody>
    </>
  );
}
