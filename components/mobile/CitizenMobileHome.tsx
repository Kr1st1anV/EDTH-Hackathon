"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { CATEGORY_META } from "@/lib/status";
import { distanceKm, gmapsUrl } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { addComment, getCommentsForCitizen } from "@/lib/comment-store";
import type { LatLng, Lighthouse, SupplyCategory } from "@/lib/types";
import {
  Bus,
  Shield,
  Home,
  Footprints,
  Navigation,
  ChevronRight,
  Check,
  Send,
} from "lucide-react";

const WALK_KMH = 4.5;
const ASK: { category: SupplyCategory; key: string }[] = [
  { category: "power", key: "ask.phone" },
  { category: "water", key: "ask.water" },
  { category: "food", key: "ask.meal" },
  { category: "warmth", key: "ask.blankets" },
  { category: "medical", key: "ask.medical" },
];

type NearbyOption = {
  kind: "bus" | "lighthouse";
  id: string;
  name: string;
  sub: string;
  pos: LatLng;
  km: number;
  Icon: typeof Bus;
};

export default function CitizenMobileHome({
  section = "help",
  onShowMap,
}: {
  section?: "help" | "near";
  onShowMap?: () => void;
}) {
  const t = useT();
  const citizens = useAppStore((s) => s.citizens);
  const currentId = useAppStore((s) => s.currentCitizenId);
  const buses = useAppStore((s) => s.buses);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const alerts = useAppStore((s) => s.alerts);
  const addDemand = useAppStore((s) => s.addDemand);
  const guideTo = useAppStore((s) => s.guideTo);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const select = useAppStore((s) => s.select);

  const me = citizens.find((c) => c.id === currentId) ?? citizens[0];
  const [askSel, setAskSel] = useState(0);
  const [sent, setSent] = useState(false);
  const [comment, setComment] = useState("");
  const [cmtSent, setCmtSent] = useState(false);
  const [tick, setTick] = useState(0);
  void tick;

  const placeLabel = (ty: Lighthouse["type"]) =>
    ty === "shelter" ? t("place.shelter") : ty === "citizen" ? t("place.citizen") : t("place.official");
  const walkMin = (km: number) => Math.max(1, Math.round((km / WALK_KMH) * 60));

  const options: NearbyOption[] = [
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
      })),
    ...lighthouses.map((l) => ({
      kind: "lighthouse" as const,
      id: l.id,
      name: l.name,
      sub: placeLabel(l.type),
      pos: l.pos,
      km: distanceKm(l.pos, me.pos),
      Icon: l.type === "shelter" ? Shield : Home,
    })),
  ].sort((a, b) => a.km - b.km);

  const nearest = options[0];
  const critAlert = alerts
    .filter((a) => a.audience === "all" || a.audience.includes("citizen"))
    .find((a) => a.severity === "crit");

  function goTo(name: string, pos: LatLng, kind: "bus" | "lighthouse", id: string) {
    requestFlyTo(pos, 16);
    select(kind === "bus" ? { kind: "bus", id } : { kind: "lighthouse", id });
    void guideTo(name, pos, me.pos);
    onShowMap?.();
  }

  function focusOnMap(pos: LatLng, kind: "bus" | "lighthouse", id: string) {
    requestFlyTo(pos, 16);
    select(kind === "bus" ? { kind: "bus", id } : { kind: "lighthouse", id });
    onShowMap?.();
  }

  const lastComment = getCommentsForCitizen(me.id)[0];

  if (section === "near") {
    return (
      <div className="app-scroll-body">
        <div className="app-section-label">{t("cit.alsoNear")}</div>
        {options.map((o) => (
          <button
            key={`${o.kind}-${o.id}`}
            type="button"
            className="app-row"
            onClick={() => focusOnMap(o.pos, o.kind, o.id)}
          >
            <o.Icon className="h-4 w-4 text-dim" />
            <div className="min-w-0 flex-1 text-left">
              <div className="truncate text-sm font-medium text-fg">{o.name}</div>
              <div className="text-xs text-muted">{o.sub}</div>
            </div>
            <span className="tabular text-sm text-muted">{t("walk.min", { n: walkMin(o.km) })}</span>
            <ChevronRight className="h-4 w-4 text-dim" />
          </button>
        ))}
        <div className="app-footer-spacer" />
      </div>
    );
  }

  return (
    <div className="app-scroll-body">
      {critAlert && (
        <div className="app-banner app-banner-crit">
          <div className="font-semibold">{critAlert.title}</div>
          {critAlert.message && <div className="mt-0.5 text-sm font-normal opacity-90">{critAlert.message}</div>}
        </div>
      )}

      {nearest && (
        <>
          <div className="app-section-label">{t("cit.nearestHelp")}</div>
          <button
            type="button"
            className="app-hero-row"
            onClick={() => goTo(nearest.name, nearest.pos, nearest.kind, nearest.id)}
          >
            <nearest.Icon className="h-5 w-5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1 text-left">
              <div className="truncate font-medium text-fg">{nearest.name}</div>
              <div className="text-xs text-muted">{nearest.sub}</div>
            </div>
            <div className="text-right">
              <div className="tabular text-lg font-semibold text-fg">{walkMin(nearest.km)}</div>
              <div className="text-[10px] text-dim">{t("cit.walkLabel")}</div>
            </div>
          </button>
          <button
            type="button"
            className="app-cta"
            onClick={() => goTo(nearest.name, nearest.pos, nearest.kind, nearest.id)}
          >
            <Footprints className="inline h-4 w-4" /> {t("cit.goNow")}
          </button>
          <a href={gmapsUrl(nearest.pos)} target="_blank" rel="noopener noreferrer" className="app-link-row">
            <Navigation className="h-4 w-4" /> {t("navigate")}
          </a>
        </>
      )}

      <div className="app-section-label">{t("ask.title")}</div>
      <div className="app-chip-scroll">
        {ASK.map((o, i) => {
          const Icon = CATEGORY_META[o.category].icon;
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => setAskSel(i)}
              className={`app-chip ${askSel === i ? "app-chip-on" : ""}`}
            >
              <Icon className="h-4 w-4" />
              {t(o.key)}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="app-cta app-cta-secondary"
        onClick={() => {
          addDemand({
            pos: me.pos,
            category: ASK[askSel].category,
            label: t(ASK[askSel].key),
            urgency: "high",
            citizenId: me.id,
          });
          setSent(true);
          setTimeout(() => setSent(false), 2500);
        }}
      >
        {sent ? <Check className="inline h-4 w-4" /> : null}
        {sent ? t("ask.sentConfirm") : t("ask.send")}
      </button>

      <div className="app-section-label">{t("cmt.title")}</div>
      <div className="px-4 pb-2">
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t("cmt.placeholder")}
          rows={2}
          className="app-textarea"
        />
        <button
          type="button"
          className="app-row mt-1 justify-center gap-2 border-0 text-sm font-medium text-fg"
          disabled={!comment.trim()}
          onClick={() => {
            addComment(me.id, me.name, comment);
            setComment("");
            setCmtSent(true);
            setTick((n) => n + 1);
            setTimeout(() => setCmtSent(false), 2000);
          }}
        >
          {cmtSent ? <Check className="h-4 w-4 text-ok" /> : <Send className="h-4 w-4" />}
          {cmtSent ? t("cmt.sent") : t("cmt.send")}
        </button>
        {lastComment && (
          <p className="mt-2 text-xs text-dim">{t("cmt.yours")}: {lastComment.text}</p>
        )}
      </div>

      <div className="app-footer-spacer" />
    </div>
  );
}
