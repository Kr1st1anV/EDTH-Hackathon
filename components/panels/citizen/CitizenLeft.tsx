"use client";

import { useAppStore } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import { Card } from "@/components/ui/primitives";
import { distanceKm, gmapsUrl } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { LatLng, Lighthouse } from "@/lib/types";
import { User, TriangleAlert, Navigation, Bus, Shield, Home, Footprints } from "lucide-react";

const WALK_KMH = 4.5;

function NavigateBtn({ pos, label }: { pos: LatLng; label: string }) {
  return (
    <a
      href={gmapsUrl(pos)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="citizen-secondary-btn inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-bg px-4 py-3 text-sm font-medium text-muted"
    >
      <Navigation className="h-4 w-4" /> {label}
    </a>
  );
}

function GuideBtn({ name, pos, from, label }: { name: string; pos: LatLng; from: LatLng; label: string }) {
  const guideTo = useAppStore((s) => s.guideTo);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void guideTo(name, pos, from);
        requestFlyTo([(pos[0] + from[0]) / 2, (pos[1] + from[1]) / 2], 15);
      }}
      className="citizen-cta inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ok px-4 py-4 text-base font-semibold text-white shadow-sm"
    >
      <Footprints className="h-5 w-5" /> {label}
    </button>
  );
}

export default function CitizenLeft() {
  const t = useT();
  const citizens = useAppStore((s) => s.citizens);
  const currentId = useAppStore((s) => s.currentCitizenId);
  const buses = useAppStore((s) => s.buses);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const alerts = useAppStore((s) => s.alerts);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const select = useAppStore((s) => s.select);

  const me = citizens.find((c) => c.id === currentId) ?? citizens[0];

  const placeLabel = (ty: Lighthouse["type"]) =>
    ty === "shelter" ? t("place.shelter") : ty === "citizen" ? t("place.citizen") : t("place.official");

  const walkMin = (km: number) => Math.max(1, Math.round((km / WALK_KMH) * 60));

  const options = [
    ...buses
      .filter((b) => b.status === "deployed" || b.status === "enroute")
      .map((b) => ({
        kind: "bus" as const,
        id: b.id,
        name: b.callsign,
        sub: t("place.bus"),
        pos: b.pos,
        km: distanceKm(b.pos, me.pos),
        icon: Bus,
        occupancy: b.occupancy,
        capacity: b.capacity,
      })),
    ...lighthouses.map((l) => ({
      kind: "lighthouse" as const,
      id: l.id,
      name: l.name,
      sub: placeLabel(l.type),
      pos: l.pos,
      km: distanceKm(l.pos, me.pos),
      icon: l.type === "shelter" ? Shield : Home,
      occupancy: l.occupancy,
      capacity: l.capacity,
    })),
  ].sort((a, b) => a.km - b.km);

  const nearest = options[0];
  const critAlert = alerts
    .filter((a) => a.audience === "all" || a.audience.includes("citizen"))
    .sort((a, b) => b.createdAt - a.createdAt)
    .find((a) => a.severity === "crit");

  return (
    <>
      <PanelHeader
        title={t("cit.heroTitle")}
        sub={t("cit.householdOf", { n: me.householdSize })}
        icon={<User className="h-4 w-4 text-muted" />}
      />
      <PanelBody className="citizen-panel">
        {critAlert && (
          <div className="flex gap-2.5 rounded-xl border border-crit/40 border-l-4 border-l-crit bg-critdim p-3">
            <TriangleAlert className="h-5 w-5 shrink-0 text-crit" />
            <div>
              <div className="text-sm font-semibold text-crit">{critAlert.title}</div>
              <div className="mt-0.5 text-xs text-fg">{critAlert.message}</div>
            </div>
          </div>
        )}

        {nearest && (
          <div>
            <div className="px-1 text-xs font-semibold uppercase tracking-widest text-dim">
              {t("cit.nearestHelp")}
            </div>
            <Card
              className="citizen-hero-card mt-2 border-ok/20 p-4"
              onClick={() => {
                requestFlyTo(nearest.pos, 16);
                select(
                  nearest.kind === "bus"
                    ? { kind: "bus", id: nearest.id }
                    : { kind: "lighthouse", id: nearest.id },
                );
              }}
            >
              <div className="flex items-center gap-3">
                <span className="grid h-14 w-14 place-items-center rounded-2xl border border-line bg-bg2">
                  <nearest.icon className="h-7 w-7 text-fg" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-lg font-bold text-fg">{nearest.name}</div>
                  <div className="text-sm text-muted">{nearest.sub}</div>
                </div>
              </div>
              <div className="mt-4 text-center">
                <div className="tabular text-4xl font-bold text-fg">{walkMin(nearest.km)}</div>
                <div className="text-sm font-medium text-muted">{t("cit.walkLabel")}</div>
              </div>
              <div className="mt-4 space-y-2">
                <GuideBtn name={nearest.name} pos={nearest.pos} from={me.pos} label={t("cit.goNow")} />
                <NavigateBtn pos={nearest.pos} label={t("navigate")} />
              </div>
              {nearest.occupancy / nearest.capacity > 0.85 && (
                <div className="mt-3 rounded-lg bg-warndim px-3 py-2 text-center text-xs font-medium text-warn">
                  {t("cit.busy")}
                </div>
              )}
            </Card>
          </div>
        )}

        {options.length > 1 && (
          <div>
            <div className="px-1 text-xs font-semibold uppercase tracking-widest text-dim">
              {t("cit.alsoNear")}
            </div>
            <div className="mt-2 space-y-2">
              {options.slice(1, 3).map((o) => (
                <button
                  key={`${o.kind}-${o.id}`}
                  type="button"
                  onClick={() => {
                    requestFlyTo(o.pos, 16);
                    select(o.kind === "bus" ? { kind: "bus", id: o.id } : { kind: "lighthouse", id: o.id });
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-line bg-panel px-4 py-3 text-left active:bg-bg2"
                >
                  <span className="text-sm font-medium text-fg">{o.name}</span>
                  <span className="tabular text-sm text-muted">{t("walk.min", { n: walkMin(o.km) })}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </PanelBody>
    </>
  );
}
