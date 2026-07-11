"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { X } from "lucide-react";
import { timeAgo } from "@/lib/utils";

export default function AlertBanner() {
  const role = useAppStore((s) => s.role);
  const alerts = useAppStore((s) => s.alerts);
  const [dismissed, setDismissed] = useState<string | null>(null);

  const visible = alerts.filter((a) => a.audience === "all" || a.audience.includes(role));
  const top = visible.find((a) => a.severity === "crit") ?? visible[0];
  if (!top || top.id === dismissed) return null;

  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-line bg-warndim px-4 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <span className="font-medium">{top.title}</span>
        <span className="ml-2 truncate font-light text-muted">{top.message}</span>
      </div>
      <span className="hidden shrink-0 text-[10px] text-dim sm:block">{timeAgo(top.createdAt)}</span>
      <button onClick={() => setDismissed(top.id)} className="text-dim hover:text-fg">
        <X className="h-4 w-4" strokeWidth={1.5} />
      </button>
    </div>
  );
}
