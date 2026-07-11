"use client";

import { useState } from "react";
import { Map, HeartHandshake, Bell, Settings, Radio } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import MapPanel from "@/components/map/MapPanel";
import MapOverlay from "@/components/map/MapOverlay";
import CitizenHelpTab from "./CitizenHelpTab";
import CitizenAlertsTab from "./CitizenAlertsTab";
import CitizenSettingsTab from "./CitizenSettingsTab";
import LanguageBar from "./LanguageBar";

export type CitizenTab = "help" | "map" | "alerts" | "settings";

const TABS: { id: CitizenTab; icon: typeof Map; labelKey: string }[] = [
  { id: "help", icon: HeartHandshake, labelKey: "app.tab.help" },
  { id: "map", icon: Map, labelKey: "app.tab.map" },
  { id: "alerts", icon: Bell, labelKey: "app.tab.alerts" },
  { id: "settings", icon: Settings, labelKey: "app.tab.settings" },
];

export default function CitizenApp() {
  const t = useT();
  const online = useAppStore((s) => s.online);
  const city = useAppStore((s) => s.city);
  const [tab, setTab] = useState<CitizenTab>("help");

  return (
    <div className="app-shell citizen-stress">
      <div className="shrink-0 border-b border-line bg-panel px-5 py-2">
        <div className="flex items-center justify-between gap-3">
          <LanguageBar />
          {tab === "map" && (
            <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium", online ? "bg-okdim text-ok" : "bg-warndim text-warn")}>
              {online ? t("online") : t("offline")}
            </span>
          )}
        </div>
      </div>

      {tab !== "map" && (
        <header className="app-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] bg-beacondim text-beacon">
              <Radio className="h-4 w-4" strokeWidth={2} />
            </div>
            <div>
              <div className="text-[15px] font-semibold tracking-tight text-fg">BEACON</div>
              <div className="text-[11px] text-muted">{city.name}</div>
            </div>
          </div>
          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", online ? "bg-okdim text-ok" : "bg-warndim text-warn")}>
            {online ? t("online") : t("offline")}
          </span>
        </header>
      )}

      {tab === "map" ? (
        <div className="relative min-h-0 flex-1">
          <MapPanel />
          <MapOverlay />
        </div>
      ) : (
        <main className="app-scroll flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          {tab === "help" && <CitizenHelpTab onShowMap={() => setTab("map")} />}
          {tab === "alerts" && <CitizenAlertsTab />}
          {tab === "settings" && <CitizenSettingsTab />}
        </main>
      )}

      <nav className="app-tabbar">
        <div className="grid grid-cols-4 gap-1">
          {TABS.map(({ id, icon: Icon, labelKey }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn("app-tab flex flex-col items-center justify-center gap-1 px-1", tab === id && "app-tab-on")}
            >
              <Icon className="h-5 w-5" strokeWidth={tab === id ? 2 : 1.5} />
              <span>{t(labelKey)}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
