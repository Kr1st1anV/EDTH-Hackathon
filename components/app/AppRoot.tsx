"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useIsMobile } from "@/lib/useMedia";
import IngestBridge from "@/components/shell/IngestBridge";
import CoordinatorBridge from "@/components/shell/CoordinatorBridge";
import NinaBridge from "@/components/shell/NinaBridge";
import OfflinePackAutoSync from "@/components/shell/OfflinePackAutoSync";
import CitizenApp from "@/components/citizen/CitizenApp";
import CommanderLogin from "@/components/command/CommanderLogin";
import CommanderConsole from "@/components/command/CommanderConsole";

const emptySubscribe = () => () => {};

export default function AppRoot() {
  const isMobile = useIsMobile();
  const commanderSession = useAppStore((s) => s.commanderSession);
  const setRole = useAppStore((s) => s.setRole);
  const tickBuses = useAppStore((s) => s.tickBuses);
  const tickScenarios = useAppStore((s) => s.tickScenarios);
  const setOnline = useAppStore((s) => s.setOnline);
  const simSpeed = useAppStore((s) => s.simSpeed);
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    if (isMobile) setRole("citizen");
  }, [isMobile, setRole]);

  useEffect(() => {
    const t = setInterval(() => {
      tickBuses();
      tickScenarios();
    }, Math.max(200, Math.round(2000 / simSpeed)));
    return () => clearInterval(t);
  }, [tickBuses, tickScenarios, simSpeed]);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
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
        <span className="text-sm text-muted">Loading BEACON…</span>
      </div>
    );
  }

  const bridges = (
    <>
      <IngestBridge />
      <CoordinatorBridge />
      <NinaBridge />
    </>
  );

  if (isMobile) {
    return (
      <>
        {bridges}
        <OfflinePackAutoSync />
        <CitizenApp />
      </>
    );
  }

  if (!commanderSession) {
    return (
      <>
        {bridges}
        <CommanderLogin />
      </>
    );
  }

  return (
    <>
      {bridges}
      <CommanderConsole />
    </>
  );
}
