"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import { useT, LANGS } from "@/lib/i18n";
import type { Role, Lang } from "@/lib/types";
import { Radio, Shield, User, Bus, Wifi, WifiOff, RotateCcw, Globe, LogOut } from "lucide-react";
import ThemeToggle from "@/components/ui/ThemeToggle";

const ROLES: { id: Role; key: string; icon: typeof Shield }[] = [
  { id: "government", key: "role.command", icon: Shield },
  { id: "citizen", key: "role.citizen", icon: User },
  { id: "driver", key: "role.driver", icon: Bus },
];

function Clock() {
  const [now, setNow] = useState<string>("");
  useEffect(() => {
    const f = () =>
      setNow(
        new Date().toLocaleTimeString("de-DE", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    f();
    const t = setInterval(f, 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="tabular text-fg">{now}</span>;
}

export default function Topbar({ onLogout }: { onLogout?: () => void }) {
  const t = useT();
  const role = useAppStore((s) => s.role);
  const commanderAuthed = useAppStore((s) => s.commanderAuthed);
  const setRole = useAppStore((s) => s.setRole);
  const online = useAppStore((s) => s.online);
  const setOnline = useAppStore((s) => s.setOnline);
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);
  const resetAll = useAppStore((s) => s.resetAll);
  const city = useAppStore((s) => s.city);
  const crit = useAppStore((s) => s.blackoutZones.filter((z) => z.severity === "crit").length);

  return (
    <header className="glass-panel flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line px-4">
      <div className="flex items-center gap-3">
        <div className="grid h-8 w-8 place-items-center rounded-lg beacon-mark">
          <Radio className="h-4 w-4 text-accentfg" strokeWidth={2.2} />
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-fg">
            BEACON
            <span className="rounded border border-line px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-dim">
              Command Center
            </span>
          </div>
          <div className="text-[10px] text-dim">
            {city.name} · {t("topbar.blackout", { n: crit })}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 rounded-xl border border-line bg-bg2 p-1">
        {ROLES.map((r) => {
          const Icon = r.icon;
          const active = role === r.id;
          const locked = r.id === "government" && !commanderAuthed && !active;
          return (
            <button
              key={r.id}
              onClick={() => setRole(r.id)}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                active ? "bg-accent text-accentfg" : "text-muted hover:bg-elev hover:text-fg",
                locked && "opacity-60",
              )}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={2.2} />
              {t(r.key)}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2.5 text-xs">
        <label className="flex items-center gap-1 rounded-lg border border-line bg-bg px-1.5 py-1 text-muted">
          <Globe className="h-3.5 w-3.5 text-dim" />
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as Lang)}
            className="bg-transparent text-xs font-medium text-fg outline-none"
          >
            {LANGS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>

        <ThemeToggle />

        <button
          onClick={() => setOnline(!online)}
          title="Toggle connectivity (demo)"
          className={cn(
            "flex items-center gap-1.5 rounded-lg border px-2 py-1 font-medium transition-colors",
            online ? "border-line bg-bg text-muted" : "border-crit/30 bg-critdim text-crit",
          )}
        >
          {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {online ? t("online") : t("offline")}
        </button>

        {commanderAuthed && role === "government" && onLogout && (
          <button
            onClick={onLogout}
            title={t("login.logout")}
            className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-muted hover:bg-elev hover:text-fg"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("login.logout")}
          </button>
        )}

        <button
          onClick={resetAll}
          title={t("topbar.reset")}
          className="grid h-7 w-7 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-elev hover:text-fg"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <div className="flex items-center gap-1.5 text-muted">
          <Clock />
        </div>
      </div>
    </header>
  );
}
