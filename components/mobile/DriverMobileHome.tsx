"use client";

import { useAppStore } from "@/store/useAppStore";
import { computeSupplyScore } from "@/lib/status";
import { useT } from "@/lib/i18n";
import { distanceKm } from "@/lib/utils";
import type { BusStatus } from "@/lib/types";
import { clamp } from "@/lib/utils";
import {
  BellRing,
  Check,
  Navigation,
  Thermometer,
  Flame,
  Satellite,
  Wifi,
  Plug,
  Package,
  ChevronRight,
  Minus,
  Plus,
} from "lucide-react";

const STATUSES: BusStatus[] = ["deployed", "enroute", "resupply", "standby"];

export default function DriverMobileHome({ section = "mission" }: { section?: "mission" | "controls" }) {
  const t = useT();
  const buses = useAppStore((s) => s.buses);
  const currentBusId = useAppStore((s) => s.currentBusId);
  const setCurrentBus = useAppStore((s) => s.setCurrentBus);
  const updateBus = useAppStore((s) => s.updateBus);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const carePoints = useAppStore((s) => s.carePoints);
  const depot = useAppStore((s) => s.depot);
  const pendingPings = useAppStore((s) => s.pendingPings);
  const acceptPing = useAppStore((s) => s.acceptPing);
  const addAlert = useAppStore((s) => s.addAlert);
  const addDemand = useAppStore((s) => s.addDemand);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  const bus = buses.find((b) => b.id === currentBusId) ?? buses[0];
  const supplyScore = computeSupplyScore(bus);
  const ping = pendingPings[bus.id];
  const pingCp = ping ? carePoints.find((c) => c.id === ping.carePointId) : undefined;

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

  function requestResupply() {
    updateBus(bus.id, { status: "resupply" });
    addAlert({
      severity: "warn",
      title: `${bus.callsign} requests resupply`,
      message: `${bus.callsign} in ${bus.assignedZone ?? "field"} is low on supplies/fuel.`,
      zone: bus.assignedZone ?? "field",
      audience: ["government"],
    });
    addDemand({
      pos: bus.pos,
      category: "other",
      label: `Resupply ${bus.callsign}`,
      urgency: "high",
      citizenId: bus.id,
    });
  }

  if (section === "controls") {
    return (
      <div className="app-scroll-body">
        <div className="app-section-label">{t("drv.systems")}</div>
        <ToggleRow
          icon={<Flame className="h-4 w-4" />}
          label={t("drv.heating")}
          detail={`${bus.cabinTempC}°C`}
          on={bus.heating}
          onToggle={() => updateBus(bus.id, { heating: !bus.heating, cabinTempC: bus.heating ? 12 : 22 })}
        />
        <ToggleRow
          icon={<Satellite className="h-4 w-4" />}
          label={t("drv.starlink")}
          detail={bus.connectivity.starlink ? t("drv.linked") : t("drv.off")}
          on={bus.connectivity.starlink}
          onToggle={() =>
            updateBus(bus.id, {
              connectivity: { ...bus.connectivity, starlink: !bus.connectivity.starlink },
            })
          }
        />
        <ToggleRow
          icon={<Wifi className="h-4 w-4" />}
          label={t("drv.wifi")}
          detail={t("drv.clients", { n: bus.connectivity.wifiClients })}
          on={bus.connectivity.meshLinked}
          onToggle={() =>
            updateBus(bus.id, {
              connectivity: { ...bus.connectivity, meshLinked: !bus.connectivity.meshLinked },
            })
          }
        />
        <div className="app-row text-sm">
          <Plug className="h-4 w-4 text-dim" />
          <span className="text-muted">{t("drv.ports")}</span>
          <span className="ml-auto tabular text-fg">
            {t("drv.inUse", { a: bus.chargingPorts.inUse, b: bus.chargingPorts.total })}
          </span>
        </div>
        <div className="app-row text-sm">
          <Thermometer className="h-4 w-4 text-dim" />
          <span className="text-muted">{t("drv.cabin")}</span>
          <span className="ml-auto tabular text-fg">{bus.cabinTempC}°C</span>
        </div>
        <div className="app-row text-sm">
          <Package className="h-4 w-4 text-dim" />
          <span className="text-muted">Fuel</span>
          <span className="ml-auto tabular text-fg">{bus.fuelPct}%</span>
        </div>

        <div className="app-section-label">{t("drv.aboard")}</div>
        <div className="app-row">
          <div className="mx-auto flex items-center gap-3">
            <button type="button" className="app-icon-btn" onClick={() => updateBus(bus.id, { occupancy: clamp(bus.occupancy - 1, 0, bus.capacity) })}>
              <Minus className="h-4 w-4" />
            </button>
            <span className="tabular text-lg font-semibold">{bus.occupancy}/{bus.capacity}</span>
            <button type="button" className="app-icon-btn" onClick={() => updateBus(bus.id, { occupancy: clamp(bus.occupancy + 1, 0, bus.capacity) })}>
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button type="button" className="app-cta app-cta-warn" onClick={requestResupply}>
          {t("drv.resupply")}
        </button>

        <div className="app-section-label">Demo</div>
        <div className="px-4 pb-4">
          <select
            value={bus.id}
            onChange={(e) => setCurrentBus(e.target.value)}
            className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg"
          >
            {buses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.callsign}
              </option>
            ))}
          </select>
        </div>

        <div className="app-footer-spacer" />
      </div>
    );
  }

  return (
    <div className="app-scroll-body">
      {ping && pingCp && (
        <div className="app-banner app-banner-crit">
          <BellRing className="mr-2 inline h-4 w-4" />
          {t("ping.body", {
            name: pingCp.name,
            n: pingCp.needScore,
            km: distanceKm(bus.pos, pingCp.pos).toFixed(1),
          })}
          <button
            type="button"
            className="app-cta mt-3 w-full py-2.5 text-sm"
            onClick={() => {
              acceptPing(bus.id);
              requestFlyTo(pingCp.pos, 14);
            }}
          >
            <Check className="inline h-4 w-4" /> {t("ping.accept")}
          </button>
        </div>
      )}

      <div className="app-section-label">{bus.callsign}</div>
      <div className="app-stat-line">
        <span>{t(`bus.${bus.status}`)}</span>
        <span className="text-dim">·</span>
        <span>{bus.occupancy}/{bus.capacity} {t("aboard")}</span>
        <span className="text-dim">·</span>
        <span>{supplyScore}/10 {t("supplies")}</span>
      </div>

      {target && (
        <button
          type="button"
          className="app-row"
          onClick={() => requestFlyTo(target.pos, 15)}
        >
          <Navigation className="h-4 w-4 text-dim" />
          <div className="flex-1 text-left">
            <div className="text-sm font-medium text-fg">{target.name}</div>
            <div className="text-xs text-muted">
              {distLabel(target, bus, depotRun, t)}
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-dim" />
        </button>
      )}

      <div className="app-section-label">{t("drv.status")}</div>
      <div className="app-chip-scroll">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => updateBus(bus.id, { status: s })}
            className={`app-chip ${bus.status === s ? "app-chip-on" : ""}`}
          >
            {t(`bus.${s}`)}
          </button>
        ))}
      </div>

      <div className="app-footer-spacer" />
    </div>
  );
}

function distLabel(
  target: { name: string; pos: [number, number] },
  bus: { pos: [number, number] },
  depotRun: boolean,
  t: (k: string, v?: Record<string, string | number>) => string,
) {
  const km = distanceKm(bus.pos, target.pos);
  const eta = Math.max(1, Math.round(km / 0.5));
  return depotRun
    ? `${t("drv.depotRun")} · ${km.toFixed(1)} km`
    : `${km.toFixed(1)} km · ~${eta} min`;
}

function ToggleRow({
  icon,
  label,
  detail,
  on,
  onToggle,
}: {
  icon: React.ReactNode;
  label: string;
  detail: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button type="button" className="app-row" onClick={onToggle}>
      <span className="text-dim">{icon}</span>
      <span className="flex-1 text-left text-sm text-fg">{label}</span>
      <span className="text-xs text-muted">{detail}</span>
      <span className={`app-toggle ${on ? "app-toggle-on" : ""}`}>
        <span className="app-toggle-knob" />
      </span>
    </button>
  );
}
