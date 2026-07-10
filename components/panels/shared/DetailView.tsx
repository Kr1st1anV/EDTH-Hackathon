"use client";

import { useAppStore } from "@/store/useAppStore";
import {
  Meter,
  StatusPill,
  StatusDot,
  Pill,
  Card,
  SectionTitle,
  Btn,
} from "@/components/ui/primitives";
import {
  BUS_STATUS,
  fuelStatus,
  occupancyStatus,
  URGENCY,
  CATEGORY_META,
  computeSupplyScore,
  supplyScoreStatus,
  CARE_POINT_STATUS,
} from "@/lib/status";
import { useT } from "@/lib/i18n";
import type { LatLng, Status } from "@/lib/types";
import { timeAgo, distanceKm, gmapsUrl } from "@/lib/utils";
import {
  Bus,
  Navigation,
  Thermometer,
  Users,
  Plug,
  Satellite,
  Wifi,
  Radio,
  Home,
  Shield,
  Landmark,
  Languages,
  Accessibility,
  BatteryCharging,
  Zap,
  MonitorSpeaker,
  Container,
  Footprints,
  X,
  Flame,
  CircleDot,
} from "lucide-react";

function NavigateLink({ pos }: { pos: LatLng }) {
  return (
    <a
      href={gmapsUrl(pos)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-sm font-medium text-fg transition-colors hover:border-line2 hover:bg-bg2"
    >
      <Navigation className="h-4 w-4" /> Navigate
    </a>
  );
}

/** In-app walking guidance to the asset — citizens only (uses "my" position). */
function GuideMeBtn({ name, pos }: { name: string; pos: LatLng }) {
  const role = useAppStore((s) => s.role);
  const citizens = useAppStore((s) => s.citizens);
  const currentCitizenId = useAppStore((s) => s.currentCitizenId);
  const guideTo = useAppStore((s) => s.guideTo);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  if (role !== "citizen") return null;
  const me = citizens.find((c) => c.id === currentCitizenId) ?? citizens[0];
  if (!me) return null;
  return (
    <Btn
      variant="default"
      className="w-full"
      onClick={() => {
        void guideTo(name, pos, me.pos);
        requestFlyTo([(pos[0] + me.pos[0]) / 2, (pos[1] + me.pos[1]) / 2], 15);
      }}
    >
      <Footprints className="h-4 w-4" /> Guide me there (in-app)
    </Btn>
  );
}

function Row({ icon: Icon, label, value }: { icon: typeof Bus; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5 text-sm">
      <span className="flex items-center gap-2 text-muted">
        <Icon className="h-3.5 w-3.5 text-dim" /> {label}
      </span>
      <span className="tabular font-medium text-fg">{value}</span>
    </div>
  );
}

export default function DetailView() {
  const t = useT();
  const role = useAppStore((s) => s.role);
  const selection = useAppStore((s) => s.selection);
  const select = useAppStore((s) => s.select);
  const buses = useAppStore((s) => s.buses);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const citizens = useAppStore((s) => s.citizens);
  const demand = useAppStore((s) => s.demand);
  const containers = useAppStore((s) => s.containers);
  const carePoints = useAppStore((s) => s.carePoints);
  const resolveDemand = useAppStore((s) => s.resolveDemand);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  if (!selection) return null;

  const header = (title: string, sub: string) => (
    <div className="mb-3 flex items-start justify-between">
      <div>
        <div className="text-base font-semibold text-fg">{title}</div>
        <div className="text-xs text-muted">{sub}</div>
      </div>
      <button onClick={() => select(null)} className="rounded p-1 text-dim hover:bg-elev hover:text-fg">
        <X className="h-4 w-4" />
      </button>
    </div>
  );

  if (selection.kind === "bus") {
    const b = buses.find((x) => x.id === selection.id);
    if (!b) return null;

    if (role === "citizen") {
      const me = citizens.find((c) => c.id === useAppStore.getState().currentCitizenId) ?? citizens[0];
      const km = me ? distanceKm(b.pos, me.pos) : 0;
      const walkMin = Math.max(1, Math.round((km / 4.5) * 60));
      return (
        <div>
          {header(b.callsign, t("place.bus"))}
          <div className="space-y-3">
            <Card className="p-4 text-center">
              <div className="tabular text-3xl font-bold text-fg">{walkMin}</div>
              <div className="text-sm text-muted">{t("cit.walkLabel")}</div>
              <Pill status={BUS_STATUS[b.status].status} className="mt-3">
                <StatusDot status={BUS_STATUS[b.status].status} />
                {t(`bus.${b.status}`)}
              </Pill>
            </Card>
            <GuideMeBtn name={b.callsign} pos={b.pos} />
            <NavigateLink pos={b.pos} />
          </div>
        </div>
      );
    }

    return (
      <div>
        {header(b.callsign, "Mobile care unit")}
        <div className="mb-3 flex items-center gap-2">
          <Pill status={BUS_STATUS[b.status].status}>
            <StatusDot status={BUS_STATUS[b.status].status} />
            {BUS_STATUS[b.status].label}
          </Pill>
          {b.assignedZone && (
            <span className="text-xs text-muted">Zone: {b.assignedZone}</span>
          )}
        </div>

        <div className="space-y-3">
          <Card>
            <Meter
              label="Occupancy"
              right={`${b.occupancy}/${b.capacity}`}
              value={b.occupancy}
              max={b.capacity}
              status={occupancyStatus(b.occupancy, b.capacity)}
            />
          </Card>
          <div className="grid grid-cols-2 gap-2">
            <Card>
              <Meter label="Generator fuel" right={`${b.fuelPct}%`} value={b.fuelPct} status={fuelStatus(b.fuelPct)} />
            </Card>
            <Card>
              <div className="divide-y divide-line">
                <Row icon={Thermometer} label="Cabin" value={`${b.cabinTempC}°C`} />
              </div>
            </Card>
          </div>

          <Card>
            <Meter
              label={t("supplies")}
              right={`${computeSupplyScore(b)}/10`}
              value={computeSupplyScore(b)}
              max={10}
              status={supplyScoreStatus(computeSupplyScore(b))}
            />
          </Card>

          <Card>
            <SectionTitle>Onboard</SectionTitle>
            <div className="mt-1 divide-y divide-line">
              <Row icon={Plug} label="Charging ports" value={`${b.chargingPorts.inUse}/${b.chargingPorts.total}`} />
              <Row icon={Satellite} label="Starlink" value={b.connectivity.starlink ? "Linked" : "—"} />
              <Row icon={Wifi} label="Wi-Fi clients" value={b.connectivity.wifiClients} />
              <Row icon={Radio} label="Mesh" value={b.connectivity.meshLinked ? "Active" : "—"} />
            </div>
          </Card>

          <Card>
            <SectionTitle>Loadout</SectionTitle>
            <div className="mt-2 space-y-1.5">
              {b.loadout.map((it, i) => {
                const Icon = CATEGORY_META[it.category].icon;
                return (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-fg">
                      <Icon className="h-4 w-4 text-dim" />
                      {it.label}
                    </span>
                    <span className="tabular text-muted">
                      {it.quantity} {it.unit}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-2">
            <Btn variant="default" onClick={() => requestFlyTo(b.pos, 15)}>
              <Bus className="h-4 w-4" /> Center on unit
            </Btn>
            <NavigateLink pos={b.pos} />
          </div>
          <GuideMeBtn name={b.callsign} pos={b.pos} />
        </div>
      </div>
    );
  }

  if (selection.kind === "carepoint") {
    const c = carePoints.find((x) => x.id === selection.id);
    if (!c) return null;
    const assigned = buses.filter((b) => c.servedBy.includes(b.id));
    const servedPct = c.needTotal ? Math.round(((c.needTotal - c.needScore) / c.needTotal) * 100) : 0;
    return (
      <div>
        {header(c.name, c.isHub ? t("cp.hubBadge") : t("legend.carePoint"))}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Pill status={CARE_POINT_STATUS[c.status]}>
            <StatusDot status={CARE_POINT_STATUS[c.status]} />
            {t(`cp.${c.status}`)}
          </Pill>
          {c.isHub && (
            <Pill status="warn">
              <Flame className="h-3 w-3" /> {t("cp.hubBadge")}
            </Pill>
          )}
          <span className="text-xs text-muted">{timeAgo(c.createdAt)}</span>
        </div>

        <div className="space-y-3">
          <Card>
            <Meter
              label={t("cp.need")}
              right={`${c.needScore}/${c.needTotal}`}
              value={c.needScore}
              max={Math.max(1, c.needTotal)}
              status={CARE_POINT_STATUS[c.status]}
            />
            <div className="mt-1.5 text-[11px] text-muted">
              {t("cp.expected", { n: c.needScore })} · {servedPct}%
            </div>
          </Card>

          <Card>
            <SectionTitle>{t("cp.networked")}</SectionTitle>
            <div className="mt-2 space-y-1.5">
              {assigned.length === 0 && (
                <div className="text-xs text-dim">{t("cp.noBus")}</div>
              )}
              {assigned.map((b) => (
                <button
                  key={b.id}
                  onClick={() => select({ kind: "bus", id: b.id })}
                  className="flex w-full items-center justify-between rounded-lg border border-line bg-bg px-2.5 py-2 text-sm hover:bg-bg2"
                >
                  <span className="flex items-center gap-2 text-fg">
                    <Bus className="h-4 w-4 text-dim" /> {b.callsign}
                  </span>
                  <Pill status={BUS_STATUS[b.status].status}>{t(`bus.${b.status}`)}</Pill>
                </button>
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-2">
            <Btn variant="default" onClick={() => requestFlyTo(c.pos, 15)}>
              <CircleDot className="h-4 w-4" /> {t("recenter")}
            </Btn>
            <NavigateLink pos={c.pos} />
          </div>
          <GuideMeBtn name={c.name} pos={c.pos} />
        </div>
      </div>
    );
  }

  if (selection.kind === "lighthouse") {
    const lh = lighthouses.find((x) => x.id === selection.id);
    if (!lh) return null;
    const linkedBuses = buses.filter(
      (b) => b.assignedLighthouseId === lh.id || b.patrol?.includes(lh.id),
    );

    if (role === "citizen") {
      const me = citizens.find((c) => c.id === useAppStore.getState().currentCitizenId) ?? citizens[0];
      const km = me ? distanceKm(lh.pos, me.pos) : 0;
      const walkMin = Math.max(1, Math.round((km / 4.5) * 60));
      return (
        <div>
          {header(lh.name, lh.type === "shelter" ? t("place.shelter") : t("place.official"))}
          <div className="space-y-3">
            <Card className="p-4 text-center">
              <div className="tabular text-3xl font-bold text-fg">{walkMin}</div>
              <div className="text-sm text-muted">{t("cit.walkLabel")}</div>
              <div className="mt-2 text-xs text-muted">{lh.services.slice(0, 4).join(" · ")}</div>
            </Card>
            <GuideMeBtn name={lh.name} pos={lh.pos} />
            <NavigateLink pos={lh.pos} />
          </div>
        </div>
      );
    }

    return (
      <div>
        {header(
          lh.name,
          lh.type === "shelter"
            ? "Public shelter (bunker)"
            : lh.type === "citizen"
              ? "Citizen safe space"
              : "Official lighthouse",
        )}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <StatusPill status={lh.status} />
          <Pill status="info">
            {lh.type === "shelter" ? (
              <Shield className="h-3 w-3" />
            ) : lh.type === "citizen" ? (
              <Home className="h-3 w-3" />
            ) : (
              <Landmark className="h-3 w-3" />
            )}
            {lh.type === "shelter" ? "Shelter" : lh.type === "citizen" ? "Citizen" : "Official"}
          </Pill>
        </div>

        <div className="space-y-3">
          <Card>
            <Meter
              label="Occupancy"
              right={`${lh.occupancy}/${lh.capacity}`}
              value={lh.occupancy}
              max={lh.capacity}
              status={occupancyStatus(lh.occupancy, lh.capacity)}
            />
          </Card>

          <Card>
            <SectionTitle>Services</SectionTitle>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {lh.services.map((s) => (
                <span key={s} className="rounded-md bg-elev px-2 py-1 text-xs text-fg">
                  {s}
                </span>
              ))}
            </div>
          </Card>

          {lh.type === "official" && lh.catchmentResidents && (
            <Card>
              <SectionTitle>BBK planning</SectionTitle>
              <div className="mt-1 divide-y divide-line">
                <Row
                  icon={Users}
                  label="Catchment"
                  value={`≈ ${lh.catchmentResidents.toLocaleString()} residents`}
                />
                <Row
                  icon={Users}
                  label="Expected assistance"
                  value={`≈ ${Math.round(lh.catchmentResidents * 0.01)} people`}
                />
              </div>
              <div className="mt-2 text-[11px] leading-relaxed text-muted">
                BBK guideline: reachable within 3–4 km walking; plan for ~1% of residents needing
                assistance (≈ {Math.round(lh.catchmentResidents * 0.01)} people here).
              </div>
            </Card>
          )}

          {(lh.languages || lh.accessible !== undefined) && (
            <Card>
              <div className="divide-y divide-line">
                {lh.languages && <Row icon={Languages} label="Languages" value={lh.languages.join(" · ")} />}
                <Row icon={Accessibility} label="Accessible" value={lh.accessible ? "Yes" : "No"} />
              </div>
            </Card>
          )}

          {lh.note && (
            <Card>
              <div className="text-xs text-muted">{lh.note}</div>
            </Card>
          )}

          {linkedBuses.length > 0 && (
            <Card>
              <SectionTitle>{t("radio.busesAtSite")}</SectionTitle>
              <div className="mt-2 space-y-1.5">
                {linkedBuses.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => select({ kind: "bus", id: b.id })}
                    className="flex w-full items-center justify-between rounded-lg border border-line bg-bg px-2.5 py-2 text-sm hover:bg-bg2"
                  >
                    <span className="flex items-center gap-2 text-fg">
                      <Bus className="h-4 w-4 text-dim" /> {b.callsign}
                    </span>
                    <Pill status={BUS_STATUS[b.status].status}>{t(`bus.${b.status}`)}</Pill>
                  </button>
                ))}
              </div>
            </Card>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Btn variant="default" onClick={() => requestFlyTo(lh.pos, 16)}>
              {lh.type === "shelter" ? "Center on shelter" : "Center on lighthouse"}
            </Btn>
            <NavigateLink pos={lh.pos} />
          </div>
          <GuideMeBtn name={lh.name} pos={lh.pos} />
        </div>
      </div>
    );
  }

  if (selection.kind === "container") {
    const c = containers.find((x) => x.id === selection.id);
    if (!c) return null;
    const lockersFree = c.chargingLockers.total - c.chargingLockers.inUse;
    return (
      <div>
        {header(c.name, `Conterbase ${c.model} — mobile support module`)}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <StatusPill status={c.status} />
          <Pill status="info">
            <Container className="h-3 w-3" />
            {c.model}
          </Pill>
        </div>

        <div className="space-y-3">
          <Card>
            <Meter
              label="Charging lockers in use"
              right={`${c.chargingLockers.inUse}/${c.chargingLockers.total}`}
              value={c.chargingLockers.inUse}
              max={c.chargingLockers.total}
              status={occupancyStatus(c.chargingLockers.inUse, c.chargingLockers.total)}
            />
            <div className="mt-1 text-[11px] text-muted">{lockersFree} lockers free</div>
          </Card>

          <Card>
            <SectionTitle>Module specs</SectionTitle>
            <div className="mt-1 divide-y divide-line">
              <Row icon={Zap} label="Power output" value={`${c.powerOutputKw} kW`} />
              <Row icon={BatteryCharging} label="Battery" value={`${c.batteryKwh} kWh`} />
              <Row icon={Satellite} label="Satcom uplink" value={c.satcom ? "Linked" : "—"} />
              <Row icon={MonitorSpeaker} label="Digital signage" value={c.signage ? "Active" : "—"} />
            </div>
          </Card>

          <Card>
            <SectionTitle>Services</SectionTitle>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {c.services.map((s) => (
                <span key={s} className="rounded-md bg-elev px-2 py-1 text-xs text-fg">
                  {s}
                </span>
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-2">
            <Btn variant="default" onClick={() => requestFlyTo(c.pos, 16)}>
              <Container className="h-4 w-4" /> Center on unit
            </Btn>
            <NavigateLink pos={c.pos} />
          </div>
          <GuideMeBtn name={c.name} pos={c.pos} />
        </div>
      </div>
    );
  }

  if (selection.kind === "citizen") {
    const c = citizens.find((x) => x.id === selection.id);
    if (!c) return null;
    const safe = c.safeDays ?? 0;
    const safeStatus: Status = safe < 1 ? "crit" : safe < 3 ? "warn" : "ok";
    return (
      <div>
        {header(c.name, `Household of ${c.householdSize}`)}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {c.vulnerable && <Pill status="warn">Vulnerable</Pill>}
          <Pill status={c.checkedIn ? "ok" : "crit"}>{c.checkedIn ? "Checked in" : "Not checked in"}</Pill>
        </div>
        <div className="space-y-3">
          <Card>
            <div className="flex items-end justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-dim">Autonomy</div>
                <div
                  className="tabular text-2xl font-semibold text-fg"
                  style={safeStatus === "crit" ? { color: "#b91c1c" } : safeStatus === "warn" ? { color: "#b45309" } : undefined}
                >
                  {safe.toFixed(1)} <span className="text-sm font-normal text-muted">days safe</span>
                </div>
              </div>
            </div>
            <div className="mt-2">
              <Meter value={Math.min(safe, 10)} max={10} status={safeStatus} label="vs. 10-day target" right={`${Math.round((safe / 10) * 100)}%`} />
            </div>
          </Card>
          <Card>
            <SectionTitle>Inventory</SectionTitle>
            <div className="mt-2 space-y-1.5">
              {c.inventory.length === 0 && <div className="text-xs text-dim">No supplies reported.</div>}
              {c.inventory.map((it, i) => {
                const Icon = CATEGORY_META[it.category].icon;
                return (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-fg">
                      <Icon className="h-4 w-4 text-dim" />
                      {it.label}
                    </span>
                    <span className="tabular text-muted">
                      {it.quantity} {it.unit}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
          <Btn variant="default" className="w-full" onClick={() => requestFlyTo(c.pos, 16)}>
            Center on citizen
          </Btn>
        </div>
      </div>
    );
  }

  if (selection.kind === "demand") {
    const d = demand.find((x) => x.id === selection.id);
    if (!d) return null;
    const nearest = buses
      .map((b) => ({ b, km: distanceKm(b.pos, d.pos) }))
      .sort((a, z) => a.km - z.km)[0];
    return (
      <div>
        {header(d.label, "Supply request")}
        <div className="mb-3 flex items-center gap-2">
          <Pill status={URGENCY[d.urgency].status}>{URGENCY[d.urgency].label} urgency</Pill>
          <span className="text-xs text-muted">{timeAgo(d.createdAt)}</span>
        </div>
        <div className="space-y-3">
          <Card>
            <div className="divide-y divide-line">
              <Row icon={Users} label="Category" value={CATEGORY_META[d.category].label} />
              {nearest && <Row icon={Bus} label="Nearest unit" value={`${nearest.b.callsign} · ${nearest.km.toFixed(1)} km`} />}
            </div>
          </Card>
          <div className="grid grid-cols-2 gap-2">
            <Btn variant="default" onClick={() => requestFlyTo(d.pos, 16)}>Locate</Btn>
            <Btn variant="primary" onClick={() => { resolveDemand(d.id); select(null); }}>
              Mark resolved
            </Btn>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
