"use client";

import { useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { cn, formatDistanceM, bearingDeg, compass8 } from "@/lib/utils";
import { STATUS_HEX } from "@/lib/status";
import { useT } from "@/lib/i18n";
import type { LatLng } from "@/lib/types";
import {
  officialPinSvg,
  citizenPinSvg,
  shelterBadgeSvg,
  containerBadgeSvg,
  proposalRingSvg,
  busBadgeHtml,
  substationSvg,
  depotSvg,
} from "@/components/map/markerIcons";
import {
  Layers,
  Crosshair,
  Satellite,
  Map as MapIcon,
  Footprints,
  X,
  WifiOff,
  Search,
  Loader2,
} from "lucide-react";

const LAYER_KEYS = [
  "transit",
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

const LIVE_BUS_DOT = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#2563eb;border:1.3px solid #ffffff;box-shadow:0 0 3px rgba(0,0,0,.35);"></span>`;

// static care-point swatch (no ping animation in the legend)
const CARE_POINT_SWATCH = `
  <span style="display:grid;place-items:center;width:14px;height:14px;border-radius:50%;background:#ffffff;border:1.6px solid #18181b;box-shadow:0 1px 3px rgba(0,0,0,.3);">
    <span style="display:block;width:5px;height:5px;border-radius:50%;background:#18181b;"></span>
  </span>`;

const SYMBOLS: { html: string; key: string }[] = [
  { html: LIVE_BUS_DOT, key: "legend.liveBus" },
  { html: CARE_POINT_SWATCH, key: "legend.carePoint" },
  { html: officialPinSvg(18), key: "legend.official" },
  { html: citizenPinSvg(16), key: "legend.citizenSpace" },
  { html: shelterBadgeSvg(14), key: "legend.shelter" },
  { html: containerBadgeSvg(18), key: "legend.container" },
  { html: busBadgeHtml("#a1a1aa", 16, false, 0), key: "legend.careBus" },
  { html: substationSvg(14), key: "legend.substation" },
  { html: depotSvg(14), key: "legend.depot" },
  { html: proposalRingSvg(14), key: "legend.proposal" },
];

/** Region search (Nominatim): fly to any region and move the whole demo there. */
function RegionSearch() {
  const t = useT();
  const relocateTo = useAppStore((s) => s.relocateTo);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ name: string; full: string; pos: LatLng }[]>([]);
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
        const data = (await res.json()) as { display_name: string; lat: string; lon: string }[];
        const items = (data ?? []).map((r) => ({
          name: r.display_name.split(",")[0],
          full: r.display_name.split(",").slice(0, 3).join(","),
          pos: [parseFloat(r.lat), parseFloat(r.lon)] as LatLng,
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
      <div className="flex items-center gap-2 rounded-lg border border-line bg-bg/95 px-2.5 py-1.5 shadow-md backdrop-blur">
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-dim" />
        ) : (
          <Search className="h-3.5 w-3.5 shrink-0 text-dim" />
        )}
        <input
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder={t("search.placeholder")}
          className="min-w-0 flex-1 bg-transparent text-xs text-fg outline-none placeholder:text-dim"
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
        <div className="mt-1 overflow-hidden rounded-lg border border-line bg-bg/98 shadow-md backdrop-blur">
          {noHits && <div className="px-3 py-2 text-xs text-dim">{t("search.none")}</div>}
          {results.map((r, i) => (
            <button
              key={i}
              onClick={() => {
                relocateTo(r.name, r.pos);
                setQ("");
                setOpen(false);
              }}
              className="block w-full truncate px-3 py-2 text-left text-xs text-fg hover:bg-elev"
            >
              {r.full}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Dismissible guidance banner (distance + walking time / offline bearing). */
function GuideBanner() {
  const t = useT();
  const guideRoute = useAppStore((s) => s.guideRoute);
  const clearGuide = useAppStore((s) => s.clearGuide);
  if (!guideRoute) return null;
  const offline = guideRoute.mode === "bearing";
  const dir = compass8(bearingDeg(guideRoute.from, guideRoute.targetPos));
  return (
    <div className="absolute bottom-24 left-1/2 z-[500] -translate-x-1/2 rounded-lg border border-line bg-bg/95 px-3 py-2 shadow-md backdrop-blur">
      <div className="flex items-center gap-2.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md" style={{ background: "#2563eb" }}>
          <Footprints className="h-4 w-4 text-white" />
        </span>
        <div className="leading-tight">
          <div className="text-xs font-semibold text-fg">
            {t("guide.to", { name: guideRoute.targetName })}
          </div>
          <div className="tabular text-[11px] text-muted">
            {formatDistanceM(guideRoute.distanceM)}
            {offline ? ` ${dir}` : ""} · ~{guideRoute.durationMin} {t("guide.walk")}
            {offline && (
              <span className="ml-1.5 inline-flex items-center gap-1 rounded bg-warndim px-1 py-0.5 text-[10px] font-medium text-warn">
                <WifiOff className="h-2.5 w-2.5" /> {t("guide.offline")}
              </span>
            )}
          </div>
        </div>
        <button
          onClick={clearGuide}
          className="ml-1 rounded p-1 text-dim hover:bg-elev hover:text-fg"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

const STATUS_LEGEND = [
  { c: STATUS_HEX.ok, key: "status.ok" },
  { c: STATUS_HEX.warn, key: "status.warn" },
  { c: STATUS_HEX.crit, key: "status.crit" },
  { c: "#a1a1aa", key: "status.standby" },
];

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

  return (
    <>
      <RegionSearch />

      {/* mode banner when picking a point / drawing a zone on the map */}
      {mapMode !== "none" && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-[500] -translate-x-1/2 rounded-full border border-line bg-bg/95 px-4 py-1.5 text-xs font-medium text-fg shadow-md backdrop-blur">
          <Crosshair className="mr-1.5 inline h-3.5 w-3.5 text-muted" />
          {mapMode === "draw-blackout" || mapMode === "draw-alert-area"
            ? t("mode.blackout", { n: draftCount })
            : t("mode.point")}
        </div>
      )}

      {/* layer control */}
      <div className={cn(
        "glass-panel absolute right-3 top-3 z-[500] rounded-xl border border-line p-2.5 shadow-md",
        role === "citizen" ? "w-40 lg:w-52" : "w-52",
      )}>
        <div className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-dim">
          <Layers className="h-3.5 w-3.5" /> {t("layers")}
        </div>
        <div className="space-y-0.5">
          {LAYER_KEYS.filter((k) => {
            if (role !== "government" && (k === "citizens" || k === "infra")) return false;
            if (role === "citizen" && (k === "population" || k === "heatmap" || k === "blackout")) return false;
            return true;
          }).map((k) => (
            <button
              key={k}
              onClick={() => toggleLayer(k)}
              className="flex w-full items-center justify-between rounded-md px-2 py-1 text-xs text-muted hover:bg-elev"
            >
              <span className={cn(layers[k] && "text-fg")}>{t(`layer.${k}`)}</span>
              <span
                className={cn(
                  "h-3.5 w-6 shrink-0 rounded-full p-0.5 transition-colors",
                  layers[k] ? "bg-accent" : "bg-line2",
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
        <div className="mt-2 border-t border-line pt-2">
          <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-dim">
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
                  "flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-medium transition-colors",
                  mapStyle === key
                    ? "border-fg bg-fg text-white"
                    : "border-line text-muted hover:bg-elev",
                )}
              >
                <Icon className="h-3 w-3" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* legend */}
      <div className={cn(
        "glass-panel absolute bottom-3 left-3 z-[500] max-w-[430px] rounded-xl border border-line px-3 py-2 shadow-md",
        role === "citizen" && "hidden sm:block",
      )}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {SYMBOLS.map((x) => (
            <div key={x.key} className="flex items-center gap-1 text-[10px] text-muted">
              <span
                className="inline-flex shrink-0 items-center justify-center [&_svg]:block"
                dangerouslySetInnerHTML={{ __html: x.html }}
              />
              {t(x.key)}
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-1.5">
          {STATUS_LEGEND.map((x) => (
            <div key={x.key} className="flex items-center gap-1.5 text-[10px] text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: x.c }} />
              {t(x.key)}
            </div>
          ))}
        </div>
        {layers.transit && (
          <div className="mt-1 text-[9px] text-dim">{t("map.liveNote")}</div>
        )}
      </div>

      <GuideBanner />

      {/* recenter on the active region */}
      <button
        onClick={() => requestFlyTo(city.center, city.zoom)}
        className="glass-panel absolute bottom-3 right-3 z-[500] grid h-9 w-9 place-items-center rounded-xl border border-line text-muted shadow-md hover:text-fg"
        title={t("recenter")}
      >
        <Crosshair className="h-4 w-4" />
      </button>
    </>
  );
}
