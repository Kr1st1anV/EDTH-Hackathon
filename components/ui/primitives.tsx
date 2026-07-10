"use client";

import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "@/lib/status";
import type { Status } from "@/lib/types";
import type { ReactNode } from "react";

/* Semantic color discipline:
   - crit  -> muted red
   - warn  -> muted amber
   - ok    -> small green dot only; text stays neutral
   - info  -> neutral gray
   Green backgrounds are reserved for primary/create buttons. */

const DOT_HEX: Record<Status, string> = {
  ok: "var(--ok)",
  warn: "var(--warn)",
  crit: "var(--crit)",
  info: "var(--fg-dim)",
};

export function StatusDot({ status, pulse }: { status: Status; pulse?: boolean }) {
  return (
    <span className="relative inline-flex h-2 w-2">
      {pulse && (
        <span
          className="absolute inline-flex h-full w-full rounded-full opacity-50 ping-ring"
          style={{ background: DOT_HEX[status] }}
        />
      )}
      <span
        className="relative inline-flex h-2 w-2 rounded-full"
        style={{ background: DOT_HEX[status] }}
      />
    </span>
  );
}

export function Pill({
  status,
  children,
  className,
}: {
  status: Status;
  children: ReactNode;
  className?: string;
}) {
  const tone =
    status === "crit"
      ? "border-crit/30 bg-critdim text-crit"
      : status === "warn"
        ? "border-warn/30 bg-warndim text-warn"
        : "border-line bg-bg text-muted";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        tone,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: Status }) {
  return (
    <Pill status={status}>
      <StatusDot status={status} />
      {STATUS_LABEL[status]}
    </Pill>
  );
}

export function Meter({
  value,
  max = 100,
  status,
  label,
  right,
}: {
  value: number;
  max?: number;
  status: Status;
  label?: string;
  right?: ReactNode;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const fill =
    status === "crit" ? "var(--crit)" : status === "warn" ? "var(--warn)" : "var(--meter-ok)";
  return (
    <div className="space-y-1">
      {(label || right) && (
        <div className="flex items-center justify-between text-[11px] text-muted">
          <span>{label}</span>
          <span className="tabular text-fg">{right}</span>
        </div>
      )}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-elev">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: fill }}
        />
      </div>
    </div>
  );
}

export function Card({
  children,
  className,
  onClick,
  active,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "rounded-xl border border-line bg-panel p-3 shadow-sm",
        onClick && "cursor-pointer transition-all hover:border-line2 hover:bg-bg2",
        active && "border-accent/50 bg-accentdim ring-1 ring-accent/20",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SectionTitle({
  children,
  right,
}: {
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-1">
      <h3 className="text-[11px] font-semibold uppercase tracking-widest text-dim">
        {children}
      </h3>
      {right}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  status,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  status?: Status;
}) {
  const color =
    status === "crit" ? "var(--crit)" : status === "warn" ? "var(--warn)" : undefined;
  return (
    <div className="rounded-xl border border-line bg-panel p-3 shadow-sm">
      <div className="text-[11px] uppercase tracking-wider text-dim">{label}</div>
      <div
        className="tabular mt-1 text-2xl font-semibold leading-none text-fg"
        style={color ? { color } : undefined}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function Btn({
  children,
  onClick,
  variant = "default",
  status,
  className,
  disabled,
  type,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary" | "ghost" | "status";
  status?: Status;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all disabled:opacity-40 disabled:pointer-events-none";
  const styles =
    variant === "primary"
      ? "bg-accent text-accent-fg shadow-sm hover:brightness-110"
      : variant === "ghost"
        ? "text-muted hover:text-fg hover:bg-elev"
        : variant === "status" && status === "crit"
          ? "border border-crit/30 bg-critdim text-crit hover:border-crit/50"
          : variant === "status" && status === "warn"
            ? "border border-warn/30 bg-warndim text-warn hover:border-warn/50"
            : "border border-line bg-panel text-fg hover:border-line2 hover:bg-bg2";
  return (
    <button
      type={type ?? "button"}
      onClick={onClick}
      disabled={disabled}
      className={cn(base, styles, className)}
    >
      {children}
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-lg border border-dashed border-line py-8 text-center text-xs text-dim">
      {children}
    </div>
  );
}
