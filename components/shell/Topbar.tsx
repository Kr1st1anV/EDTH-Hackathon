"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import { useT, LANGS } from "@/lib/i18n";
import type { Role, Lang } from "@/lib/types";
import { Shield, User, Wifi, WifiOff, RotateCcw, Globe } from "lucide-react";

const ROLES: { id: Role; key: string; icon: typeof Shield }[] = [
  { id: "government", key: "role.command", icon: Shield },
  { id: "citizen", key: "role.citizen", icon: User },
];

function Clock() {
  const [now, setNow] = useState<string>("");
  useEffect(() => {
    const f = () =>
      setNow(
        new Date().toLocaleTimeString("de-DE", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    f();
    const t = setInterval(f, 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="tabular text-[13px] font-medium text-muted">{now}</span>;
}

export default function Topbar() {
  const t = useT();
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const online = useAppStore((s) => s.online);
  const setOnline = useAppStore((s) => s.setOnline);
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);
  const resetAll = useAppStore((s) => s.resetAll);
  const city = useAppStore((s) => s.city);
  const crit = useAppStore((s) => s.blackoutZones.filter((z) => z.severity === "crit").length);

  return (
    <header className="glass-bar flex h-[52px] shrink-0 items-center justify-between px-5">
      <div className="flex items-center gap-3">
        <div className="relative grid h-8 w-8 place-items-center">
          <span className="absolute inset-0 rounded-full bg-ok/15" />
          <span className="relative h-2.5 w-2.5 rounded-full bg-ok" />
        </div>
        <div className="leading-none">
          <div className="text-[15px] font-semibold tracking-tight text-fg">BEACON</div>
          <div className="mt-0.5 text-[11px] text-dim">
            {city.name}
            {crit > 0 && (
              <span className="ml-1.5 text-crit">· {t("topbar.blackout", { n: crit })}</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-0.5 rounded-2xl bg-elev/80 p-1">
        {ROLES.map((r) => {
          const Icon = r.icon;
          const active = role === r.id;
          return (
            <button
              key={r.id}
              onClick={() => setRole(r.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-[12px] font-medium transition-all duration-150",
                active ? "bg-panel text-fg shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={2} />
              {t(r.key)}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 text-xs">
        <label className="flex items-center gap-1 rounded-xl bg-elev/60 px-2 py-1.5 text-muted">
          <Globe className="h-3.5 w-3.5 text-dim" />
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as Lang)}
            className="bg-transparent text-[12px] font-medium text-fg outline-none"
          >
            {LANGS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>

        <button
          onClick={() => setOnline(!online)}
          title="Toggle connectivity (demo)"
          className={cn(
            "flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium transition-colors",
            online ? "text-muted hover:bg-elev" : "bg-critdim text-crit",
          )}
        >
          {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {online ? t("online") : t("offline")}
        </button>

        <button
          onClick={resetAll}
          title={t("topbar.reset")}
          className="grid h-8 w-8 place-items-center rounded-xl text-dim transition-colors hover:bg-elev hover:text-fg"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <div className="hidden sm:block">
          <Clock />
        </div>
      </div>
    </header>
  );
}
