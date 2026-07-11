"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import type { SiteProposal } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import DetailView from "@/components/panels/shared/DetailView";
import CaseRecipe from "@/components/panels/government/CaseRecipe";
import CommanderGuide from "@/components/panels/government/CommanderGuide";
import AIBriefPanel from "@/components/panels/shared/AIBriefPanel";
import OfflinePackCard from "@/components/panels/shared/OfflinePackCard";
import AuditPanel from "@/components/panels/government/AuditPanel";
import { Card, SectionTitle, Btn, StatusDot } from "@/components/ui/primitives";
import { timeAgo, cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { Status, BlackoutZone, LatLng } from "@/lib/types";
import {
  Radio,
  Megaphone,
  Package,
  MapPin,
  Loader2,
  Check,
  Sparkles,
  X,
  Zap,
  PenLine,
  Container,
  Landmark,
  Flame,
  Route,
  Share2,
  CirclePlus,
  BookOpen,
  Download,
} from "lucide-react";

type AIState = { loading: boolean; text: string | null; error: string | null };

function AICard({
  title,
  desc,
  icon,
  endpoint,
  buildBody,
  cta,
}: {
  title: string;
  desc: string;
  icon: React.ReactNode;
  endpoint: string;
  buildBody: () => unknown;
  cta: string;
}) {
  const [state, setState] = useState<AIState>({ loading: false, text: null, error: null });

  async function run() {
    setState({ loading: true, text: null, error: null });
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildBody()),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setState({ loading: false, text: data.text ?? JSON.stringify(data, null, 2), error: null });
    } catch (e) {
      setState({ loading: false, text: null, error: e instanceof Error ? e.message : "Error" });
    }
  }

  return (
    <Card>
      <div className="flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-bg2 text-muted">{icon}</span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-fg">{title}</div>
          <div className="text-[11px] text-muted">{desc}</div>
        </div>
      </div>
      <Btn variant="primary" className="mt-3 w-full" onClick={run} disabled={state.loading}>
        {state.loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {state.loading ? "Analysing" : cta}
      </Btn>
      {state.error && (
        <div className="mt-2 rounded-lg border border-crit/30 bg-critdim p-2 text-[11px] text-crit">
          {state.error}
        </div>
      )}
      {state.text && (
        <div className="mt-2 whitespace-pre-wrap rounded-lg border border-line bg-bg2 p-2.5 text-xs leading-relaxed text-fg">
          {state.text}
        </div>
      )}
    </Card>
  );
}

/** Approve a proposal: lighthouses become official lighthouses, containers
    become real Conterbase units (shared store action). */
function useApproveProposal() {
  return useAppStore((s) => s.approveProposal);
}

/** Create a demand-based care point by clicking the map. The dispatcher
    sends the nearest capable bus automatically. */
function CarePointCard() {
  const t = useT();
  const mapMode = useAppStore((s) => s.mapMode);
  const setMapMode = useAppStore((s) => s.setMapMode);
  const pendingPoint = useAppStore((s) => s.pendingPoint);
  const setPendingPoint = useAppStore((s) => s.setPendingPoint);
  const addCarePoint = useAppStore((s) => s.addCarePoint);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  const [name, setName] = useState("");
  const [isHub, setIsHub] = useState(false);
  const [armed, setArmed] = useState(false);

  const picking = mapMode === "pick-carepoint";
  const point = armed && !picking ? pendingPoint : null;

  function startPick() {
    setPendingPoint(null);
    setArmed(true);
    setMapMode("pick-carepoint");
  }
  function reset() {
    setArmed(false);
    setPendingPoint(null);
    setMapMode("none");
    setName("");
    setIsHub(false);
  }
  function create() {
    if (!point) return;
    addCarePoint({
      name: name.trim() || `Care Point ${point[0].toFixed(3)}, ${point[1].toFixed(3)}`,
      pos: point,
      isHub,
    });
    requestFlyTo(point, 14);
    reset();
  }

  return (
    <Card>
      <div className="flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-bg2 text-muted">
          <CirclePlus className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-fg">{t("cp.title")}</div>
          <div className="text-[11px] text-muted">{t("cp.desc")}</div>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("cp.namePlaceholder")}
          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
        />
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-fg">
          <input
            type="checkbox"
            checked={isHub}
            onChange={(e) => setIsHub(e.target.checked)}
            className="h-3.5 w-3.5 accent-current"
          />
          <Flame className="h-3.5 w-3.5 text-warn" />
          {t("cp.hub")}
        </label>
        {!point ? (
          <Btn variant="primary" className="w-full" onClick={startPick} disabled={picking}>
            <MapPin className="h-4 w-4" />
            {picking ? t("mode.point") : t("cp.place")}
          </Btn>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            <Btn variant="primary" className="px-2 py-1.5 text-xs" onClick={create}>
              <Check className="h-3.5 w-3.5" /> {t("cp.create")}
            </Btn>
            <Btn className="px-2 py-1.5 text-xs" onClick={reset}>
              <X className="h-3.5 w-3.5" /> {t("cp.cancel")}
            </Btn>
          </div>
        )}
      </div>
    </Card>
  );
}

