"use client";

import { useAppStore, pointInPolygon } from "@/store/useAppStore";
import { Btn } from "@/components/ui/primitives";
import { timeAgo } from "@/lib/utils";
import { CASE_CHECKLIST } from "@/lib/scenarios";
import { useT } from "@/lib/i18n";
import { printLagebericht } from "@/lib/report";
import {
  Bus,
  ChevronLeft,
  Check,
  MapPin,
  Sparkles,
  BedDouble,
  Cross,
  Megaphone,
  Route,
  CircleCheck,
  Printer,
  Map as MapIcon,
} from "lucide-react";
import type { IncidentCase } from "@/lib/types";

/** The response RECIPE: everything a commander needs for a disaster
    deployment, top to bottom. Every step is a manual action ("place a
    pin on the map"), each with an optional small AI-draft button —
    the human always places, reviews and confirms. */
export default function CaseRecipe({ c }: { c: IncidentCase }) {
  const t = useT();
  const st = useAppStore();
  const zone = st.blackoutZones.find((z) => z.id === c.zoneId);
  const report = st.inbox.find((r) => r.id === c.reportId);

  const hubs = st.carePoints.filter(
    (x) => x.isHub && x.status !== "served" && (!zone || pointInPolygon(x.pos, zone.polygon)),
  );
  const fullHubs = hubs.filter((x) => x.servedBy.length >= 3).length;
  const spots = st.blackSpots.filter((b) => !zone || pointInPolygon(b.pos, zone.polygon));
  const patrols = st.buses.filter((b) => b.roamZoneId && (!zone || b.roamZoneId === zone.id));
  const openDemand = zone
    ? st.demand.filter((d) => !d.resolved && pointInPolygon(d.pos, zone.polygon)).length
    : st.demand.filter((d) => !d.resolved).length;

  const zoneCenter: [number, number] | null = zone
    ? [
        zone.polygon.reduce((s, p) => s + p[0], 0) / zone.polygon.length,
        zone.polygon.reduce((s, p) => s + p[1], 0) / zone.polygon.length,
      ]
    : (report?.pos ?? null);

  const stepDone = (key: string) => c.steps.find((s) => s.key === key)?.done ?? false;
  const markDone = (key: string) => {
    if (!stepDone(key)) st.toggleCaseStep(c.id, key);
  };

  const LETTERS = "ABCDEFGHIJ";

  // command cycle per FwDV 100: every recipe step belongs to a phase of
  // the Führungsvorgang — the recipe IS staff procedure, not app-ism
  const FWDV_PHASE: Record<string, string> = {
    verify: "lage",
    blackspots: "planung",
    hubs: "planung",
    dispatch: "befehl",
    patrol: "befehl",
    broadcast: "befehl",
    monitor: "kontrolle",
    close: "ende",
  };

  const stepBody = (key: string) => {
    switch (key) {
      case "verify":
        return (
          <>
            <div className="line-clamp-3 text-[11px] leading-snug text-muted">
              {report?.message}
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {zoneCenter && (
                <Btn className="px-2 py-1.5 text-xs" onClick={() => st.requestFlyTo(zoneCenter, 13)}>
                  <MapPin className="h-3.5 w-3.5" /> {t("case.showArea")}
                </Btn>
              )}
              <Btn variant="primary" className="px-2 py-1.5 text-xs" onClick={() => markDone("verify")}>
                <Check className="h-3.5 w-3.5" /> {t("case.confirm")}
              </Btn>
            </div>
          </>
        );
      case "blackspots":
        return (
          <>
            <div className="text-[11px] text-muted">{t("case.blackspots", { n: spots.length })}</div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <Btn className="px-2 py-1.5 text-xs" onClick={() => st.armBlackSpot("care-home")}>
                <BedDouble className="h-3.5 w-3.5" /> {t("case.placeCareHome")}
              </Btn>
              <Btn className="px-2 py-1.5 text-xs" onClick={() => st.armBlackSpot("hospital")}>
                <Cross className="h-3.5 w-3.5" /> {t("case.placeHospital")}
              </Btn>
              <Btn
                className="col-span-2 px-2 py-1.5 text-xs"
                onClick={() => {
                  st.suggestBlackSpots(c.id);
                  markDone("blackspots");
                }}
              >
                <Sparkles className="h-3.5 w-3.5 text-warn" /> {t("case.aiSuggest")}
              </Btn>
            </div>
          </>
        );
      case "hubs":
        return (
          <>
            <div className="text-[11px] text-muted">
              {t("case.hubs", { n: hubs.length, m: fullHubs })}
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <Btn variant="primary" className="px-2 py-1.5 text-xs" onClick={() => st.setMapMode("pick-hub")}>
                <MapPin className="h-3.5 w-3.5" /> {t("case.placeHub")}
              </Btn>
              <Btn className="px-2 py-1.5 text-xs" onClick={() => st.suggestHubs(c.id)}>
                <Sparkles className="h-3.5 w-3.5 text-warn" /> {t("case.aiSuggest")}
              </Btn>
              <Btn
                className={`col-span-2 px-2 py-1.5 text-xs ${st.analysisHeatmap ? "border-fg" : ""}`}
                onClick={() => st.toggleAnalysisHeatmap()}
              >
                <MapIcon className="h-3.5 w-3.5" />
                {st.analysisHeatmap ? t("case.aiHeatmapOff") : t("case.aiHeatmap")}
              </Btn>
            </div>
          </>
        );
      case "dispatch":
        return (
          <div className="mt-0.5 grid gap-1.5">
            <Btn
              variant="primary"
              className="px-2 py-1.5 text-xs"
              onClick={() => {
                const n = st.dispatchAllHubs();
                if (n > 0) markDone("dispatch");
              }}
            >
              <Bus className="h-3.5 w-3.5" /> {t("case.dispatchAll")}
            </Btn>
          </div>
        );
      case "patrol":
        return (
          <>
            <div className="text-[11px] text-muted">{t("case.patrols", { n: patrols.length })}</div>
            <div className="mt-1.5 grid gap-1.5">
              <Btn
                className="px-2 py-1.5 text-xs"
                onClick={() => {
                  if (zone && st.startPatrol(zone.id)) markDone("patrol");
                }}
                disabled={!zone}
              >
                <Route className="h-3.5 w-3.5" /> {t("case.startPatrol")}
              </Btn>
            </div>
          </>
        );
      case "broadcast":
        return (
          <div className="mt-0.5 grid gap-1.5">
            <Btn
              variant="primary"
              className="px-2 py-1.5 text-xs"
              onClick={() => {
                st.sendCaseAlert(c.id);
                markDone("broadcast");
              }}
            >
              <Megaphone className="h-3.5 w-3.5" /> {t("case.sendWarning")}
            </Btn>
          </div>
        );
      case "monitor":
        return (
          <>
            <div className="text-[11px] text-muted">
              {t("case.demandOpen", { n: openDemand })} · {t("case.hubs", { n: hubs.length, m: fullHubs })}
            </div>
            <div className="mt-1.5 grid gap-1.5">
              <Btn
                className="px-2 py-1.5 text-xs"
                onClick={() => printLagebericht(useAppStore.getState())}
              >
                <Printer className="h-3.5 w-3.5" /> {t("gov.print")}
              </Btn>
            </div>
          </>
        );
      case "close":
        return (
          <div className="mt-0.5 grid gap-1.5">
            <Btn className="px-2 py-1.5 text-xs" onClick={() => st.closeCase(c.id)}>
              <CircleCheck className="h-3.5 w-3.5" /> {t("case.close")}
            </Btn>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-2">
      <button
        onClick={() => st.setActiveCase(null)}
        className="flex items-center gap-1 text-[11px] text-dim hover:text-fg"
      >
        <ChevronLeft className="h-3.5 w-3.5" /> {t("case.back")}
      </button>
      <div className="rounded-lg border border-crit/30 bg-critdim p-2.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-crit">NINA</div>
        <div className="text-sm font-semibold text-fg">{c.title}</div>
        <div className="text-[11px] text-dim">
          {zone ? `~${zone.populationEst.toLocaleString("de-DE")} ${t("prio.affected")} · ` : ""}
          {timeAgo(c.createdAt)}
        </div>
        {/* recipe progress at a glance */}
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/60">
          <div
            className="h-full rounded-full bg-ok transition-all"
            style={{
              width: `${Math.round((c.steps.filter((s) => s.done).length / c.steps.length) * 100)}%`,
            }}
          />
        </div>
      </div>

      {CASE_CHECKLIST.map((step, i) => {
        const done = stepDone(step.key);
        const isActive = !done && CASE_CHECKLIST.find((s) => !stepDone(s.key))?.key === step.key;
        return (
          <div
            key={step.key}
            className={`rounded-lg border p-2.5 ${
              done
                ? "border-line bg-bg2 opacity-75"
                : isActive
                  ? "border-fg bg-panel shadow-sm"
                  : "border-line bg-panel"
            }`}
          >
            <button
              className="flex w-full items-center gap-2 text-left"
              onClick={() => st.toggleCaseStep(c.id, step.key)}
            >
              <span
                className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[10px] font-bold ${
                  done ? "border-ok bg-ok text-white" : "border-line2 text-muted"
                }`}
              >
                {done ? <Check className="h-3 w-3" /> : LETTERS[i]}
              </span>
              <span
                className={`min-w-0 flex-1 text-xs font-medium ${done ? "text-dim line-through" : "text-fg"}`}
              >
                {t(`case.step.${step.key}`)}
              </span>
              <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wider text-dim">
                {t(`fwdv.${FWDV_PHASE[step.key]}`)}
              </span>
            </button>
            {!done && <div className="mt-2 pl-7">{stepBody(step.key)}</div>}
          </div>
        );
      })}
    </div>
  );
}
