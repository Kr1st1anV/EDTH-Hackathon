"use client";

import { useAppStore } from "@/store/useAppStore";

export default function AppHeader() {
  const online = useAppStore((s) => s.online);
  const city = useAppStore((s) => s.city);

  return (
    <header className="app-header flex items-center justify-between">
      <span className="text-[15px] font-medium tracking-tight">BEACON</span>
      <span className="text-[11px] font-light text-dim">{city.name} · {online ? "Online" : "Offline"}</span>
    </header>
  );
}
