"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import BusList from "@/components/panels/shared/BusList";
import { Btn, SectionTitle } from "@/components/ui/primitives";
import { distanceKm, timeAgo, gmapsUrl } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import AIBriefPanel from "@/components/panels/shared/AIBriefPanel";
import OfflinePackCard from "@/components/panels/shared/OfflinePackCard";
import type { Status } from "@/lib/types";
import { RingGauge } from "@/components/ui/RingGauge";
import {
  TriangleAlert,
  Navigation,
  Shield,
  Home,
  Footprints,
  MapPin,
  Pencil,
  Check,
  BusFront,
} from "lucide-react";

const WALK_KMH = 4.5;

/** Emergency notices must NOT drown: severity-tinted card with a strong left bar. */
const NOTICE_STYLE: Record<Status, string> = {
  crit: "border border-line",
  warn: "border border-line",
  ok: "border border-line",
  info: "border border-line",
};
const NOTICE_ICON: Record<Status, string> = {
  crit: "text-crit",
  warn: "text-warn",
  ok: "text-dim",
  info: "text-dim",
};

export default function CitizenLeft() {
  const t = useT();
  const citizens = useAppStore((s) => s.citizens);
  const currentId = useAppStore((s) => s.currentCitizenId);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const alerts = useAppStore((s) => s.alerts);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const select = useAppStore((s) => s.select);
  const setMapMode = useAppStore((s) => s.setMapMode);
  const mapMode = useAppStore((s) => s.mapMode);

  const updateCitizen = useAppStore((s) => s.updateCitizen);
  const me = citizens.find((c) => c.id === currentId) ?? citizens[0];
  const walkMin = (km: number) => Math.max(1, Math.round((km / WALK_KMH) * 60));

  // inline profile editor (name + household size)
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editHh, setEditHh] = useState("1");

  // CARE HUBS first — the buses bring help to the people. Fixed
  // lighthouses are the escalation fallback when no hub is in reach.
  const carePoints = useAppStore((s) => s.carePoints);
  const hubPlaces = carePoints
    .filter((c) => c.isHub && c.status !== "served")
    .map((c) => ({
      id: c.id,
      name: c.name,
      pos: c.pos,
      kind: "hub" as const,
      crew: c.servedBy.length,
      free: 0,
      km: distanceKm(c.pos, me.pos),
      selectKind: "carepoint" as const,
    }))
    .sort((a, b) => a.km + (a.crew ? 0 : 1.2) - (b.km + (b.crew ? 0 : 1.2)));
  const lhPlaces = lighthouses
    .filter((l) => l.status !== "crit" && l.occupancy < l.capacity)
    .map((l) => ({
      id: l.id,
      name: l.name,
      pos: l.pos,
      kind: l.type,
      crew: 0,
      free: l.capacity - l.occupancy,
      km: distanceKm(l.pos, me.pos),
      selectKind: "lighthouse" as const,
    }))
    .sort((a, b) => a.km - b.km);
  const ranked = hubPlaces.some((h) => h.km < 6)
    ? [...hubPlaces, ...lhPlaces]
    : [...lhPlaces, ...hubPlaces];
  const bestPlace = ranked[0];
  const alternatives = ranked.slice(1, 4);

  // the route to the best help point draws itself on the map — no tap needed
  const guideTo = useAppStore((s) => s.guideTo);
  const guideRoute = useAppStore((s) => s.guideRoute);
  useEffect(() => {
    if (!bestPlace) return;
    const upToDate =
      guideRoute &&
      guideRoute.targetName === bestPlace.name &&
      distanceKm(guideRoute.from, me.pos) < 0.05;
    if (upToDate) return;
    void guideTo(bestPlace.name, bestPlace.pos, me.pos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestPlace?.id, me.pos[0], me.pos[1]]);

  const myAlerts = alerts
    .filter((a) => a.audience === "all" || a.audience.includes("citizen"))
    .sort((a, b) => b.createdAt - a.createdAt);

  const city = useAppStore((s) => s.city);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PanelHeader greeting={`${greet}, ${me.name.split(" ")[0]}`} sub={`${city.name} · ${t("cit.householdOf", { n: me.householdSize })}`} />
      <PanelBody>
        <div className="citizen-stress space-y-4">
        <AIBriefPanel audience="citizen" />

        {/* place myself on the map + edit my profile */}
        <div className="flex gap-2">
          <Btn
            variant={mapMode === "set-my-location" ? "primary" : "default"}
            className="flex-1"
            onClick={() => setMapMode(mapMode === "set-my-location" ? "none" : "set-my-location")}
          >
            <MapPin className="h-4 w-4" /> {t("cit.setLocation")}
          </Btn>
          <Btn
            variant={editOpen ? "primary" : "default"}
            onClick={() => {
              setEditName(me.name);
              setEditHh(String(me.householdSize));
              setEditOpen((o) => !o);
            }}
          >
            <Pencil className="h-4 w-4" />
          </Btn>
        </div>
        {editOpen && (
          <div className="space-y-2 rounded-lg border border-line bg-panel p-2.5">
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder={t("cit.name")}
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
            />
            <label className="flex items-center justify-between gap-2 text-xs text-muted">
              {t("cit.household")}
              <input
                value={editHh}
                onChange={(e) => setEditHh(e.target.value)}
                type="number"
                min={1}
                max={12}
                className="w-16 rounded-lg border border-line bg-bg px-2 py-1.5 text-sm text-fg outline-none focus:border-fg/40"
              />
            </label>
            <Btn
              variant="primary"
              className="w-full"
              disabled={!editName.trim()}
              onClick={() => {
                updateCitizen(me.id, {
                  name: editName.trim(),
                  householdSize: Math.max(1, Math.min(12, Number(editHh) || 1)),
                });
                setEditOpen(false);
              }}
            >
              <Check className="h-4 w-4" /> {t("cit.save")}
            </Btn>
          </div>
        )}

        {bestPlace && (
          <div className="hero-help">
            <RingGauge
              value={walkMin(bestPlace.km)}
              max={60}
              size={160}
              label={t("guide.walk")}
              sublabel={bestPlace.name}
            />
            <p className="mt-4 text-center text-[12px] font-light text-dim">
              {bestPlace.kind === "hub"
                ? `${bestPlace.crew}/3 ${t("cit.busesOnSite")}`
                : `${bestPlace.free} ${t("cit.freePlaces")}`}
            </p>
            <Btn variant="primary" className="citizen-cta mt-6 w-full" onClick={() => {
              void guideTo(bestPlace.name, bestPlace.pos, me.pos);
              requestFlyTo([(bestPlace.pos[0] + me.pos[0]) / 2, (bestPlace.pos[1] + me.pos[1]) / 2], 15);
            }}>
              {t("cit.route")}
            </Btn>
            <a href={gmapsUrl(bestPlace.pos)} target="_blank" rel="noopener noreferrer" className="mt-3 block text-center text-[12px] text-dim hover:text-muted">
              Google Maps
            </a>
          </div>
        )}

        {/* alternatives: name + walking time, nothing else */}
        {alternatives.length > 0 && (
          <div>
            <SectionTitle>{t("cit.more")}</SectionTitle>
            <div className="mt-2 space-y-1.5">
              {alternatives.map((l) => (
                <button
                  key={l.id}
                  onClick={() => {
                    requestFlyTo(l.pos, 15);
                    select({ kind: l.selectKind, id: l.id });
                  }}
                  className="flex w-full items-center justify-between border-b border-line py-3 text-left last:border-0"
                >
                  <span className="truncate text-sm font-medium text-fg">{l.name}</span>
                  <span className="tabular ml-2 shrink-0 text-xs text-muted">
                    ~{walkMin(l.km)} {t("guide.walk")}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* emergency notices — big and readable, minimal text */}
        <div>
          <SectionTitle right={<span className="text-[11px] text-dim">{myAlerts.length}</span>}>
            {t("cit.notices")}
          </SectionTitle>
          <div className="mt-2 space-y-2">
            {myAlerts.slice(0, 2).map((a) => (
              <div
                key={a.id}
                className={`flex items-center gap-3 rounded-xl p-3.5 shadow-sm ${NOTICE_STYLE[a.severity]}`}
              >
                <TriangleAlert className={`h-5 w-5 shrink-0 ${NOTICE_ICON[a.severity]}`} />
                <div className="min-w-0">
                  <div className="text-sm font-bold leading-snug text-fg">{a.title}</div>
                  <div className="mt-0.5 text-[11px] text-dim">
                    {a.zone} · {timeAgo(a.createdAt)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* care buses nearby */}
        <div>
          <SectionTitle right={<span className="text-[11px] text-dim">{t("nearestFirst")}</span>}>
            {t("cit.careBuses")}
          </SectionTitle>
          <div className="mt-2">
            <BusList origin={me.pos} limit={3} />
          </div>
        </div>

        <OfflinePackCard />
        </div>
      </PanelBody>
    </>
  );
}
