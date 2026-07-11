"use client";

import type { ReactNode } from "react";

export function PanelHeader({ title, sub, icon, right, greeting }: { title?: string; sub?: string; icon?: ReactNode; right?: ReactNode; greeting?: string }) {
  return (
    <div className="shrink-0 px-6 pb-4 pt-6">
      {greeting ? (
        <div className="text-center">
          <div className="dashboard-greeting">{greeting}</div>
          {sub && <div className="dashboard-sub">{sub}</div>}
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[15px] font-medium tracking-tight text-fg">{title}</div>
            {sub && <div className="mt-1 text-[12px] font-light text-dim">{sub}</div>}
          </div>
          {right}
        </div>
      )}
    </div>
  );
}

export function PanelBody({ children }: { children: ReactNode }) {
  return <div className="scroll-thin min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pb-8 fade-up">{children}</div>;
}
