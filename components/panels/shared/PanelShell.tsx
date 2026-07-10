"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PanelHeader({
  title,
  sub,
  icon,
  right,
}: {
  title: string;
  sub?: string;
  icon?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-bg px-4 py-3">
      <div className="flex items-center gap-2.5">
        {icon}
        <div className="leading-tight">
          <div className="text-base font-semibold text-fg">{title}</div>
          {sub && <div className="text-[11px] text-dim">{sub}</div>}
        </div>
      </div>
      {right}
    </div>
  );
}

export function PanelBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto p-4", className)}>
      {children}
    </div>
  );
}
