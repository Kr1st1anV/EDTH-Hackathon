"use client";

import { useAppStore } from "@/store/useAppStore";
import { demandWeightAt } from "@/lib/commandOps";
import { useT } from "@/lib/i18n";
import type { BusCompanyOrder } from "@/lib/types";
import { Bus, Package, MapPin, X, Flame, Radio } from "lucide-react";

export default function MapCommandMenu() {
  const t = useT();
  const pos = useAppStore((s) => s.commandMenuPos);
  const demand = useAppStore((s) => s.demand);
  const setCommandMenu = useAppStore((s) => s.setCommandMenu);
  const callBusCompany = useAppStore((s) => s.callBusCompany);
  const placeHub = useAppStore((s) => s.placeHub);
  const toggleLayer = useAppStore((s) => s.toggleLayer);
  const layers = useAppStore((s) => s.layers);

  if (!pos) return null;

  const clickPos = pos;
  const heat = Math.round(demandWeightAt(clickPos, demand));

  function run(purpose: BusCompanyOrder) {
    callBusCompany({ pos: clickPos, purpose, busCount: purpose === "rescue" ? 2 : 1 });
  }

  return (
    <div className="fixed inset-0 z-[560] flex items-end bg-black/35 sm:items-center sm:justify-center">
      <div
        className="w-full max-w-md rounded-t-2xl border border-line bg-bg p-4 shadow-2xl sm:rounded-2xl"
        role="dialog"
        aria-label={t("cmd.menuTitle")}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="text-base font-semibold text-fg">{t("cmd.menuTitle")}</div>
            <div className="mt-0.5 text-xs text-muted">
              {clickPos[0].toFixed(4)}, {clickPos[1].toFixed(4)}
              {heat > 0 && ` · ${t("cmd.heat", { n: heat })}`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCommandMenu(null)}
            className="rounded-lg p-1.5 text-dim hover:bg-elev hover:text-fg"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!layers.heatmap && (
          <button
            type="button"
            onClick={() => toggleLayer("heatmap")}
            className="mb-3 flex w-full items-center gap-2 rounded-xl border border-warn/30 bg-warndim px-3 py-2 text-left text-xs text-warn"
          >
            <Flame className="h-4 w-4 shrink-0" />
            {t("cmd.showHeat")}
          </button>
        )}

        <div className="grid gap-2">
          <ActionBtn
            icon={<Bus className="h-5 w-5" />}
            title={t("cmd.rescue")}
            sub={t("cmd.rescueSub")}
            tone="crit"
            onClick={() => run("rescue")}
          />
          <ActionBtn
            icon={<Package className="h-5 w-5" />}
            title={t("cmd.supplies")}
            sub={t("cmd.suppliesSub")}
            onClick={() => run("supplies")}
          />
          <ActionBtn
            icon={<MapPin className="h-5 w-5" />}
            title={t("cmd.hub")}
            sub={t("cmd.hubSub")}
            onClick={() => {
              placeHub(clickPos);
              setCommandMenu(null);
            }}
          />
          <ActionBtn
            icon={<Radio className="h-5 w-5" />}
            title={t("cmd.patrol")}
            sub={t("cmd.patrolSub")}
            onClick={() => {
              const zone = useAppStore.getState().blackoutZones[0];
              if (zone) useAppStore.getState().startPatrol(zone.id);
              setCommandMenu(null);
            }}
          />
        </div>
      </div>
    </div>
  );
}

function ActionBtn({
  icon,
  title,
  sub,
  tone,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
  tone?: "crit";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors hover:bg-elev ${
        tone === "crit" ? "border-crit/35 bg-critdim/40" : "border-line bg-panel"
      }`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-bg2 text-muted">
        {icon}
      </span>
      <span className="min-w-0">
        <div className="text-sm font-semibold text-fg">{title}</div>
        <div className="text-[11px] leading-snug text-muted">{sub}</div>
      </span>
    </button>
  );
}
