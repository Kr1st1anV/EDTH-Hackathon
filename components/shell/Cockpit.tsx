"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { useIsMobile } from "@/lib/useMedia";
import AlertBanner from "./AlertBanner";
import IngestBridge from "./IngestBridge";
import CoordinatorBridge from "./CoordinatorBridge";
import NinaBridge from "./NinaBridge";
import SidebarNav, { type NavId } from "./SidebarNav";
import MapPanel from "@/components/map/MapPanel";
import MapOverlay from "@/components/map/MapOverlay";
import MapCommandMenu from "@/components/map/MapCommandMenu";
import MobileAppShell from "@/components/mobile/MobileAppShell";
import GovLeft from "@/components/panels/government/GovLeft";
import GovRight from "@/components/panels/government/GovRight";
import CitizenLeft from "@/components/panels/citizen/CitizenLeft";
import CitizenRight from "@/components/panels/citizen/CitizenRight";

const emptySubscribe = () => () => {};

export default function Cockpit() {
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const isMobile = useIsMobile();
  const tickBuses = useAppStore((s) => s.tickBuses);
  const tickScenarios = useAppStore((s) => s.tickScenarios);
  const setOnline = useAppStore((s) => s.setOnline);
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [activeNav, setActiveNav] = useState<NavId>("map");

  useEffect(() => {
    const t = setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    return () => clearTimeout(t);
  }, [leftOpen, rightOpen]);

  const simSpeed = useAppStore((s) => s.simSpeed);
  useEffect(() => {
    const t = setInterval(() => { tickBuses(); tickScenarios(); }, Math.max(200, Math.round(2000 / simSpeed)));
    return () => clearInterval(t);
  }, [tickBuses, tickScenarios, simSpeed]);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, [setOnline]);

  useEffect(() => {
    if (isMobile && role === "government") setRole("citizen");
  }, [isMobile, role, setRole]);

  function togglePanels(side: "left" | "right" | "both", open?: boolean) {
    if (side === "both") { setLeftOpen(open ?? true); setRightOpen(open ?? true); }
    else if (side === "left") setLeftOpen(open ?? true);
    else setRightOpen(open ?? true);
  }

  if (!mounted) {
    return (
      <div className="grid h-full place-items-center bg-bg">
        <span className="text-[13px] font-light text-dim">Initialising</span>
      </div>
    );
  }

  if (isMobile) {
    return (<><IngestBridge /><CoordinatorBridge /><NinaBridge /><MobileAppShell /></>);
  }

  const Left = role === "government" ? GovLeft : CitizenLeft;
  const Right = role === "government" ? GovRight : CitizenRight;

  return (
    <div className="flex h-full bg-bg">
      <IngestBridge />
      <CoordinatorBridge />
      <NinaBridge />
      <SidebarNav activeNav={activeNav} onNav={setActiveNav} onTogglePanels={togglePanels} />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <AlertBanner />
        <main
          className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[var(--cols)]"
          style={{ "--cols": `${leftOpen ? "300px" : "0px"} 1fr ${rightOpen ? "320px" : "0px"}` } as React.CSSProperties}
        >
          <aside className="hidden min-h-0 overflow-hidden lg:block">
            {leftOpen && <div className="panel-inner flex h-full min-h-0 flex-col overflow-hidden"><Left /></div>}
          </aside>

          <div className="relative min-h-0 border-x border-line">
            <MapPanel />
            <MapOverlay />
            <MapCommandMenu />
            <button onClick={() => setLeftOpen((o) => !o)} className="panel-fold absolute left-0 top-1/2 z-[520] hidden h-8 w-5 -translate-y-1/2 items-center justify-center rounded-r-lg lg:flex">
              {leftOpen ? <ChevronLeft className="h-3 w-3" strokeWidth={1.5} /> : <ChevronRight className="h-3 w-3" strokeWidth={1.5} />}
            </button>
            <button onClick={() => setRightOpen((o) => !o)} className="panel-fold absolute right-0 top-1/2 z-[520] hidden h-8 w-5 -translate-y-1/2 items-center justify-center rounded-l-lg lg:flex">
              {rightOpen ? <ChevronRight className="h-3 w-3" strokeWidth={1.5} /> : <ChevronLeft className="h-3 w-3" strokeWidth={1.5} />}
            </button>
          </div>

          <aside className="hidden min-h-0 overflow-hidden lg:block">
            {rightOpen && <div className="panel-inner flex h-full min-h-0 flex-col overflow-hidden border-r-0 border-l border-line"><Right /></div>}
          </aside>
        </main>
      </div>
    </div>
  );
}
