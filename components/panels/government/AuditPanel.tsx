"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { auditSummary } from "@/lib/auditLog";
import { Card, Btn, SectionTitle } from "@/components/ui/primitives";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils";
import { ClipboardList, Download, RefreshCw } from "lucide-react";

export default function AuditPanel() {
  const t = useT();
  const auditLog = useAppStore((s) => s.auditLog);
  const [serverEntries, setServerEntries] = useState<typeof auditLog>([]);
  const [loading, setLoading] = useState(false);

  const combined = [...auditLog, ...serverEntries.filter((s) => !auditLog.some((l) => l.id === s.id))].sort(
    (a, b) => b.ts - a.ts,
  );

  async function syncServer() {
    setLoading(true);
    try {
      const res = await fetch("/api/audit");
      const data = await res.json();
      if (data.entries) setServerEntries(data.entries);
    } finally {
      setLoading(false);
    }
  }

  function exportTxt() {
    const lines = combined.map(
      (e) =>
        `[${new Date(e.ts).toISOString()}] ${e.commanderId} · ${e.decision} · ${auditSummary(e)}${e.overrideReason ? ` — ${e.overrideReason}` : ""}`,
    );
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `beacon-audit-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <Card>
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2 text-muted">
          <ClipboardList className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-fg">{t("audit.title")}</div>
          <div className="text-[11px] text-muted">{t("audit.sub")}</div>
        </div>
      </div>
      <div className="mt-3 flex gap-1.5">
        <Btn className="flex-1 px-2 py-1.5 text-xs" onClick={syncServer} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {t("audit.sync")}
        </Btn>
        <Btn className="flex-1 px-2 py-1.5 text-xs" onClick={exportTxt} disabled={combined.length === 0}>
          <Download className="h-3.5 w-3.5" /> {t("audit.export")}
        </Btn>
      </div>
      <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
        {combined.length === 0 && (
          <div className="rounded-lg border border-dashed border-line py-3 text-center text-[11px] text-dim">
            {t("audit.empty")}
          </div>
        )}
        {combined.slice(0, 20).map((e) => (
          <div key={e.id} className="rounded-lg border border-line bg-bg px-2.5 py-1.5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-medium text-fg">{auditSummary(e)}</span>
              <span className="tabular shrink-0 text-[10px] text-dim">{timeAgo(e.ts)}</span>
            </div>
            <div className="mt-0.5 text-[10px] text-muted">
              {e.commanderId} · {e.decision}
              {e.overrideReason ? ` · ${e.overrideReason}` : ""}
            </div>
            {e.dataSnapshot.proposalReason && (
              <div className="mt-1 text-[10px] leading-relaxed text-dim">{String(e.dataSnapshot.proposalReason)}</div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
