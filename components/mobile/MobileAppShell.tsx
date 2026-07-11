"use client";

import { useState } from "react";
import MapPanel from "@/components/map/MapPanel";
import MapOverlay from "@/components/map/MapOverlay";
import AppHeader from "./AppHeader";
import AppTabBar, { type CitizenTab } from "./AppTabBar";
import CitizenMobileHome from "./CitizenMobileHome";

export default function MobileAppShell() {
  const [tab, setTab] = useState<CitizenTab>("map");

  if (tab === "map") {
    return (
      <div className="app-shell">
        <div className="relative min-h-0 flex-1">
          <MapPanel />
          <MapOverlay />
        </div>
        <AppTabBar active={tab} onChange={setTab} />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <AppHeader />
      <main className="app-scroll flex-1 overflow-y-auto overscroll-contain">
        <CitizenMobileHome section={tab === "near" ? "near" : "help"} onShowMap={() => setTab("map")} />
      </main>
      <AppTabBar active={tab} onChange={setTab} />
    </div>
  );
}
