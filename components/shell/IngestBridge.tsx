"use client";

import { useEffect, useRef } from "react";
import { useAppStore } from "@/store/useAppStore";

const POLL_MS = 5000;
const SEQ_KEY = "beacon-ingest-seq";

/** Polls the Ingest API and feeds external events (SCADA, shelter systems,
    call centre, …) into the live state — the bridge between BEACON and a
    real operator network. */
export default function IngestBridge() {
  const online = useAppStore((s) => s.online);
  const lastSeq = useRef<number | null>(null);

  useEffect(() => {
    if (!online) return;
    if (lastSeq.current === null) {
      lastSeq.current = Number(sessionStorage.getItem(SEQ_KEY) ?? 0);
    }
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await fetch(`/api/ingest?after=${lastSeq.current ?? 0}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          latest?: number;
          events?: { type: string; payload: Record<string, unknown> }[];
        };
        if (cancelled) return;
        if (data.events?.length) {
          useAppStore.getState().applyIngestEvents(data.events);
        }
        if (typeof data.latest === "number") {
          lastSeq.current = data.latest;
          sessionStorage.setItem(SEQ_KEY, String(data.latest));
        }
      } catch {
        // dev server restart / offline: retry next cycle
      }
    };

    void poll();
    const t = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [online]);

  return null;
}
