"use client";

import { useEffect, useRef } from "react";
import { useAppStore } from "@/store/useAppStore";

const POLL_MS = 60_000;
const SEEN_KEY = "beacon-nina-seen";

/** Poll NINA/MoWaS-style alerts and surface them as citizen/command alerts. */
export default function NinaBridge() {
  const addAlert = useAppStore((s) => s.addAlert);
  const online = useAppStore((s) => s.online);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      if (raw) seen.current = new Set(JSON.parse(raw) as string[]);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!online) return;
    let cancelled = false;

    async function poll() {
      try {
        const res = await fetch("/api/alerts/nina");
        const data = await res.json();
        const alerts: { id: string; severity: string; title: string; message: string; area?: string }[] =
          data.alerts ?? [];
        for (const a of alerts) {
          if (cancelled || seen.current.has(a.id)) continue;
          seen.current.add(a.id);
          addAlert({
            severity: (a.severity as "info" | "warn" | "crit") ?? "warn",
            title: a.title,
            message: a.message,
            zone: a.area ?? "Region",
            audience: "all",
          });
        }
        localStorage.setItem(SEEN_KEY, JSON.stringify([...seen.current].slice(-100)));
      } catch {
        /* offline / feed down */
      }
    }

    poll();
    const t = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [online, addAlert]);

  return null;
}
