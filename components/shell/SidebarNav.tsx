"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import { useT, LANGS } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import { Map, Shield, User, Inbox, Activity, Settings, Wifi, WifiOff, RotateCcw } from "lucide-react";

export type NavId = "map" | "command" | "citizen" | "inbox" | "activity";

export default function SidebarNav({
  activeNav,
  onNav,
  onTogglePanels,
}: {
  activeNav: NavId;
  onNav: (id: NavId) => void;
  onTogglePanels: (side: "left" | "right" | "both", open?: boolean) => void;
}) {
  const t = useT();
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const online = useAppStore((s) => s.online);
  const setOnline = useAppStore((s) => s.setOnline);
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);
  const resetAll = useAppStore((s) => s.resetAll);
  const inbox = useAppStore((s) => s.inbox);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const openInbox = inbox.filter((r) => !r.caseId).length;

  const items: { id: NavId; icon: typeof Map }[] = [
    { id: "map", icon: Map },
    { id: "command", icon: Shield },
    { id: "citizen", icon: User },
    { id: "inbox", icon: Inbox },
    { id: "activity", icon: Activity },
  ];

  function handleNav(id: NavId) {
    onNav(id);
    if (id === "map") onTogglePanels("both", true);
    else if (id === "command" || id === "inbox" || id === "activity") {
      setRole("government");
      onTogglePanels("left", true);
    } else if (id === "citizen") {
      setRole("citizen");
      onTogglePanels("left", true);
    }
  }

  const initial = role === "government" ? "C" : "B";

  return (
    <nav className="nav-rail" aria-label="Main navigation">
      <div className="nav-avatar">{initial}</div>
      {items.map(({ id, icon: Icon }) => {
        const active =
          activeNav === id ||
          (id === "command" && role === "government" && activeNav !== "citizen") ||
          (id === "citizen" && role === "citizen");
        return (
          <button key={id} type="button" onClick={() => handleNav(id)} className={cn("nav-rail-btn", active && "nav-rail-btn-active")}>
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>
        );
      })}
      <div className="relative mt-auto">
        <button type="button" onClick={() => setSettingsOpen((o) => !o)} className={cn("nav-rail-btn", settingsOpen && "nav-rail-btn-active")}>
          <Settings className="h-[18px] w-[18px]" strokeWidth={1.5} />
        </button>
        {settingsOpen && (
          <div className="absolute bottom-0 left-[calc(100%+12px)] z-[600] w-44 map-float p-3">
            <button type="button" onClick={() => setOnline(!online)} className="pill-btn mb-2 w-full py-2 text-[11px]">
              {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {online ? t("online") : t("offline")}
            </button>
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="select-dark mb-2 w-full px-3 py-2 text-xs outline-none">
              {LANGS.map((l) => (<option key={l.id} value={l.id}>{l.label}</option>))}
            </select>
            <button type="button" onClick={resetAll} className="flex w-full items-center justify-center gap-1.5 py-2 text-[11px] text-dim hover:text-fg">
              <RotateCcw className="h-3 w-3" /> {t("topbar.reset")}
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
