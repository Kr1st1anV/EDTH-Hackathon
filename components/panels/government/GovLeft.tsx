"use client";

import { useMemo, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import BusList from "@/components/panels/shared/BusList";
import { Stat, SectionTitle, Btn } from "@/components/ui/primitives";
import { timeAgo, cn } from "@/lib/utils";
import { computeZonePriorities, TIER_HEX } from "@/lib/priority";
import {
  computeRecommendations,
  extrapolateNeeds,
  printLagebericht,
  REGISTRATION_RATE,
} from "@/lib/report";
import { SCENARIO_SPECS } from "@/lib/scenarios";
import { useT } from "@/lib/i18n";
import {
  TriangleAlert,
  Inbox as InboxIcon,
  FolderOpen,
  MapPin,
  FlaskConical,
  X,
  Radio,
  Bus,
  Crosshair,
  Printer,
  ClipboardList,
} from "lucide-react";
import CommanderGuide from "@/components/panels/government/CommanderGuide";
import type { ScenarioKind, Status } from "@/lib/types";

const ALERT_COLOR: Record<Status, string> = {
  crit: "text-crit",
  warn: "text-warn",
  ok: "text-dim",
  info: "text-dim",
};

const KINDS = Object.keys(SCENARIO_SPECS) as ScenarioKind[];

/** Test tool: simulate an incoming NINA warning — pick the event type,
    customise title/text, then click the map where it happens. In a real
    deployment this is the NINA / MoWaS feed (warnung.bund.de API). */
function SimulateNina({ onClose }: { onClose: () => void }) {
  const t = useT();
  const armScenario = useAppStore((s) => s.armScenario);
  const pendingKind = useAppStore((s) => s.pendingScenarioKind);
  const [kind, setKind] = useState<ScenarioKind>("blackout");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  return (
    <div className="rounded-lg border border-line bg-panel p-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
          <FlaskConical className="h-3.5 w-3.5 text-muted" /> {t("nina.simTitle")}
        </span>
        <button onClick={onClose} className="rounded p-0.5 text-dim hover:text-fg">
          <X className="h-3 w-3" />
        </button>
      </div>
      <div className="mt-2 space-y-2">
        <label className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-muted">
          <span className="shrink-0">{t("nina.kind")}</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as ScenarioKind)}
            className="min-w-0 flex-1 bg-transparent text-xs text-fg outline-none"
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`sim.kind.${k}`)}
              </option>
            ))}
          </select>
        </label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={SCENARIO_SPECS[kind].alertTitle}
          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
        />
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t("nina.customMsg")}
          rows={2}
          className="w-full resize-none rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
        />
        <Btn
          variant="primary"
          className="w-full"
          onClick={() => armScenario(kind, { title, message })}
          disabled={pendingKind !== null}
        >
          <Radio className="h-4 w-4" />
          {pendingKind ? t("sim.clickMap") : t("nina.fire")}
        </Btn>
      </div>
    </div>
  );
}

