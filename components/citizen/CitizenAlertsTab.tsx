"use client";

import { useAppStore } from "@/store/useAppStore";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils";
import AIBriefPanel from "@/components/panels/shared/AIBriefPanel";
import { StatusDot } from "@/components/ui/primitives";
import type { Status } from "@/lib/types";

export default function CitizenAlertsTab() {
  const t = useT();
  const alerts = useAppStore((s) => s.alerts);

  const visible = alerts.filter((a) => a.audience === "all" || a.audience.includes("citizen"));

  return (
    <div className="fade-up space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-fg">{t("app.tab.alerts")}</h2>
        <p className="mt-1 text-sm text-muted">{t("app.citizen.alertsHint")}</p>
      </div>

      <AIBriefPanel audience="citizen" />

      {visible.length === 0 ? (
        <div className="surface-card py-10 text-center text-sm text-muted">{t("case.noAlerts")}</div>
      ) : (
        <div className="space-y-3">
          {visible.map((a) => {
            const st: Status = a.severity === "crit" ? "crit" : a.severity === "warn" ? "warn" : "info";
            return (
              <article key={a.id} className="surface-card p-4">
                <div className="flex items-start gap-3">
                  <StatusDot status={st} pulse={st === "crit"} />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-fg">{a.title}</div>
                    {a.message && <p className="mt-1 text-sm text-muted">{a.message}</p>}
                    <div className="mt-2 text-[11px] text-dim">{timeAgo(a.createdAt)}</div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
