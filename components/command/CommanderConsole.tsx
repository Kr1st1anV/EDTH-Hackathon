"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, LogOut, Radio, Wifi, WifiOff } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { LANGS, useT } from "@/lib/i18n";
import AlertBanner from "@/components/shell/AlertBanner";
import MapPanel from "@/components/map/MapPanel";
import MapOverlay from "@/components/map/MapOverlay";
import MapCommandMenu from "@/components/map/MapCommandMenu";
import GovLeft from "@/components/panels/government/GovLeft";
import GovRight from "@/components/panels/government/GovRight";
import { Btn } from "@/components/ui/primitives";

export default function CommanderConsole() {
  const t = useT();
  const online = useAppStore((s) => s.online);
  const city = useAppStore((s) => s.city);
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);
  const session = useAppStore((s) => s.commanderSession);
  const logoutCommander = useAppStore((s) => s.logoutCommander);
  const resetAll = useAppStore((s) => s.resetAll);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

  useEffect(() => {
    const tmr = setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    return () => clearTimeout(tmr);
  }, [leftOpen, rightOpen]);

  const cols = `${leftOpen ? "300px" : "0px"} 1fr ${rightOpen ? "340px" : "0px"}`;

  return (
    <div className="cmd-shell">
      <header className="cmd-header no-print">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-[var(--radius-sm)] bg-beacondim text-beacon">
            <Radio className="h-5 w-5" strokeWidth={2} />
          </div>
          <div>
            <div className="text-[15px] font-semibold text-fg">BEACON · {t("role.command")}</div>
            <div className="text-[12px] text-muted">{city.name} · {session?.name}</div>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${online ? "bg-okdim text-ok" : "bg-warndim text-warn"}`}>
            {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {online ? t("online") : t("offline")}
          </span>

          <select
            className="select-light px-2 py-1.5 text-xs"
            value={lang}
            onChange={(e) => setLang(e.target.value as typeof lang)}
          >
            {LANGS.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>

          <Btn variant="ghost" className="text-xs" onClick={() => resetAll()}>{t("topbar.reset")}</Btn>

          <Btn variant="default" className="text-xs" onClick={() => logoutCommander()}>
            <LogOut className="h-3.5 w-3.5" /> {t("auth.logout")}
          </Btn>
        </div>
      </header>

      <div className="px-4 pt-3 no-print">
        <AlertBanner />
      </div>

      <main className="cmd-main min-h-0 flex-1" style={{ "--cmd-cols": cols } as React.CSSProperties}>
        <aside className={`cmd-panel hidden min-h-0 lg:block ${!leftOpen ? "overflow-hidden" : ""}`}>
          {leftOpen && (
            <div className="panel-inner flex h-full min-h-0 flex-col overflow-hidden">
              <GovLeft />
            </div>
          )}
        </aside>

        <div className="cmd-map relative min-h-0">
          <MapPanel />
          <MapOverlay />
          <MapCommandMenu />
          <button
            type="button"
            onClick={() => setLeftOpen((o) => !o)}
            className="panel-fold absolute left-0 top-1/2 z-[520] hidden h-8 w-5 -translate-y-1/2 items-center justify-center rounded-r-lg lg:flex"
          >
            {leftOpen ? <ChevronLeft className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((o) => !o)}
            className="panel-fold absolute right-0 top-1/2 z-[520] hidden h-8 w-5 -translate-y-1/2 items-center justify-center rounded-l-lg lg:flex"
          >
            {rightOpen ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
          </button>
        </div>

        <aside className={`cmd-panel cmd-panel-right hidden min-h-0 lg:block ${!rightOpen ? "overflow-hidden" : ""}`}>
          {rightOpen && (
            <div className="panel-inner flex h-full min-h-0 flex-col overflow-hidden">
              <GovRight />
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