/** Tab 1 — the command inbox: incoming NINA warnings, a human opens the case. */
function InboxTab() {
  const t = useT();
  const inbox = useAppStore((s) => s.inbox);
  const cases = useAppStore((s) => s.cases);
  const createCase = useAppStore((s) => s.createCase);
  const setActiveCase = useAppStore((s) => s.setActiveCase);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const [simOpen, setSimOpen] = useState(false);

  const open = inbox.filter((r) => !r.caseId);
  const openCases = cases.filter((c) => c.status === "open");

  return (
    <>
      <CommanderGuide />
      <div>
        <SectionTitle
          right={
            <span className="flex items-center gap-2">
              <span className="tabular text-[11px] text-dim">{open.length}</span>
              <button
                onClick={() => setSimOpen((o) => !o)}
                title={t("nina.simTitle")}
                className="rounded-md border border-line px-1.5 py-0.5 text-[10px] font-medium text-muted hover:bg-elev hover:text-fg"
              >
                <FlaskConical className="inline h-3 w-3" /> {t("nina.simulate")}
              </button>
            </span>
          }
        >
          {t("case.inbox")}
        </SectionTitle>

        {simOpen && (
          <div className="mt-2">
            <SimulateNina onClose={() => setSimOpen(false)} />
          </div>
        )}

        <div className="mt-2 space-y-2">
          {open.length === 0 && !simOpen && (
            <div className="rounded-lg border border-dashed border-line py-4 text-center text-[11px] text-dim">
              {t("case.emptyInbox")}
            </div>
          )}
          {open.map((r) => (
            <div
              key={r.id}
              className={`rounded-lg border p-2.5 ${
                r.severity === "crit" ? "border-crit/40 bg-critdim" : "border-line bg-panel"
              }`}
            >
              <div className="flex items-start gap-2">
                <TriangleAlert className={`mt-0.5 h-4 w-4 shrink-0 ${ALERT_COLOR[r.severity]}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-crit">
                    NINA
                  </div>
                  <div className="text-xs font-semibold text-fg">{r.title}</div>
                  <div className="line-clamp-2 text-[11px] leading-snug text-muted">
                    {r.message}
                  </div>
                  <div className="tabular mt-0.5 text-[10px] text-dim">{timeAgo(r.createdAt)}</div>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <Btn
                  variant="primary"
                  className="px-2 py-1.5 text-xs"
                  onClick={() => createCase(r.id)}
                >
                  <FolderOpen className="h-3.5 w-3.5" /> {t("case.edit")}
                </Btn>
                {r.pos && (
                  <Btn className="px-2 py-1.5 text-xs" onClick={() => requestFlyTo(r.pos!, 13)}>
                    <MapPin className="h-3.5 w-3.5" /> {t("case.showArea")}
                  </Btn>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {openCases.length > 0 && (
        <div>
          <SectionTitle
            right={<span className="tabular text-[11px] text-dim">{openCases.length}</span>}
          >
            {t("case.active")}
          </SectionTitle>
          <div className="mt-2 space-y-1.5">
            {openCases.map((c) => {
              const done = c.steps.filter((s) => s.done).length;
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveCase(c.id)}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-panel px-2.5 py-2 text-left hover:bg-elev"
                >
                  <FolderOpen className="h-4 w-4 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-fg">{c.title}</span>
                    <span className="block text-[10px] text-dim">
                      {timeAgo(c.createdAt)} · {done}/{c.steps.length}
                    </span>
                  </span>
                  <span className="tabular shrink-0 text-[11px] font-semibold text-fg">
                    {Math.round((done / c.steps.length) * 100)}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

/** Ranked list of the worst-hit zones — click a row to jump the map there. */
function PriorityList() {
  const t = useT();
  const blackoutZones = useAppStore((s) => s.blackoutZones);
  const demand = useAppStore((s) => s.demand);
  const carePoints = useAppStore((s) => s.carePoints);
  const buses = useAppStore((s) => s.buses);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const containers = useAppStore((s) => s.containers);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  const citizens = useAppStore((s) => s.citizens);
  const priorities = useMemo(
    () =>
      computeZonePriorities({ blackoutZones, demand, carePoints, buses, lighthouses, containers, citizens }),
    [blackoutZones, demand, carePoints, buses, lighthouses, containers, citizens],
  );

  if (priorities.length === 0) return null;
  return (
    <div>
      <SectionTitle right={<span className="text-[11px] text-dim">{t("prio.targetFirst")}</span>}>
        {t("prio.title")}
      </SectionTitle>
      <div className="mt-2 space-y-1.5">
        {priorities.map((p) => (
          <button
            key={p.zoneId}
            onClick={() => requestFlyTo(p.centroid, 13)}
            className="group flex w-full items-center gap-2.5 rounded-lg border border-line bg-panel px-2.5 py-2 text-left hover:bg-elev"
          >
            <span
              className="tabular grid h-7 w-9 shrink-0 place-items-center rounded-md text-[11px] font-bold text-white"
              style={{ background: TIER_HEX[p.tier] }}
            >
              P{p.rank}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-fg">{p.name}</span>
              <span className="block text-[10px] text-dim">
                ~{(p.populationEst / 1000).toFixed(p.populationEst < 10000 ? 1 : 0)}k{" "}
                {t("prio.affected")} · {t("prio.requests", { n: p.openRequests })} ·{" "}
                {t("prio.responders", { n: p.responders })}
              </span>
            </span>
            <Crosshair className="h-3.5 w-3.5 shrink-0 text-dim opacity-0 transition-opacity group-hover:opacity-100" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Tab 2 — the full situation picture: every number, list and feed the
    command staff had before (kept as its own window on request). */
function SituationTab() {
  const t = useT();
  const buses = useAppStore((s) => s.buses);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const alerts = useAppStore((s) => s.alerts);
  const blackout = useAppStore((s) => s.blackoutZones);
  const containers = useAppStore((s) => s.containers);
  const liveBusCount = useAppStore((s) => s.liveBusCount);
  const city = useAppStore((s) => s.city);
  const demand = useAppStore((s) => s.demand);
  const carePoints = useAppStore((s) => s.carePoints);
  const blackSpots = useAppStore((s) => s.blackSpots);

  // the staff view: extrapolated needs + justified recommendations —
  // BEACON's core value is making invisible demand visible and actionable
  const recs = useMemo(
    () =>
      computeRecommendations({
        blackoutZones: blackout,
        carePoints,
        buses,
        demand,
        blackSpots,
        lighthouses,
        containers,
      }),
    [blackout, carePoints, buses, demand, blackSpots, lighthouses, containers],
  );
  const needs = useMemo(() => extrapolateNeeds(demand), [demand]);

  const deployed = buses.filter((b) => b.status === "deployed").length;
  const moving = buses.filter((b) => b.status === "enroute").length;
  const sheltered =
    buses.reduce((n, b) => n + b.occupancy, 0) + lighthouses.reduce((n, l) => n + l.occupancy, 0);
  const affected = blackout.reduce((n, z) => n + z.populationEst, 0);
  const lockersFree = containers.reduce(
    (n, c) => n + (c.chargingLockers.total - c.chargingLockers.inUse),
    0,
  );
  const AVG_HOUSEHOLD = 1.8;
  const regHouseholds = Math.round((affected / AVG_HOUSEHOLD) * REGISTRATION_RATE);
  const regPeople = Math.round(regHouseholds * AVG_HOUSEHOLD);
  const needHelp = Math.round(affected * 0.01);
  const locale = "de-DE";

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Stat label={t("gov.busesActive")} value={`${deployed}/${buses.length}`} sub={t("gov.enroute", { n: moving })} />
        <Stat label={t("gov.sheltered")} value={sheltered.toLocaleString(locale)} sub={t("gov.inHubs")} />
        <Stat label={t("gov.affected")} value={`${Math.round(affected / 1000)}k`} sub={t("gov.inBlackout")} />
        <Stat label={t("gov.atRisk")} value={needHelp.toLocaleString(locale)} sub={t("gov.lowSupplies")} />
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 px-1 text-[11px] text-dim">
        <span>
          {regHouseholds.toLocaleString(locale)} {t("gov.households")} (
          {t("gov.people", { n: regPeople.toLocaleString(locale) })})
        </span>
        <span>
          · {containers.length}× Conterbase · {lockersFree} {t("gov.lockersFree")}
        </span>
        <span>· {liveBusCount} {t("gov.transitLive")}</span>
      </div>

      {/* paper is the operating system of the Stab: one click, one report */}
      <Btn
        variant="primary"
        className="w-full"
        onClick={() =>
          printLagebericht({
            blackoutZones: blackout,
            carePoints,
            buses,
            demand,
            blackSpots,
            lighthouses,
            containers,
            city,
            journal: useAppStore.getState().journal,
          })
        }
      >
        <Printer className="h-4 w-4" /> {t("gov.print")}
      </Btn>

      {/* justified proposals — the Stab decides, BEACON grounds the call */}
      {recs.length > 0 && (
        <div>
          <SectionTitle right={<span className="tabular text-[11px] text-dim">{recs.length}</span>}>
            {t("gov.recs")}
          </SectionTitle>
          <div className="mt-2 space-y-1.5">
            {recs.map((r, i) => (
              <div key={i} className="rounded-lg border border-line bg-panel p-2.5">
                <div className="flex items-start gap-2">
                  <ClipboardList
                    className={cn(
                      "mt-0.5 h-3.5 w-3.5 shrink-0",
                      r.priority === "crit"
                        ? "text-crit"
                        : r.priority === "warn"
                          ? "text-warn"
                          : "text-dim",
                    )}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-fg">{r.text}</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-dim">{r.reason}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* extrapolated needs: you never hear from everyone — but you can
          make an informed call from the ones you do hear */}
      {needs.length > 0 && (
        <div>
          <SectionTitle
            right={
              <span className="text-[11px] text-dim">
                {t("gov.needsHint", { p: Math.round(REGISTRATION_RATE * 100) })}
              </span>
            }
          >
            {t("gov.needs")}
          </SectionTitle>
          <div className="mt-2 overflow-hidden rounded-lg border border-line">
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 bg-bg2 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-dim">
              <span />
              <span>{t("gov.registered")}</span>
              <span>{t("gov.estimated")}</span>
            </div>
            {needs.map((n) => (
              <div
                key={n.category}
                className="grid grid-cols-[1fr_auto_auto] gap-x-3 border-t border-line bg-panel px-2.5 py-1.5 text-xs"
              >
                <span className="truncate text-fg">{n.label}</span>
                <span className="tabular text-muted">{n.registered}</span>
                <span className="tabular font-semibold text-fg">
                  ~{n.estimated.toLocaleString(locale)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <PriorityList />

      <div>
        <SectionTitle right={<span className="text-[11px] text-dim">{t("nearestFirst")}</span>}>
          {t("gov.busUnits")}
        </SectionTitle>
        <div className="mt-2">
          <BusList origin={city.center} />
        </div>
      </div>

      <div>
        <SectionTitle right={<span className="text-[11px] text-dim">{alerts.length}</span>}>
          {t("gov.warnings")}
        </SectionTitle>
        <div className="mt-2 space-y-2">
          {alerts.length === 0 && (
            <div className="rounded-lg border border-dashed border-line py-3 text-center text-[11px] text-dim">
              {t("case.noAlerts")}
            </div>
          )}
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
    </>
  );
}

export default function GovLeft() {
  const t = useT();
  const city = useAppStore((s) => s.city);
  const inbox = useAppStore((s) => s.inbox);
  const [tab, setTab] = useState<"inbox" | "situation">("inbox");
  const openReports = inbox.filter((r) => !r.caseId).length;

  return (
    <>
      <PanelHeader
        greeting={t("role.command")}
        sub={`${city.name} · ${tab === "inbox" ? "MoWaS / NINA" : t("gov.fleet")}`}
      />
      {/* both windows matter: the NINA/case flow AND the full data picture */}
      <div className="flex gap-2 px-6 pb-4">
        {(
          [
            { key: "inbox", label: t("case.inbox"), badge: openReports },
            { key: "situation", label: t("gov.fleet"), badge: 0 },
          ] as const
        ).map(({ key, label, badge }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-full border py-2 text-[11px] font-medium transition-colors",
              tab === key ? "border-line2 text-fg" : "border-transparent text-dim hover:text-muted",
            )}
          >
            {label}
            {badge > 0 && (
              <span className="tabular text-[10px] text-dim">{badge}</span>
            )}
          </button>
        ))}
      </div>
      <PanelBody>{tab === "inbox" ? <InboxTab /> : <SituationTab />}</PanelBody>
    </>
  );
}
