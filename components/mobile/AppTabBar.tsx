"use client";

import { Map, HandHelping, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

export type CitizenTab = "map" | "help" | "near";

const TABS = [
  { id: "map" as const, key: "app.home", icon: Map },
  { id: "help" as const, key: "mob.help", icon: HandHelping },
  { id: "near" as const, key: "mob.near", icon: MapPin },
];

export default function AppTabBar({
  active,
  onChange,
}: {
  active: CitizenTab;
  onChange: (t: CitizenTab) => void;
}) {
  const t = useT();

  return (
    <nav className="app-tabbar" aria-label="Navigation">
      {TABS.map((tab) => {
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
