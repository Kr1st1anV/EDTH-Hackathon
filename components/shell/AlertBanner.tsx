"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import type { Status } from "@/lib/types";
import { AlertTriangle, X } from "lucide-react";
import { timeAgo } from "@/lib/utils";

const TONE: Record<Status, { wrap: string; title: string; icon: string }> = {
  crit: { wrap: "border-crit/30 bg-critdim", title: "text-crit", icon: "text-crit" },
  warn: { wrap: "border-warn/30 bg-warndim", title: "text-warn", icon: "text-warn" },
  ok: { wrap: "border-line bg-bg2", title: "text-fg", icon: "text-muted" },
  info: { wrap: "border-line bg-bg2", title: "text-fg", icon: "text-muted" },
};

export default function AlertBanner() {
  const role = useAppStore((s) => s.role);
  const alerts = useAppStore((s) => s.alerts);
  const [dismissed, setDismissed] = useState<string | null>(null);

  const visible = alerts.filter(
    (a) => a.audience === "all" || a.audience.includes(role),
  );
  const top = visible.find((a) => a.severity === "crit") ?? visible[0];
  if (!top || top.id === dismissed) return null;

  const tone = TONE[top.severity];
  const isCitizen = role === "citizen";

  return (
    <div
      className={`flex items-center gap-3 border-b px-4 text-sm ${tone.wrap} ${
        isCitizen ? "citizen-alert py-3" : "py-2"
      }`}
    >
      <AlertTriangle
        className={`shrink-0 ${tone.icon} ${isCitizen ? "h-6 w-6" : "h-4 w-4"}`}
        strokeWidth={2.2}
      />
      <div className="min-w-0 flex-1">
        {isCitizen ? (
          <>
            <div className={`text-base font-bold ${tone.title}`}>{top.title}</div>
            <div className="mt-0.5 text-sm leading-snug text-fg">{top.message}</div>
          </>
        ) : (
          <>
            <span className={`font-semibold ${tone.title}`}>{top.title}</span>
            <span className="ml-2 truncate text-muted">{top.message}</span>
          </>
        )}
      </div>
      {!isCitizen && (
        <span className="hidden shrink-0 text-[11px] text-dim sm:block">
          {top.zone} · {timeAgo(top.createdAt)}
        </span>
      )}
      <button
        type="button"
        onClick={() => setDismissed(top.id)}
        className={`rounded text-dim hover:bg-elev hover:text-fg ${isCitizen ? "p-2" : "p-1"}`}
      >
        <X className={isCitizen ? "h-5 w-5" : "h-3.5 w-3.5"} />
      </button>
    </div>
  );
}
