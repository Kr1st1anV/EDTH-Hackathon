"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { CATEGORY_META } from "@/lib/status";
import { distanceKm, gmapsUrl } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { LatLng, Lighthouse, SupplyCategory } from "@/lib/types";
import { Bus, Shield, Home, Footprints, Navigation, ChevronRight, Check, MapPin } from "lucide-react";

const WALK_KMH = 4.5;
const ASK: { category: SupplyCategory; key: string }[] = [
  { category: "power", key: "ask.phone" },
  { category: "water", key: "ask.water" },
  { category: "food", key: "ask.meal" },
  { category: "warmth", key: "ask.blankets" },
  { category: "medical", key: "ask.medical" },
];

export default function CitizenHelpTab({ onShowMap }: { onShowMap?: () => void }) {
  const t = useT();
  const citizens = useAppStore((s) => s.citizens);
  const currentId = useAppStore((s) => s.currentCitizenId);
  const buses = useAppStore((s) => s.buses);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const carePoints = useAppStore((s) => s.carePoints);
  const addDemand = useAppStore((s) => s.addDemand);
  const guideTo = useAppStore((s) => s.guideTo);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const select = useAppStore((s) => s.select);
  const setMapMode = useAppStore((s) => s.setMapMode);

  const me = citizens.find((c) => c.id === currentId) ?? citizens[0];
  const [askSel, setAskSel] = useState(0);
  const [sent, setSent] = useState(false);
  const walkMin = (km: number) => Math.max(1, Math.round((km / WALK_KMH) * 60));

  const placeLabel = (ty: Lighthouse["type"]) =>
    ty === "shelter" ? t("place.shelter") : ty === "citizen" ? t("place.citizen") : t("place.official");

  const options = [
    ...carePoints
      .filter((c) => c.isHub && c.status !== "served")
      .map((c) => ({
        kind: "hub" as const,
        id: c.id,
        name: c.name,
        sub: `${c.servedBy.length}/3 ${t("cit.busesOnSite")}`,
        pos: c.pos,
        km: distanceKm(c.pos, me.pos),
        Icon: Bus,
        selectKind: "carepoint" as const,
      })),
    ...buses
      .filter((b) => b.status === "deployed" || b.status === "enroute")
      .map((b) => ({
        kind: "bus" as const,
        id: b.id,
        name: b.callsign,
        sub: t("place.bus"),
        pos: b.pos,
        km: distanceKm(b.pos, me.pos),
        Icon: Bus,
        selectKind: "bus" as const,
      })),
    ...lighthouses.map((l) => ({
      kind: "lighthouse" as const,
      id: l.id,
      name: l.name,
      sub: placeLabel(l.type),
      pos: l.pos,
      km: distanceKm(l.pos, me.pos),
      Icon: l.type === "shelter" ? Shield : Home,
      selectKind: "lighthouse" as const,
    })),
  ].sort((a, b) => a.km - b.km);

  const nearest = options[0];

  function goTo(name: string, pos: LatLng, selectKind: "bus" | "lighthouse" | "carepoint", id: string) {
    requestFlyTo(pos, 16);
    select({ kind: selectKind, id });
    void guideTo(name, pos, me.pos);
    onShowMap?.();
  }

  return (
    <div className="fade-up space-y-1">
      <div className="hero-help">
        <div className="text-[13px] font-medium text-beacon">{t("app.citizen.tagline")}</div>
        <h1 className="mt-2 text-[22px] font-semibold leading-tight tracking-tight text-fg">
          {t("cit.nearestHelp")}
        </h1>
        {nearest ? (
          <p className="mt-2 text-[14px] text-muted">
            {nearest.name} · {t("walk.min", { n: walkMin(nearest.km) })}
          </p>
        ) : (
          <p className="mt-2 text-[14px] text-muted">{t("cit.noHelpYet")}</p>
        )}
      </div>

      {nearest && (
        <div className="space-y-3">
          <button type="button" className="app-hero-row" onClick={() => goTo(nearest.name, nearest.pos, nearest.selectKind, nearest.id)}>
            <nearest.Icon className="h-5 w-5 shrink-0 text-beacon" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-fg">{nearest.name}</div>
              <div className="text-xs text-muted">{nearest.sub}</div>
            </div>
            <div className="text-right">
              <div className="tabular text-2xl font-bold text-fg">{walkMin(nearest.km)}</div>
              <div className="text-[10px] text-dim">{t("cit.walkLabel")}</div>
            </div>
          </button>
          <button type="button" className="app-cta citizen-cta flex w-full items-center justify-center gap-2 py-3.5" onClick={() => goTo(nearest.name, nearest.pos, nearest.selectKind, nearest.id)}>
            <Footprints className="h-4 w-4" /> {t("cit.goNow")}
          </button>
          <a href={gmapsUrl(nearest.pos)} target="_blank" rel="noopener noreferrer" className="app-link-row">
            <Navigation className="h-4 w-4" /> {t("navigate")}
          </a>
        </div>
      )}

      <div className="app-section-label">{t("cit.alsoNear")}</div>
      {options.slice(0, 6).map((o) => (
        <button
          key={`${o.kind}-${o.id}`}
          type="button"
          className="app-row"
          onClick={() => goTo(o.name, o.pos, o.selectKind, o.id)}
        >
          <o.Icon className="h-4 w-4 text-muted" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-fg">{o.name}</div>
            <div className="text-xs text-muted">{o.sub}</div>
          </div>
          <span className="tabular text-sm text-muted">{t("walk.min", { n: walkMin(o.km) })}</span>
          <ChevronRight className="h-4 w-4 text-dim" />
        </button>
      ))}

      <div className="app-section-label">{t("ask.title")}</div>
      <div className="app-chip-scroll">
        {ASK.map((o, i) => {
          const Icon = CATEGORY_META[o.category].icon;
          return (
            <button key={o.key} type="button" onClick={() => setAskSel(i)} className={`app-chip flex items-center gap-1.5 px-3 py-2 text-sm ${askSel === i ? "app-chip-on" : ""}`}>
              <Icon className="h-4 w-4" />
              {t(o.key)}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="app-cta-secondary citizen-cta flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] py-3.5"
        onClick={() => {
          addDemand({ pos: me.pos, category: ASK[askSel].category, label: t(ASK[askSel].key), urgency: "high", citizenId: me.id });
          setSent(true);
          setTimeout(() => setSent(false), 2500);
        }}
      >
        {sent ? <Check className="h-4 w-4" /> : null}
        {sent ? t("ask.sentConfirm") : t("ask.send")}
      </button>

      <button
        type="button"
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-line py-3 text-sm font-medium text-muted"
        onClick={() => {
          setMapMode("set-my-location");
          onShowMap?.();
        }}
      >
        <MapPin className="h-4 w-4" /> {t("cit.setLocation")}
      </button>

      <div className="app-footer-spacer" />
    </div>
  );
}
