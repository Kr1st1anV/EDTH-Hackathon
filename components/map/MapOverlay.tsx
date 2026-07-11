"use client";

import { useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { cn, timeAgo } from "@/lib/utils";
import { STATUS_HEX } from "@/lib/status";
import { useT } from "@/lib/i18n";
import type { LatLng, ScenarioKind } from "@/lib/types";
import {
  officialPinSvg,
  citizenPinSvg,
  shelterBadgeSvg,
  containerBadgeSvg,
  proposalRingSvg,
  busBadgeHtml,
  substationSvg,
  depotSvg,
  kritisBadgeSvg,
} from "@/components/map/markerIcons";
import {
  Layers,
  Crosshair,
  Satellite,
  Map as MapIcon,
  X,
  Search,
  Loader2,
  Info,
  FlaskConical,
  Zap,
  Activity,
  Waves,
  ShieldAlert,
  Plane,
  Trash2,
  MapPin,
  Sparkles,
  Check,
  type LucideIcon,
} from "lucide-react";

const LAYER_KEYS = [
  "priority",
  "transit",
  "kritis",
  "buses",
  "carePoints",
  "lighthouses",
  "containers",
  "infra",
  "heatmap",
  "population",
  "blackout",
  "citizens",
] as const;

const LIVE_BUS_DOT = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#059669;border:1.3px solid #ffffff;box-shadow:0 0 3px rgba(0,0,0,.35);"></span>`;

// static care-point swatch (no ping animation in the legend): blue house
const CARE_POINT_SWATCH = `
  <span style="display:grid;place-items:center;width:15px;height:15px;border-radius:4px;background:#2563eb;border:1.4px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.3);">
    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
  </span>`;

// grey household dot (government layer) — was unexplained on the map before
const HOUSEHOLD_DOT = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#71717a;border:1.5px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.3);"></span>`;

const SYMBOLS: { html: string; key: string }[] = [
  { html: LIVE_BUS_DOT, key: "legend.liveBus" },
  { html: HOUSEHOLD_DOT, key: "legend.household" },
  { html: CARE_POINT_SWATCH, key: "legend.carePoint" },
  { html: officialPinSvg(18), key: "legend.official" },
  { html: citizenPinSvg(16), key: "legend.citizenSpace" },
  { html: shelterBadgeSvg(14), key: "legend.shelter" },
  { html: containerBadgeSvg(18), key: "legend.container" },
  { html: busBadgeHtml("#a1a1aa", 16, false, 0), key: "legend.careBus" },
  { html: substationSvg(14), key: "legend.substation" },
  { html: kritisBadgeSvg("hospital", 14), key: "legend.kritis" },
  { html: depotSvg(14), key: "legend.depot" },
  { html: proposalRingSvg(14), key: "legend.proposal" },
];

/** Region search (Nominatim): rebuilds the demo from real OSM data
    (shelters, lighthouses, boundaries, population) for the picked region. */
function RegionSearch() {
  const t = useT();
  const relocateTo = useAppStore((s) => s.relocateTo);
  const regionLoading = useAppStore((s) => s.regionLoading);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<
    { name: string; full: string; pos: LatLng; osmType?: string; osmId?: number }[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [noHits, setNoHits] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // debounce lives in the change handler (no effect -> no cascading renders)
  function onChange(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 3) {
      setResults([]);
      setOpen(false);
      setNoHits(false);
      return;
    }
    timer.current = setTimeout(async () => {
      setLoading(true);
      setNoHits(false);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(value.trim())}`,
          { headers: { accept: "application/json" } },
        );
        const data = (await res.json()) as {
          display_name: string;
          lat: string;
          lon: string;
          osm_type?: string;
          osm_id?: number;
        }[];
        const items = (data ?? []).map((r) => ({
          name: r.display_name.split(",")[0],
          full: r.display_name.split(",").slice(0, 3).join(","),
          pos: [parseFloat(r.lat), parseFloat(r.lon)] as LatLng,
          osmType: r.osm_type,
          osmId: r.osm_id,
        }));
        setResults(items);
        setNoHits(items.length === 0);
        setOpen(true);
      } catch {
        setResults([]);
        setNoHits(true);
        setOpen(true);
      } finally {
        setLoading(false);
      }
    }, 550);
  }

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <div className="absolute left-3 top-3 z-[510] w-72">
      <div className="flex items-center gap-2 map-float px-3 py-2">
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-dim" />
        ) : (
          <Search className="h-4 w-4 shrink-0 text-dim" />
        )}
        <input
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder={t("search.placeholder")}
          className="min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-dim"
        />
        {q && (
          <button
            onClick={() => {
              setQ("");
              setOpen(false);
            }}
            className="rounded p-0.5 text-dim hover:text-fg"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
      {open && (
        <div className="mt-1.5 overflow-hidden map-float">
          {noHits && <div className="px-3 py-2 text-xs text-dim">{t("search.none")}</div>}
          {results.map((r, i) => (
            <button
              key={i}
              disabled={regionLoading}
              onClick={() => {
                void relocateTo(
                  r.name,
                  r.pos,
                  r.osmType && r.osmId ? { type: r.osmType, id: r.osmId } : undefined,
                );
                setQ("");
                setOpen(false);
              }}
              className="block w-full truncate px-3 py-2 text-left text-xs text-fg hover:bg-elev disabled:opacity-50"
            >
              {r.full}
            </button>
          ))}
        </div>
      )}
      {regionLoading && (
        <div className="mt-1.5 flex items-center gap-2 map-float px-3 py-2 text-xs text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {t("search.loading")}
        </div>
      )}
    </div>
  );
}

// ---------- simulation panel (bottom right): every crisis on the map is a
// scenario here — toggle it off and its zones/care points/volunteer spaces
// disappear, toggle it back on and the crisis resumes ----------
const SCENARIO_ICONS: Record<ScenarioKind, LucideIcon> = {
  blackout: Zap,
  earthquake: Activity,
  flood: Waves,
  "attack-grid": ShieldAlert,
  "attack-drone": Plane,
};
const SCENARIO_KIND_LIST = Object.keys(SCENARIO_ICONS) as ScenarioKind[];

function SimulationPanel() {
  const t = useT();
  const scenarios = useAppStore((s) => s.scenarios);
  const setScenarioActive = useAppStore((s) => s.setScenarioActive);
  const removeScenario = useAppStore((s) => s.removeScenario);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const armScenario = useAppStore((s) => s.armScenario);
  const pendingKind = useAppStore((s) => s.pendingScenarioKind);
  const autoAssist = useAppStore((s) => s.autoAssist);
  const setAutoAssist = useAppStore((s) => s.setAutoAssist);
  const [open, setOpen] = useState(false);
  const activeCount = scenarios.filter((s) => s.active).length;

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="absolute bottom-3 right-[6.75rem] z-[500] flex items-center gap-1.5 rounded-lg border border-line bg-bg/95 px-3 py-2 text-xs font-medium text-muted shadow-md backdrop-blur hover:text-fg"
      >
        <FlaskConical className="h-3.5 w-3.5" /> {t("sim.title")}
        {activeCount > 0 && (
          <span className="tabular grid h-4 min-w-4 place-items-center rounded-full bg-crit px-1 text-[9px] font-bold text-white">
            {activeCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="absolute bottom-3 right-[6.75rem] z-[510] flex max-h-[78%] w-80 flex-col rounded-lg border border-line bg-bg/95 shadow-md backdrop-blur">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-dim">
          <FlaskConical className="h-3.5 w-3.5" /> {t("sim.title")}
        </span>
        <button onClick={() => setOpen(false)} className="rounded p-0.5 text-dim hover:text-fg">
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="min-h-0 space-y-3 overflow-y-auto p-2.5">
        {/* running / paused scenarios with on-off switches */}
        <div className="space-y-1">
          {scenarios.length === 0 && (
            <div className="rounded-lg border border-dashed border-line py-3 text-center text-[11px] text-dim">
              {t("sim.empty")}
            </div>
          )}
          {scenarios.map((sc) => {
            const Icon = SCENARIO_ICONS[sc.kind];
            return (
              <div
                key={sc.id}
                className="flex items-center gap-2 rounded-lg border border-line bg-panel px-2 py-1.5"
              >
                <Icon
                  className={cn("h-3.5 w-3.5 shrink-0", sc.active ? "text-crit" : "text-dim")}
                />
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => requestFlyTo(sc.pos, 13)}
                  title={t("sim.show")}
                >
                  <span
                    className={cn(
                      "block truncate text-xs font-medium",
                      sc.active ? "text-fg" : "text-dim line-through decoration-line",
                    )}
                  >
                    {sc.name}
                  </span>
                  <span className="block text-[10px] text-dim">
                    {t(`sim.kind.${sc.kind}`)} · {timeAgo(sc.startedAt)}
                  </span>
                </button>
                {/* on/off switch — same control as the layer toggles */}
                <button
                  onClick={() => setScenarioActive(sc.id, !sc.active)}
                  className={cn(
                    "h-3.5 w-6 shrink-0 rounded-full p-0.5 transition-colors",
                    sc.active ? "bg-crit" : "bg-line2",
                  )}
                  title={sc.active ? t("sim.pause") : t("sim.resume")}
                >
                  <span
                    className={cn(
                      "block h-2.5 w-2.5 rounded-full bg-white transition-transform",
                      sc.active && "translate-x-2.5",
                    )}
                  />
                </button>
                <button
                  onClick={() => removeScenario(sc.id)}
                  className="shrink-0 rounded p-0.5 text-dim hover:text-crit"
                  title={t("sim.delete")}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* start a new scenario: pick a kind, then click the map */}
        <div>
          <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-dim">
            {t("sim.start")}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {SCENARIO_KIND_LIST.map((k) => {
              const Icon = SCENARIO_ICONS[k];
              const armed = pendingKind === k;
              return (
                <button
                  key={k}
                  onClick={() => armScenario(armed ? null : k)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors",
                    armed
                      ? "border-crit bg-critdim text-crit"
                      : "border-line text-muted hover:bg-elev hover:text-fg",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" /> {t(`sim.kind.${k}`)}
                </button>
              );
            })}
          </div>
          {pendingKind && (
            <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-crit/30 bg-critdim px-2.5 py-1.5 text-[11px] text-crit">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {t("sim.clickMap")}
            </div>
          )}
        </div>

        {/* OPTIONAL automation: default off — the Leitstelle runs the
            response herself, the machine only assists when asked */}
        <div className="border-t border-line pt-2">
          <button
            onClick={() => setAutoAssist(!autoAssist)}
            className="flex w-full items-center justify-between rounded-md px-2 py-1 text-xs text-muted hover:bg-elev"
          >
            <span className={cn("flex items-center gap-1.5", autoAssist && "text-fg")}>
              <Sparkles className="h-3.5 w-3.5 text-warn" /> {t("sim.autoAssist")}
            </span>
            <span
              className={cn(
                "h-3.5 w-6 shrink-0 rounded-full p-0.5 transition-colors",
                autoAssist ? "bg-fg" : "bg-line2",
              )}
            >
              <span
                className={cn(
                  "block h-2.5 w-2.5 rounded-full bg-white transition-transform",
                  autoAssist && "translate-x-2.5",
                )}
              />
            </span>
          </button>
          <div className="px-2 pt-0.5 text-[10px] leading-snug text-dim">
            {t("sim.autoAssistHint")}
          </div>
        </div>
      </div>
    </div>
  );
}

/** time-lapse control next to the recenter button: 1× real pace up to 8× —
    watch the whole response cycle without waiting on real bus speeds */
const SPEEDS = [1, 2, 4, 8];

function SpeedControl() {
  const simSpeed = useAppStore((s) => s.simSpeed);
  const setSimSpeed = useAppStore((s) => s.setSimSpeed);
  const [open, setOpen] = useState(false);

  return (
    <div className="absolute bottom-3 right-14 z-[500]">
      {open && (
        <div className="absolute bottom-11 right-0 flex flex-col overflow-hidden rounded-lg border border-line bg-bg/95 shadow-md backdrop-blur">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => {
                setSimSpeed(s);
                setOpen(false);
              }}
              className={cn(
                "tabular px-3 py-1.5 text-xs font-semibold",
                s === simSpeed ? "bg-fg text-white" : "text-muted hover:bg-elev hover:text-fg",
              )}
            >
              {s}×
            </button>
          ))}
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "tabular grid h-9 w-9 place-items-center rounded-lg border border-line bg-bg/95 text-xs font-bold shadow-md backdrop-blur",
          simSpeed > 1 ? "text-fg" : "text-muted hover:text-fg",
        )}
        title="Simulationsgeschwindigkeit"
      >
        {simSpeed}×
      </button>
    </div>
  );
}

/** AI proposals pop up as actionable cards top-centre — impossible to miss,
    approve or dismiss without hunting through the side panel. */
function ProposalToasts() {
  const t = useT();
  const proposals = useAppStore((s) => s.proposals);
  const approveProposal = useAppStore((s) => s.approveProposal);
  const dismissProposal = useAppStore((s) => s.dismissProposal);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  if (proposals.length === 0) return null;

  return (
    <div className="absolute left-1/2 top-14 z-[520] w-[340px] -translate-x-1/2 space-y-1.5">
      {proposals.slice(0, 3).map((p) => (
        <div
          key={p.id}
          className="rounded-lg border border-warn/40 bg-bg/97 p-2.5 shadow-lg backdrop-blur"
        >
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-fg">
                {t("prop.title")}: {p.name}
              </div>
              <div className="line-clamp-2 text-[11px] leading-snug text-muted">{p.reason}</div>
            </div>
            <button
              onClick={() => dismissProposal(p.id)}
              className="shrink-0 rounded p-0.5 text-dim hover:text-fg"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              onClick={() => approveProposal(p.id)}
              className="flex items-center justify-center gap-1 rounded-md bg-[#16a34a] px-2 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
            >
              <Check className="h-3.5 w-3.5" /> {t("prop.approve")}
            </button>
            <button
              onClick={() => requestFlyTo(p.pos, 14)}
              className="flex items-center justify-center gap-1 rounded-md border border-line px-2 py-1.5 text-[11px] font-medium text-muted hover:bg-elev hover:text-fg"
            >
              <MapPin className="h-3.5 w-3.5" /> {t("prop.show")}
            </button>
          </div>
        </div>
      ))}
      {proposals.length > 3 && (
        <div className="mx-auto w-fit rounded-full border border-line bg-bg/95 px-3 py-1 text-[10px] text-dim shadow backdrop-blur">
          {t("prop.more", { n: proposals.length - 3 })}
        </div>
      )}
    </div>
  );
}

const STATUS_LEGEND: { key: string; c?: string; html?: string }[] = [
  { c: STATUS_HEX.ok, key: "status.ok" },
  { c: STATUS_HEX.warn, key: "status.warn" },
  { c: STATUS_HEX.crit, key: "status.crit" },
  // a grey BUS, not a grey dot — the status only ever applies to buses
  { html: busBadgeHtml("#a1a1aa", 15, false, 0), key: "status.standby" },
];

/** map symbols a citizen actually encounters — the rest is command clutter */
const CITIZEN_SYMBOL_KEYS = new Set([
  "legend.liveBus",
  "legend.careBus",
  "legend.official",
  "legend.citizenSpace",
  "legend.shelter",
  "legend.container",
]);

export default function MapOverlay() {
  const t = useT();
  const layers = useAppStore((s) => s.layers);
  const toggleLayer = useAppStore((s) => s.toggleLayer);
  const role = useAppStore((s) => s.role);
  const requestFlyTo = useAppStore((s) => s.requestFlyTo);
  const mapMode = useAppStore((s) => s.mapMode);
  const mapStyle = useAppStore((s) => s.mapStyle);
  const setMapStyle = useAppStore((s) => s.setMapStyle);
  const draftCount = useAppStore((s) => s.draftPolygon.length);
  const city = useAppStore((s) => s.city);
  const [legendOpen, setLegendOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const symbols = role === "citizen" ? SYMBOLS.filter((x) => CITIZEN_SYMBOL_KEYS.has(x.key)) : SYMBOLS;

  return (
    <>
      <RegionSearch />

      {/* mode banner when picking a point / drawing a zone on the map */}
      {mapMode !== "none" && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-[500] -translate-x-1/2 map-float px-4 py-2 text-xs font-medium text-fg">
          <Crosshair className="mr-1.5 inline h-3.5 w-3.5 text-muted" />
          {mapMode === "draw-blackout" || mapMode === "draw-alert-area"
            ? t("mode.blackout", { n: draftCount })
            : mapMode === "move-asset"
              ? t("mode.move")
              : mapMode === "set-my-location"
                ? t("mode.myloc")
                : mapMode === "pick-scenario"
                  ? t("sim.clickMap")
                  : t("mode.point")}
        </div>
      )}

      {/* layer control: collapsed to a small button by default */}
      {!layersOpen ? (
        <button
          onClick={() => setLayersOpen(true)}
          className="absolute right-3 top-3 z-[500] flex items-center gap-1.5 map-float px-3.5 py-2 text-xs font-medium text-muted hover:text-fg"
        >
          <Layers className="h-3.5 w-3.5" /> {t("layers")}
        </button>
      ) : (
      <div className="absolute right-3 top-3 z-[500] w-52 map-float p-3">
        <div className="mb-2 flex items-center justify-between px-1 text-[12px] font-semibold text-muted">
          <span className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5" /> {t("layers")}
          </span>
          <button onClick={() => setLayersOpen(false)} className="rounded p-0.5 text-dim hover:text-fg">
            <X className="h-3 w-3" />
          </button>
        </div>
        <div className="space-y-0.5">
          {LAYER_KEYS.filter(
            (k) =>
              !(
                role !== "government" &&
                (k === "citizens" || k === "infra" || k === "kritis" || k === "priority")
              ),
          ).map((k) => (
            <button
              key={k}
              onClick={() => toggleLayer(k)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs text-muted transition-colors hover:bg-elev/80"
            >
              <span className={cn(layers[k] && "text-fg")}>{t(`layer.${k}`)}</span>
              <span
                className={cn(
                  "h-3.5 w-6 shrink-0 rounded-full p-0.5 transition-colors",
                  layers[k] ? "bg-fg" : "bg-line2",
                )}
              >
                <span
                  className={cn(
                    "block h-2.5 w-2.5 rounded-full bg-white transition-transform",
                    layers[k] && "translate-x-2.5",
                  )}
                />
              </span>
            </button>
          ))}
        </div>

        {/* base map style */}
        <div className="mt-2 border-t border-line/80 pt-2">
          <div className="mb-1.5 px-1 text-[12px] font-semibold text-muted">
            {t("baseMap")}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                { key: "satellite", label: t("satellite"), icon: Satellite },
                { key: "standard", label: t("standard"), icon: MapIcon },
              ] as const
            ).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setMapStyle(key)}
                className={cn(
                  "flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-all",
                  mapStyle === key
                    ? "bg-fg text-white shadow-sm"
                    : "bg-elev/60 text-muted hover:bg-elev",
                )}
              >
                <Icon className="h-3 w-3" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* legend: a small button by default — expands to only the symbols
          this role actually sees (citizens get no status-dot jargon) */}
      <div className="absolute bottom-3 left-3 z-[500]">
        {!legendOpen ? (
          <button
            onClick={() => setLegendOpen(true)}
            className="flex items-center gap-1.5 map-float px-3.5 py-2 text-xs font-medium text-muted hover:text-fg"
          >
            <Info className="h-3.5 w-3.5" /> {t("legend.toggle")}
          </button>
        ) : (
          <div className="max-w-[430px] map-float px-3.5 py-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-4">
              <span className="text-[12px] font-semibold text-muted">
                {t("legend.toggle")}
              </span>
              <button
                onClick={() => setLegendOpen(false)}
                className="rounded p-0.5 text-dim hover:text-fg"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {symbols.map((x) => (
                <div key={x.key} className="flex items-center gap-1 text-[10px] text-muted">
                  <span
                    className="inline-flex shrink-0 items-center justify-center [&_svg]:block"
                    dangerouslySetInnerHTML={{ __html: x.html }}
                  />
                  {t(x.key)}
                </div>
              ))}
            </div>
            {role !== "citizen" && (
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-1.5">
                {STATUS_LEGEND.map((x) => (
                  <div key={x.key} className="flex items-center gap-1.5 text-[10px] text-muted">
                    {x.html ? (
                      <span
                        className="inline-flex shrink-0 items-center justify-center [&_svg]:block"
                        dangerouslySetInnerHTML={{ __html: x.html }}
                      />
                    ) : (
                      <span className="h-2 w-2 rounded-full" style={{ background: x.c }} />
                    )}
                    {t(x.key)}
                  </div>
                ))}
              </div>
            )}
            {layers.transit && <div className="mt-1 text-[9px] text-dim">{t("map.liveNote")}</div>}
          </div>
        )}
      </div>

      {/* simulation control (command role): scenarios live bottom right */}
      {role === "government" && <SimulationPanel />}
      {role === "government" && <SpeedControl />}

      {/* AI proposals as prominent action cards */}
      {role === "government" && <ProposalToasts />}

      {/* recenter on the active region */}
      <button
        onClick={() => requestFlyTo(city.center, city.zoom)}
        className="absolute bottom-3 right-3 z-[500] grid h-9 w-9 place-items-center rounded-lg border border-line bg-bg/95 text-muted shadow-md backdrop-blur hover:text-fg"
        title={t("recenter")}
      >
        <Crosshair className="h-4 w-4" />
      </button>
    </>
  );
}
