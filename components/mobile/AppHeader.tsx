"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { Role } from "@/lib/types";
import { Radio, User, Bus, Wifi, WifiOff, Shield } from "lucide-react";
import CommanderMobileNotice from "./CommanderMobileNotice";
import ThemeToggle from "@/components/ui/ThemeToggle";

const APP_ROLES: { id: Role; key: string; icon: typeof User }[] = [
  { id: "citizen", key: "role.citizen", icon: User },
  { id: "driver", key: "role.driver", icon: Bus },
];

export default function AppHeader() {
  const t = useT();
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const online = useAppStore((s) => s.online);
  const [showCommand, setShowCommand] = useState(false);

  return (
    <>
      <header className="app-header">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-full beacon-mark">
            <Radio className="h-4 w-4 text-accentfg" strokeWidth={2.2} />
          </div>
          <span className="text-base font-semibold tracking-tight text-fg">BEACON</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full bg-elev p-0.5">
            {APP_ROLES.map((r) => {
              const Icon = r.icon;
              const active = role === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRole(r.id)}
                  className={cn(
                    "flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium",
                    active ? "bg-accent text-accentfg" : "text-muted",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t(r.key)}
                </button>
              );
            })}
          </div>
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setShowCommand(true)}
            className="grid h-8 w-8 place-items-center rounded-full text-muted"
            title={t("app.commandAccess")}
          >
            <Shield className="h-4 w-4" />
          </button>
          {online ? (
            <Wifi className="h-4 w-4 text-dim" />
          ) : (
            <WifiOff className="h-4 w-4 text-crit" />
          )}
        </div>
      </header>
      {showCommand && <CommanderMobileNotice onClose={() => setShowCommand(false)} />}
    </>
  );
}
