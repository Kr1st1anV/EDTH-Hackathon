"use client";

import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "@/lib/status";
import type { Status } from "@/lib/types";
import type { ReactNode } from "react";

const STATUS_COLOR: Record<Status, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  crit: "bg-crit",
  info: "bg-info",
};

const STATUS_SHAPE: Record<Status, string> = {
  ok: "status-shape-ok",
  warn: "status-shape-warn",
  crit: "status-shape-crit",
  info: "status-shape-info",
};

export function StatusDot({ status, pulse }: { status: Status; pulse?: boolean }) {
  return (
    <span className="relative inline-flex h-2.5 w-2.5 items-center justify-center">
      {pulse && status === "crit" && (
        <span className={cn("absolute inline-flex h-full w-full animate-ping opacity-40", STATUS_COLOR[status], STATUS_SHAPE[status])} />
      )}
      <span className={cn("relative inline-flex h-2.5 w-2.5", STATUS_COLOR[status], STATUS_SHAPE[status])} aria-hidden />
    </span>
  );
}

export function Pill({ status, children, className }: { status: Status; children: ReactNode; className?: string }) {
  const bg = status === "ok" ? "bg-okdim text-ok" : status === "warn" ? "bg-warndim text-warn" : status === "crit" ? "bg-critdim text-crit" : "bg-infodim text-info";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium", bg, className)}>
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: Status }) {
  return (<Pill status={status}><StatusDot status={status} />{STATUS_LABEL[status]}</Pill>);
}

export function Meter({ value, max = 100, status, label, right }: { value: number; max?: number; status: Status; label?: string; right?: ReactNode }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const bar = status === "ok" ? "bg-ok" : status === "warn" ? "bg-warn" : status === "crit" ? "bg-crit" : "bg-info";
  return (
    <div className="space-y-2">
      {(label || right) && (
        <div className="flex items-center justify-between text-[11px] text-dim">
          <span>{label}</span>
          <span className="tabular text-muted">{right}</span>
        </div>
      )}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-elev">
        <div className={cn("h-full rounded-full transition-all duration-700", bar)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Card({ children, className, onClick, active }: { children: ReactNode; className?: string; onClick?: () => void; active?: boolean }) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "surface-card p-4 transition-all",
        onClick && "cursor-pointer hover:border-line2 hover:shadow-md",
        active && "border-beacon ring-2 ring-beacondim",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1">
      <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted">{children}</h3>
      {right}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode; status?: Status; icon?: ReactNode }) {
  return (
    <div className="surface-card flex flex-col p-4">
      <div className="text-[11px] font-medium uppercase tracking-wide text-dim">{label}</div>
      <div className="tabular mt-2 text-[26px] font-semibold leading-none text-fg">{value}</div>
      {sub && <div className="mt-2 text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

export function Btn({ children, onClick, variant = "default", className, disabled, type }: {
  children: ReactNode; onClick?: () => void; variant?: "default" | "primary" | "ghost" | "status"; status?: Status; className?: string; disabled?: boolean; type?: "button" | "submit";
}) {
  const base = "inline-flex items-center justify-center gap-2 rounded-[var(--radius-sm)] px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none";
  const styles =
    variant === "primary" ? "pill-btn-fill"
    : variant === "ghost" ? "text-muted hover:text-fg hover:bg-panel2 bg-transparent border-none"
    : "pill-btn";
  return (
    <button type={type ?? "button"} onClick={onClick} disabled={disabled} className={cn(base, styles, className)}>
      {children}
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-12 text-center text-[14px] text-muted">{children}</div>;
}
