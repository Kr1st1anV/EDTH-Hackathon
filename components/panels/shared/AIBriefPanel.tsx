"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useT } from "@/lib/i18n";
import { demandWeightAt } from "@/lib/commandOps";
import { Loader2, Sparkles, CheckCircle2, AlertTriangle } from "lucide-react";

type BriefResult = {
  text: string;
  mock?: boolean;
  accuracy?: "high" | "medium" | "low";
  baseRecommended?: boolean;
};

export default function AIBriefPanel({ audience }: { audience: "citizen" | "command" }) {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const citizens = useAppStore((s) => s.citizens);
  const currentCitizenId = useAppStore((s) => s.currentCitizenId);
  const demand = useAppStore((s) => s.demand);
  const carePoints = useAppStore((s) => s.carePoints);
  const buses = useAppStore((s) => s.buses);
  const blackoutZones = useAppStore((s) => s.blackoutZones);
  const me = citizens.find((c) => c.id === currentCitizenId) ?? citizens[0];

  const [state, setState] = useState<{ loading: boolean; data: BriefResult | null; error: string | null }>({
    loading: false,
    data: null,
    error: null,
  });

  async function load(auto = false) {
    if (state.loading) return;
    setState({ loading: true, data: null, error: null });
    try {
      const body =
        audience === "citizen"
          ? {
              audience: "citizen",
              lang,
              inventory: me.inventory,
              householdSize: me.householdSize,
              safeDays: me.safeDays,
              localDemand: demandWeightAt(me.pos, demand),
              nearestHub: carePoints
                .filter((c) => c.status !== "served")
                .slice(0, 3)
                .map((c) => ({ name: c.name, crew: c.servedBy.length, need: c.needScore })),
            }
          : {
              audience: "command",
              lang,
              openDemand: demand.filter((d) => !d.resolved).length,
              hubs: carePoints.filter((c) => c.status !== "served").length,
              buses: buses.filter((b) => b.status !== "offline").length,
              critZones: blackoutZones.filter((z) => z.severity === "crit").length,
              hotspots: demand
                .filter((d) => !d.resolved)
                .slice(0, 8)
                .map((d) => ({ label: d.label, urgency: d.urgency })),
            };

      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setState({ loading: false, data, error: null });
    } catch (e) {
      if (auto) setState({ loading: false, data: null, error: null });
      else setState({ loading: false, data: null, error: e instanceof Error ? e.message : "Error" });
    }
  }

  useEffect(() => {
    if (audience === "citizen" && (me.safeDays ?? 99) < 3) void load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience, me.id, me.safeDays]);

  const acc = state.data?.accuracy;
  const AccIcon = acc === "high" ? CheckCircle2 : acc === "low" ? AlertTriangle : Sparkles;

  return (
    <div className="surface-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[13px] font-medium text-fg">{t("ai.briefTitle")}</div>
          <div className="mt-0.5 text-[11px] font-light text-dim">{t(audience === "citizen" ? "ai.citizenSub" : "ai.commandSub")}</div>
        </div>
        <button type="button" onClick={() => load(false)} disabled={state.loading} className="text-[11px] text-dim hover:text-fg">
          {state.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("ai.refresh")}
        </button>
      </div>

      {state.data?.text && (
        <div className="mt-3 space-y-2">
          {audience === "command" && acc && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-2 py-0.5 text-muted">
                <AccIcon className="h-3 w-3" /> {t(`ai.acc.${acc}`)}
              </span>
              {state.data.baseRecommended != null && (
                <span className="rounded-md border border-line bg-bg px-2 py-0.5 text-muted">
                  {state.data.baseRecommended ? t("ai.baseYes") : t("ai.baseNo")}
                </span>
              )}
            </div>
          )}
          <p className="whitespace-pre-wrap text-[13px] font-light leading-relaxed text-muted">{state.data.text}</p>
          {state.data.mock && <p className="text-[10px] text-dim">{t("ai.demo")}</p>}
        </div>
      )}
      {state.error && <p className="mt-2 text-xs text-crit">{state.error}</p>}
      {!state.data && !state.loading && !state.error && audience === "command" && (
        <p className="mt-2 text-xs text-dim">{t("ai.commandHint")}</p>
      )}
    </div>
  );
}
