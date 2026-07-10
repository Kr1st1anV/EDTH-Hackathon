"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useIsMobile } from "@/lib/useMedia";
import Topbar from "./Topbar";
import AlertBanner from "./AlertBanner";
import MapPanel from "@/components/map/MapPanel";
import MapOverlay from "@/components/map/MapOverlay";
import MobileAppShell from "@/components/mobile/MobileAppShell";
import CommanderLogin from "@/components/mobile/CommanderLogin";

import GovLeft from "@/components/panels/government/GovLeft";
import GovRight from "@/components/panels/government/GovRight";
import CitizenLeft from "@/components/panels/citizen/CitizenLeft";
import CitizenRight from "@/components/panels/citizen/CitizenRight";
import DriverLeft from "@/components/panels/driver/DriverLeft";
import DriverRight from "@/components/panels/driver/DriverRight";

const emptySubscribe = () => () => {};

export default function Cockpit() {
  const role = useAppStore((s) => s.role);
  const commanderAuthed = useAppStore((s) => s.commanderAuthed);
  const setCommanderAuthed = useAppStore((s) => s.setCommanderAuthed);
  const tickBuses = useAppStore((s) => s.tickBuses);
  const setOnline = useAppStore((s) => s.setOnline);
  const isMobile = useIsMobile();

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    const t = setInterval(() => tickBuses(), 2000);
    return () => clearInterval(t);
  }, [tickBuses]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, [setOnline]);

  if (!mounted) {
    return (
      <div className="grid h-full place-items-center bg-bg">
        <div className="flex items-center gap-3 text-muted">
          <span className="h-2.5 w-2.5 rounded-full bg-fg pulse" />
          Initialising BEACON
        </div>
      </div>
    );
  }

  if (isMobile) {
    return <MobileAppShell />;
  }

  const Left =
    role === "government" ? GovLeft : role === "citizen" ? CitizenLeft : DriverLeft;
  const Right =
    role === "government" ? GovRight : role === "citizen" ? CitizenRight : DriverRight;

  const needsLogin = role === "government" && !commanderAuthed;

  return (
    <div className="flex h-full flex-col bg-bg">
      <Topbar onLogout={() => setCommanderAuthed(false)} />
      <AlertBanner />
      {needsLogin && <CommanderLogin />}
      <main className="relative grid min-h-0 flex-1 grid-cols-[minmax(280px,360px)_1fr_minmax(300px,390px)]">
        <aside className="flex min-h-0 flex-col border-r border-line bg-bg">
          <Left />
        </aside>
        <div className="relative min-h-0">
          <MapPanel />
          <MapOverlay />
        </div>
        <aside className="flex min-h-0 flex-col border-l border-line bg-bg">
          <Right />
        </aside>
      </main>
    </div>
  );
}
