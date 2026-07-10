"use client";

import { useState, useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";
import MapPanel from "@/components/map/MapPanel";
import MapOverlay from "@/components/map/MapOverlay";
import AppHeader from "./AppHeader";
import AppTabBar, { type AppTab } from "./AppTabBar";
import CitizenMobileHome from "./CitizenMobileHome";
import DriverMobileHome from "./DriverMobileHome";

export default function MobileAppShell() {
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const [tab, setTab] = useState<AppTab>("map");

  useEffect(() => {
    if (role === "government") setRole("citizen");
  }, [role, setRole]);

  useEffect(() => {
    setTab("map");
  }, [role]);

  const viewRole = role === "driver" ? "driver" : "citizen";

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
        {viewRole === "driver" ? (
          <DriverMobileHome section={tab === "controls" ? "controls" : "mission"} />
        ) : (
          <CitizenMobileHome
            section={tab === "near" ? "near" : "help"}
            onShowMap={() => setTab("map")}
          />
        )}
      </main>
      <AppTabBar active={tab} onChange={setTab} />
    </div>
  );
}
