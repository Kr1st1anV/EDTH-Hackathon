import { NextRequest, NextResponse } from "next/server";
import { loadIngestQueue, saveIngestQueue } from "@/lib/serverPersist";

// ============================================================
// Ingest API — the hook for real networks. Engineers push events
// from their own systems (SCADA, shelter management, sensors,
// call centre) and they appear live in the cockpit.
//
// Persisted to .data/ingest.json so edge-node restarts keep the queue.
// ============================================================

export interface IngestEvent {
  seq: number;
  ts: number;
  type: "substation-failure" | "alert" | "shelter-occupancy" | "demand";
  payload: Record<string, unknown>;
}

const TYPES = ["substation-failure", "alert", "shelter-occupancy", "demand"] as const;

export const runtime = "nodejs";

async function getQueue() {
  return loadIngestQueue();
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const type = body?.type as IngestEvent["type"] | undefined;
  if (!body || !type || !TYPES.includes(type)) {
    return NextResponse.json(
      { ok: false, error: `type must be one of: ${TYPES.join(", ")}` },
      { status: 400 },
    );
  }
  const store = await getQueue();
  const ev: IngestEvent = { seq: ++store.seq, ts: Date.now(), type, payload: body };
  store.queue.push(ev);
  if (store.queue.length > 200) store.queue.splice(0, store.queue.length - 200);
  await saveIngestQueue(store);
  return NextResponse.json({ ok: true, seq: ev.seq });
}

export async function GET(req: NextRequest) {
  const after = Number(req.nextUrl.searchParams.get("after") ?? 0);
  const store = await getQueue();
  return NextResponse.json({
    latest: store.seq,
    events: store.queue.filter((e) => e.seq > after),
  });
}
