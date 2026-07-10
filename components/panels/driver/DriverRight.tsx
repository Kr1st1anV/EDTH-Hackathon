"use client";

import { useAppStore } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import { Card, SectionTitle, Btn } from "@/components/ui/primitives";
import { CATEGORY_META } from "@/lib/status";
import { useT } from "@/lib/i18n";
import type { BusStatus } from "@/lib/types";
import { clamp } from "@/lib/utils";
import { Radio, Plug, Satellite, Wifi, Flame, Minus, Plus, Package } from "lucide-react";

const STATUSES: BusStatus[] = ["deployed", "enroute", "resupply", "standby"];

export default function DriverRight() {
  const t = useT();
  const buses = useAppStore((s) => s.buses);
  const currentBusId = useAppStore((s) => s.currentBusId);
  const updateBus = useAppStore((s) => s.updateBus);
  const addDemand = useAppStore((s) => s.addDemand);
  const addAlert = useAppStore((s) => s.addAlert);

  const bus = buses.find((b) => b.id === currentBusId) ?? buses[0];

  function setOcc(delta: number) {
    updateBus(bus.id, { occupancy: clamp(bus.occupancy + delta, 0, bus.capacity) });
  }

  function requestResupply() {
    updateBus(bus.id, { status: "resupply" });
    addAlert({
      severity: "warn",
      title: `${bus.callsign} requests resupply`,
      message: `${bus.callsign} in ${bus.assignedZone ?? "field"} is low on supplies/fuel.`,
      zone: bus.assignedZone ?? "field",
      audience: ["government"],
    });
    addDemand({ pos: bus.pos, category: "other", label: `Resupply ${bus.callsign}`, urgency: "high", citizenId: bus.id });
  }

  return (
    <>
      <PanelHeader title={t("drv.systems")} sub={bus.callsign} icon={<Radio className="h-4 w-4 text-muted" />} />
      <PanelBody>
        {/* status */}
        <Card>
          <SectionTitle>{t("drv.status")}</SectionTitle>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {STATUSES.map((s) => (
              <button
                key={s}
                onClick={() => updateBus(bus.id, { status: s })}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                  bus.status === s
                    ? "border-fg bg-fg text-white"
                    : "border-line bg-bg text-muted hover:bg-bg2"
                }`}
              >
                {t(`bus.${s}`)}
              </button>
            ))}
          </div>
        </Card>

        {/* occupancy control */}
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-dim">{t("drv.aboard")}</div>
              <div className="tabular text-2xl font-semibold text-fg">{bus.occupancy}<span className="text-sm text-muted">/{bus.capacity}</span></div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setOcc(-1)} className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-bg text-fg hover:bg-bg2">
                <Minus className="h-4 w-4" />
              </button>
              <button onClick={() => setOcc(1)} className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-bg text-fg hover:bg-bg2">
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </Card>

        {/* systems */}
        <Card>
          <SectionTitle>{t("drv.systems")}</SectionTitle>
          <div className="mt-2 space-y-2">
            <Toggle
              icon={<Flame className="h-4 w-4" />}
              label={t("drv.heating")}
              on={bus.heating}
              detail={`${bus.cabinTempC}°C`}
              onToggle={() => updateBus(bus.id, { heating: !bus.heating, cabinTempC: bus.heating ? 12 : 22 })}
            />
            <Toggle
              icon={<Satellite className="h-4 w-4" />}
              label={t("drv.starlink")}
              on={bus.connectivity.starlink}
              detail={bus.connectivity.starlink ? t("drv.linked") : t("drv.off")}
              onToggle={() => updateBus(bus.id, { connectivity: { ...bus.connectivity, starlink: !bus.connectivity.starlink } })}
            />
            <Toggle
              icon={<Wifi className="h-4 w-4" />}
              label={t("drv.wifi")}
              on={bus.connectivity.meshLinked}
              detail={t("drv.clients", { n: bus.connectivity.wifiClients })}
              onToggle={() => updateBus(bus.id, { connectivity: { ...bus.connectivity, meshLinked: !bus.connectivity.meshLinked } })}
            />
            <div className="flex items-center justify-between rounded-lg border border-line bg-bg px-3 py-2 text-sm">
              <span className="flex items-center gap-2 text-muted"><Plug className="h-4 w-4 text-dim" /> {t("drv.ports")}</span>
              <span className="tabular text-fg">{t("drv.inUse", { a: bus.chargingPorts.inUse, b: bus.chargingPorts.total })}</span>
            </div>
          </div>
        </Card>

        {/* loadout */}
        <Card>
          <SectionTitle>{t("drv.loadout")}</SectionTitle>
          <div className="mt-2 space-y-1.5">
            {bus.loadout.map((it, i) => {
              const Icon = CATEGORY_META[it.category].icon;
              return (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-fg">
                    <Icon className="h-4 w-4 text-dim" /> {it.label}
                  </span>
                  <span className="tabular text-muted">{it.quantity} {it.unit}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Btn variant="status" status="warn" className="w-full" onClick={requestResupply}>
          <Package className="h-4 w-4" /> {t("drv.resupply")}
        </Btn>
      </PanelBody>
    </>
  );
}

function Toggle({ icon, label, on, detail, onToggle }: { icon: React.ReactNode; label: string; on: boolean; detail: string; onToggle: () => void }) {
  return (
    <button onClick={onToggle} className="flex w-full items-center justify-between rounded-lg border border-line bg-bg px-3 py-2 text-sm hover:bg-bg2">
      <span className="flex items-center gap-2 text-fg">
        <span className={on ? "text-fg" : "text-dim"}>{icon}</span>
        {label}
      </span>
      <span className="flex items-center gap-2">
        <span className="tabular text-[11px] text-muted">{detail}</span>
        <span className={`h-4 w-7 rounded-full p-0.5 transition-colors ${on ? "bg-fg" : "bg-line2"}`}>
          <span className={`block h-3 w-3 rounded-full bg-white transition-transform ${on ? "translate-x-3" : ""}`} />
        </span>
      </span>
    </button>
  );
}