/** Live dispatcher activity feed (last 6 events). */
function DispatchFeed() {
  const t = useT();
  const log = useAppStore((s) => s.dispatchLog);
  return (
    <Card>
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2 text-muted">
          <Route className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-fg">{t("disp.title")}</div>
          <div className="text-[11px] text-muted">{t("disp.sub")}</div>
        </div>
        <span className="ml-auto flex items-center gap-1.5 text-[11px] text-muted">
          <StatusDot status="ok" pulse /> live
        </span>
      </div>
      <div className="mt-3 space-y-1.5">
        {log.length === 0 && (
          <div className="rounded-lg border border-dashed border-line py-3 text-center text-xs text-dim">
            {t("disp.empty")}
          </div>
        )}
        {log.slice(0, 6).map((e) => (
          <div
            key={e.id}
            className="flex items-start justify-between gap-2 rounded-lg border border-line bg-bg px-2.5 py-1.5"
          >
            <span className="min-w-0 text-[11px] leading-relaxed text-fg">
              {t(`disp.${e.type}`, { bus: e.bus, name: e.target ?? "", n: e.need ?? 0 })}
            </span>
            <span className="tabular shrink-0 text-[10px] text-dim">{timeAgo(e.ts)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Open-integrations story: interfaces the system uses & offers. */
function OpenSystemCard() {
  const t = useT();
  const rows: { name: string; detail: string; live: boolean }[] = [
    { name: "Ingest API (Sensoren/SCADA)", detail: "POST /api/ingest", live: true },
    { name: "ÖPNV-Radar (DB/VBB/BVG)", detail: "transport.rest", live: true },
    { name: "OSM Overpass (POI/Gebiete)", detail: "overpass-api.de", live: true },
    { name: "OSRM Routing", detail: "router.project-osrm.org", live: true },
    { name: "Nominatim Geocoding", detail: "nominatim.openstreetmap.org", live: true },
    { name: "OpenAI Planning", detail: "api.openai.com", live: true },
    { name: "NINA / MoWaS", detail: "GET /api/alerts/nina", live: true },
    { name: "Region Pack (Offline)", detail: "POST /api/region-pack", live: true },
    { name: "Audit Log", detail: "GET /api/audit", live: true },
    { name: "GTFS-RT · DB · SMS-CB", detail: t("open.planned"), live: false },
  ];
  return (
    <Card>
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2 text-muted">
          <Share2 className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-fg">{t("open.title")}</div>
          <div className="text-[11px] text-muted">{t("open.sub")}</div>
        </div>
      </div>
      <div className="mt-3 space-y-1">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-fg">
              <StatusDot status={r.live ? "ok" : "info"} />
              {r.name}
            </span>
            <span className="tabular text-dim">{r.detail}</span>
          </div>
        ))}
      </div>
      <div className="tabular mt-2 rounded-lg border border-line bg-bg2 px-2.5 py-1.5 text-[10px] text-muted">
        GET /api/status — {t("open.api")}
      </div>
    </Card>
  );
}

/** Shared list of pending AI proposals (lighthouses + containers). */
function ProposalList() {
  const proposals = useAppStore((s) => s.proposals);
  const removeProposal = useAppStore((s) => s.removeProposal);
  const dismissProposal = useAppStore((s) => s.dismissProposal);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const addCarePoint = useAppStore((s) => s.addCarePoint);
  const t = useT();
  const approve = useApproveProposal();

  function approveAsCarePoint(id: string) {
    const p = useAppStore.getState().proposals.find((x) => x.id === id);
    if (!p) return;
    addCarePoint({ name: p.name, pos: p.pos, createdBy: "ai" });
    removeProposal(id);
    requestFlyTo(p.pos, 14);
  }

  if (proposals.length === 0) return null;
  return (
    <div>
      <SectionTitle right={<span className="text-[11px] text-dim">{proposals.length} pending</span>}>
        AI proposals
      </SectionTitle>
      <div className="mt-2 space-y-2">
        {proposals.map((p) => (
          <div key={p.id} className="surface-card p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                  {p.kind === "container" ? (
                    <Container className="h-3.5 w-3.5 shrink-0 text-dim" />
                  ) : (
                    <Landmark className="h-3.5 w-3.5 shrink-0 text-dim" />
                  )}
                  {p.name}
                </div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-muted">{p.reason}</div>
                <div className="tabular mt-1 text-[10px] text-dim">
                  {p.kind === "container" ? `Conterbase ${p.model ?? "C2 Smart"} · ` : "Lighthouse · "}
                  {p.pos[0].toFixed(4)}, {p.pos[1].toFixed(4)}
                </div>
              </div>
              <button
                onClick={() => requestFlyTo(p.pos, 14)}
                className="shrink-0 rounded p-1 text-dim hover:bg-elev hover:text-fg"
                title="Show on map"
              >
                <MapPin className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <Btn variant="primary" className="px-2 py-1.5 text-xs" onClick={() => approve(p.id)}>
                <Check className="h-3.5 w-3.5" /> {t("prop.approve")}
              </Btn>
              <Btn className="px-2 py-1.5 text-xs" onClick={() => dismissProposal(p.id)}>
                <X className="h-3.5 w-3.5" /> {t("prop.dismiss")}
              </Btn>
              {p.kind === "lighthouse" && (
                <Btn
                  className="col-span-2 px-2 py-1.5 text-xs"
                  onClick={() => approveAsCarePoint(p.id)}
                >
                  <CirclePlus className="h-3.5 w-3.5" /> {t("cp.approveAs")}
                </Btn>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** AI site proposals from the standing lighthouse-gap analysis. */
function ProposeSitesCard() {
  const citizens = useAppStore((s) => s.citizens);
  const blackout = useAppStore((s) => s.blackoutZones);
  const setProposals = useAppStore((s) => s.setProposals);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    setSummary(null);
    try {
      const res = await fetch("/api/lighthouse-suggest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          citizens: citizens.map((c) => ({ pos: c.pos, checkedIn: c.checkedIn, vulnerable: c.vulnerable, safeDays: c.safeDays })),
          existing: useAppStore.getState().lighthouses.map((l) => ({ pos: l.pos, name: l.name })),
          blackout: blackout.map((z) => ({ name: z.name, populationEst: z.populationEst })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      const sites: { lat: number; lng: number; name: string; reason: string }[] = data.sites ?? [];
      const stamp = Date.now();
      setProposals(
        sites.map((s, i) => ({
          id: `prop-${stamp}-${i}`,
          kind: "lighthouse" as const,
          pos: [s.lat, s.lng] as [number, number],
          name: s.name,
          reason: s.reason,
        })),
      );
      setSummary(data.summary ?? null);
      if (sites[0]) requestFlyTo([sites[0].lat, sites[0].lng], 13);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <div className="flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-bg2 text-muted">
          <MapPin className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-fg">Suggest lighthouse sites</div>
          <div className="text-[11px] text-muted">
            Cluster unsheltered citizens and propose new care points per BBK rules — shown on the map.
          </div>
        </div>
      </div>
      <Btn variant="primary" className="mt-3 w-full" onClick={run} disabled={loading}>
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {loading ? "Analysing" : "Propose locations"}
      </Btn>
      {error && (
        <div className="mt-2 rounded-lg border border-crit/30 bg-critdim p-2 text-[11px] text-crit">
          {error}
        </div>
      )}
      {summary && (
        <div className="mt-2 rounded-lg border border-line bg-bg2 p-2.5 text-xs leading-relaxed text-fg">
          {summary}
        </div>
      )}
    </Card>
  );
}

/** Blackout editor + AI response planning: draw a polygon on the map, save it
    as a real zone, then let the AI plan lighthouse activations + container
    placements for it. */
function BlackoutCard() {
  const mapMode = useAppStore((s) => s.mapMode);
  const setMapMode = useAppStore((s) => s.setMapMode);
  const draft = useAppStore((s) => s.draftPolygon);
  const clearDraft = useAppStore((s) => s.clearDraft);
  const addBlackoutZone = useAppStore((s) => s.addBlackoutZone);
  const zones = useAppStore((s) => s.blackoutZones);
  const setProposals = useAppStore((s) => s.setProposals);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);

  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [severity, setSeverity] = useState<"warn" | "crit">("crit");
  const [planningId, setPlanningId] = useState<string | null>(null);
  const [planSummary, setPlanSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const drawing = mapMode === "draw-blackout";

  function start() {
    clearDraft();
    setNaming(false);
    setError(null);
    setMapMode("draw-blackout");
  }
  function cancel() {
    clearDraft();
    setMapMode("none");
    setNaming(false);
  }
  function finish() {
    setMapMode("none");
    setNaming(true);
  }
  function save() {
    if (draft.length < 3) return;
    const id = addBlackoutZone({
      name: name.trim() || "Neuer Netzausfall",
      severity,
      polygon: draft,
    });
    const centroid: LatLng = [
      draft.reduce((n, p) => n + p[0], 0) / draft.length,
      draft.reduce((n, p) => n + p[1], 0) / draft.length,
    ];
    clearDraft();
    setNaming(false);
    setName("");
    requestFlyTo(centroid, 13);
    void id;
  }

  async function planResponse(zone: BlackoutZone) {
    setPlanningId(zone.id);
    setPlanSummary(null);
    setError(null);
    try {
      const st = useAppStore.getState();
      const res = await fetch("/api/blackout-plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          zone: { name: zone.name, severity: zone.severity, polygon: zone.polygon, populationEst: zone.populationEst },
          citizens: st.citizens.map((c) => ({ pos: c.pos, checkedIn: c.checkedIn, vulnerable: c.vulnerable, safeDays: c.safeDays })),
          lighthouses: st.lighthouses.map((l) => ({ pos: l.pos, name: l.name })),
          containers: st.containers.map((c) => ({ pos: c.pos, name: c.name })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      const stamp = Date.now();
      const proposals: SiteProposal[] = [
        ...(data.lighthouses ?? []).map(
          (s: { lat: number; lng: number; name: string; reason: string }, i: number) => ({
            id: `plan-lh-${stamp}-${i}`,
            kind: "lighthouse" as const,
            pos: [s.lat, s.lng] as LatLng,
            name: s.name,
            reason: s.reason,
          }),
        ),
        ...(data.containers ?? []).map(
          (s: { lat: number; lng: number; model?: "C2 Smart" | "C8 Max"; reason: string }, i: number) => ({
            id: `plan-cu-${stamp}-${i}`,
            kind: "container" as const,
            pos: [s.lat, s.lng] as LatLng,
            name: `Container ${zone.name.split("—")[0].trim()} ${i + 1}`,
            reason: s.reason,
            model: s.model ?? "C2 Smart",
          }),
        ),
      ];
      setProposals(proposals);
      setPlanSummary(data.summary ?? null);
      if (proposals[0]) requestFlyTo(proposals[0].pos, 13);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setPlanningId(null);
    }
  }

  return (
    <Card>
      <div className="flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-bg2 text-muted">
          <Zap className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-fg">Blackout zones</div>
          <div className="text-[11px] text-muted">
            Draw a new outage on the map, then let the AI plan the response.
          </div>
        </div>
      </div>

      {/* draw / finish / cancel */}
      {!drawing && !naming && (
        <Btn variant="primary" className="mt-3 w-full" onClick={start}>
          <PenLine className="h-4 w-4" /> Create blackout
        </Btn>
      )}
      {drawing && (
        <div className="mt-3 space-y-2">
          <div className="rounded-lg border border-line bg-bg2 p-2 text-[11px] text-muted">
            Click the map to add corner points — <span className="tabular font-medium text-fg">{draft.length}</span> set
            {draft.length < 3 ? ` (need ${3 - draft.length} more)` : ""}.
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Btn variant="primary" className="px-2 py-1.5 text-xs" onClick={finish} disabled={draft.length < 3}>
              <Check className="h-3.5 w-3.5" /> Finish shape
            </Btn>
            <Btn className="px-2 py-1.5 text-xs" onClick={cancel}>
              <X className="h-3.5 w-3.5" /> Cancel
            </Btn>
          </div>
        </div>
      )}
      {naming && (
        <div className="mt-3 space-y-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Zone name (e.g. Moabit — Netzausfall)"
            className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
          />
          <div className="flex gap-1.5">
            {(["warn", "crit"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSeverity(s)}
                className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                  severity === s ? SEVERITY_STYLE[s] : "border-line text-muted hover:bg-bg2"
                }`}
              >
                {s === "crit" ? "Critical (no power)" : "Warning (unstable)"}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Btn variant="primary" className="px-2 py-1.5 text-xs" onClick={save}>
              <Check className="h-3.5 w-3.5" /> Save zone
            </Btn>
            <Btn className="px-2 py-1.5 text-xs" onClick={cancel}>
              <X className="h-3.5 w-3.5" /> Discard
            </Btn>
          </div>
        </div>
      )}

      {/* zone list + AI plan */}
      <div className="mt-3 space-y-1.5">
        {zones.map((z) => (
          <div key={z.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-bg px-2.5 py-2">
            <button
              className="min-w-0 text-left"
              onClick={() =>
                requestFlyTo(
                  [
                    z.polygon.reduce((n, p) => n + p[0], 0) / z.polygon.length,
                    z.polygon.reduce((n, p) => n + p[1], 0) / z.polygon.length,
                  ],
                  13,
                )
              }
            >
              <div className="flex items-center gap-1.5 truncate text-xs font-medium text-fg">
                <StatusDot status={z.severity} />
                {z.name}
              </div>
              <div className="text-[10px] text-dim">
                ~{z.populationEst.toLocaleString()} affected · {timeAgo(z.since)}
              </div>
            </button>
            <Btn
              className="shrink-0 px-2 py-1 text-[11px]"
              onClick={() => planResponse(z)}
              disabled={planningId !== null}
            >
              {planningId === z.id ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              Plan response
            </Btn>
          </div>
        ))}
      </div>

      {error && (
        <div className="mt-2 rounded-lg border border-crit/30 bg-critdim p-2 text-[11px] text-crit">{error}</div>
      )}
      {planSummary && (
        <div className="mt-2 rounded-lg border border-line bg-bg2 p-2.5 text-xs leading-relaxed text-fg">
          {planSummary}
        </div>
      )}
    </Card>
  );
}

const SEVERITY_STYLE: Record<Status, string> = {
  crit: "border-crit/40 bg-critdim text-crit",
  warn: "border-warn/40 bg-warndim text-warn",
  info: "border-fg bg-fg text-white",
  ok: "border-fg bg-fg text-white",
};

/** Quiet ops journal (Einsatztagebuch): collapsed one-liner at the very
    bottom — timestamped record of every command decision, exportable. */
function JournalCard() {
  const t = useT();
  const journal = useAppStore((s) => s.journal);
  const [open, setOpen] = useState(false);

  function exportJournal() {
    const lines = [...journal]
      .reverse()
      .map((j) => `${new Date(j.ts).toLocaleString("de-DE")}  ${j.text}`)
      .join("\n");
    const blob = new Blob([lines || t("journal.empty")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `beacon-einsatztagebuch-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-lg border border-line bg-panel px-3 py-2">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between text-[11px] text-dim hover:text-muted"
      >
        <span className="flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5" /> {t("journal.title")}
        </span>
        <span className="tabular">{journal.length}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-1 border-t border-line pt-2">
          <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
            {journal.length === 0 && (
              <div className="py-2 text-center text-[11px] text-dim">{t("journal.empty")}</div>
            )}
            {journal.map((j) => (
              <div key={j.id} className="flex items-start gap-2 text-[11px] leading-relaxed">
                <span className="tabular shrink-0 text-dim">
                  {new Date(j.ts).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
                </span>
                <span className="min-w-0 text-muted">{j.text}</span>
              </div>
            ))}
          </div>
          <button
            onClick={exportJournal}
            className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[11px] font-medium text-muted hover:bg-elev hover:text-fg"
          >
            <Download className="h-3 w-3" /> {t("journal.export")}
          </button>
        </div>
      )}
    </div>
  );
}

function BroadcastForm() {
  const t = useT();
  const addAlert = useAppStore((s) => s.addAlert);
  const zones = useAppStore((s) => s.blackoutZones);
  const mapMode = useAppStore((s) => s.mapMode);
  const setMapMode = useAppStore((s) => s.setMapMode);
  const draft = useAppStore((s) => s.draftPolygon);
  const clearDraft = useAppStore((s) => s.clearDraft);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const [severity, setSeverity] = useState<Status>("warn");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [areaId, setAreaId] = useState(""); // "" = none | zone id | "draw"
  const [sent, setSent] = useState(false);
  // warning channels (Cell Broadcast reaches every phone in the cell,
  // no app needed — the lesson from the Berlin blackout warnings)
  const CHANNELS = ["Cell Broadcast", "App-Push", t("bc.sirens")];
  const [channels, setChannels] = useState<string[]>(CHANNELS.slice(0, 2));

  const sevs: Status[] = ["info", "warn", "crit"];
  const drawing = mapMode === "draw-alert-area";

  function onAreaChange(v: string) {
    setAreaId(v);
    if (v === "draw") {
      clearDraft();
      setMapMode("draw-alert-area");
    } else if (drawing) {
      setMapMode("none");
      clearDraft();
    }
  }

  function send() {
    if (!title.trim()) return;
    const zone = zones.find((z) => z.id === areaId);
    const area =
      zone != null
        ? { name: zone.name, polygon: zone.polygon }
        : areaId === "draw" && draft.length >= 3
          ? { name: title.trim(), polygon: [...draft] }
          : undefined;
    addAlert({
      severity,
      title: title.trim(),
      message: message.trim() || "—",
      zone: area?.name ?? "Stadtweit",
      audience: "all",
      area,
      channels,
    });
    if (area) {
      const c: LatLng = [
        area.polygon.reduce((n, p) => n + p[0], 0) / area.polygon.length,
        area.polygon.reduce((n, p) => n + p[1], 0) / area.polygon.length,
      ];
      requestFlyTo(c, 13);
    }
    if (drawing) setMapMode("none");
    clearDraft();
    setAreaId("");
    setTitle("");
    setMessage("");
    setSent(true);
    setTimeout(() => setSent(false), 2500);
  }

  return (
    <Card>
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2 text-muted">
          <Megaphone className="h-4 w-4" />
        </span>
        <div className="text-sm font-semibold text-fg">Broadcast alert</div>
      </div>
      <div className="mt-3 space-y-2">
        <div className="flex gap-1.5">
          {sevs.map((s) => (
            <button
              key={s}
              onClick={() => setSeverity(s)}
              className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium capitalize transition-colors ${
                severity === s ? SEVERITY_STYLE[s] : "border-line text-muted hover:bg-bg2"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Alert title"
          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
        />
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Message to citizens"
          rows={2}
          className="w-full resize-none rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
        />
        {/* optional area: existing blackout zone or a quick drawn polygon */}
        <label className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-muted">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-dim" />
          <span className="shrink-0">{t("bc.area")}</span>
          <select
            value={areaId}
            onChange={(e) => onAreaChange(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-xs text-fg outline-none"
          >
            <option value="">{t("bc.noArea")}</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
            <option value="draw">
              {drawing || draft.length > 0 ? t("bc.useDrawn", { n: draft.length }) : t("bc.draw")}
            </option>
          </select>
        </label>
        {drawing && (
          <div className="rounded-lg border border-line bg-bg2 p-2 text-[11px] text-muted">
            {t("bc.drawing", { n: draft.length })}
          </div>
        )}
        {/* warning channels: Cell Broadcast simulation (MoWaS-style) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-dim">{t("bc.channels")}</span>
          {CHANNELS.map((c) => (
            <button
              key={c}
              onClick={() =>
                setChannels((cur) =>
                  cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c],
                )
              }
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                channels.includes(c)
                  ? "border-fg bg-fg text-white"
                  : "border-line bg-bg text-muted hover:bg-bg2"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <Btn variant="primary" className="w-full" onClick={send}>
          {sent ? <Check className="h-4 w-4" /> : <Radio className="h-4 w-4" />}
          {sent ? "Broadcast sent" : "Push to all citizens"}
        </Btn>
      </div>
    </Card>
  );
}

/** Tab 2 — every manual command tool from before, always available:
    broadcast, care points, blackout editor, AI decision support, the
    open-integrations story and the ops journal. */
function ActionsTab() {
  const buses = useAppStore((s) => s.buses);
  const citizens = useAppStore((s) => s.citizens);
  const demand = useAppStore((s) => s.demand);

  return (
    <>
      <CommanderGuide />
      <OfflinePackCard />
      <AIBriefPanel audience="command" />
      <BroadcastForm />

      <CarePointCard />

      <DispatchFeed />

      <BlackoutCard />

      <ProposalList />

      <SectionTitle right={<span className="text-[11px] text-dim">AI-assisted</span>}>
        Decision support
      </SectionTitle>

      <AICard
        title="Optimise bus loadout"
        desc="Match each unit's cargo to the real supply gaps reported across its sector."
        icon={<Package className="h-4 w-4" />}
        endpoint="/api/loadout"
        cta="Generate loadout plan"
        buildBody={() => ({
          buses: buses.map((b) => ({ callsign: b.callsign, zone: b.assignedZone, loadout: b.loadout })),
          demand: demand.filter((d) => !d.resolved).map((d) => ({ category: d.category, label: d.label, urgency: d.urgency })),
          citizens: citizens.map((c) => ({ safeDays: c.safeDays, vulnerable: c.vulnerable, inventory: c.inventory })),
        })}
      />

      <ProposeSitesCard />

      <OpenSystemCard />

      <AuditPanel />

      <JournalCard />
    </>
  );
}

export default function GovRight() {
  const t = useT();
  const selection = useAppStore((s) => s.selection);
  const cases = useAppStore((s) => s.cases);
  const activeCaseId = useAppStore((s) => s.activeCaseId);
  const activeCase = cases.find((c) => c.id === activeCaseId && c.status === "open");
  const [tab, setTab] = useState<"case" | "actions">("case");

  if (selection) {
    return (
      <>
        <PanelHeader title="Detail" sub="selected asset" icon={<MapPin className="h-4 w-4 text-muted" />} />
        <PanelBody>
          <DetailView />
        </PanelBody>
      </>
    );
  }

  return (
    <>
      <PanelHeader
        title="Command Actions"
        sub={tab === "case" ? t("right.recipe") : "dispatch · broadcast · planning"}
        icon={<Radio className="h-4 w-4 text-muted" />}
      />
      {/* every menu from before is still here — just sorted into two tabs */}
      <div className="flex gap-2 px-6 pb-4">
        {(
          [
            { key: "case", label: t("right.tabCase") },
            { key: "actions", label: t("right.tabActions") },
          ] as const
        ).map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "flex-1 rounded-full border py-2 text-[11px] font-medium transition-colors",
              tab === key ? "border-line2 text-fg" : "border-transparent text-dim hover:text-muted",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <PanelBody>
        {tab === "actions" ? (
          <ActionsTab />
        ) : activeCase ? (
          <>
            <CaseRecipe c={activeCase} />
            <ProposalList />
            <DispatchFeed />
            <JournalCard />
          </>
        ) : (
          <>
            <div className="rounded-2xl bg-elev/50 py-8 text-center text-[13px] text-dim">
              {t("right.noCase")}
            </div>
            <JournalCard />
          </>
        )}
      </PanelBody>
    </>
  );
}
