"use client";

import { cn } from "@/lib/utils";

export function RingGauge({
  value,
  max = 100,
  size = 140,
  stroke = 2,
  label,
  sublabel,
  className,
}: {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
  unit?: string;
  className?: string;
}) {
  const r = (size - stroke * 2) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  const offset = c * (1 - pct);

  return (
    <div className={cn("ring-gauge mx-auto", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#ffffff"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          opacity={0.85}
        />
      </svg>
      <div className="ring-gauge-value">
        <div className="tabular text-[36px] font-light leading-none text-fg">{Math.round(value)}</div>
        {label && <div className="mt-1 text-[11px] font-normal text-dim">{label}</div>}
        {sublabel && <div className="mt-0.5 max-w-[120px] truncate text-[10px] text-dim">{sublabel}</div>}
      </div>
    </div>
  );
}
