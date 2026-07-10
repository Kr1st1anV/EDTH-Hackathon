"use client";

import { Map, HandHelping, MapPin, Navigation, SlidersHorizontal } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

export type CitizenTab = "map" | "help" | "near";
export type DriverTab = "map" | "mission" | "controls";
export type AppTab = CitizenTab | DriverTab;

type TabDef = { id: AppTab; key: string; icon: typeof Map };

const CITIZEN_TABS: TabDef[] = [
  { id: "map", key: "app.home", icon: Map },
  { id: "help", key: "mob.help", icon: HandHelping },
  { id: "near", key: "mob.near", icon: MapPin },
];

const DRIVER_TABS: TabDef[] = [
  { id: "map", key: "app.home", icon: Map },
  { id: "mission", key: "mob.mission", icon: Navigation },
  { id: "controls", key: "mob.controls", icon: SlidersHorizontal },
];

export default function AppTabBar({
  active,
  onChange,
}: {
  active: AppTab;
  onChange: (t: AppTab) => void;
}) {
  const t = useT();
  const role = useAppStore((s) => s.role);
  const tabs = role === "driver" ? DRIVER_TABS : CITIZEN_TABS;

  return (
    <nav className="app-tabbar" aria-label="App navigation">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const on = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn("app-tab", on && "app-tab-on")}
          >
            <Icon className="h-5 w-5" strokeWidth={on ? 2.4 : 2} />
            <span>{t(tab.key)}</span>
          </button>
        );
      })}
    </nav>
  );
}
