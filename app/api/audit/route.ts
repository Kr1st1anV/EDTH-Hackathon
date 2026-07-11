import { NextRequest, NextResponse } from "next/server";
import { appendAuditEntry, loadAuditLog } from "@/lib/serverPersist";
import { makeAuditId, type AuditEntry } from "@/lib/auditLog";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const after = Number(req.nextUrl.searchParams.get("after") ?? 0);
  const data = await loadAuditLog();
  const entries = after > 0 ? data.entries.filter((e) => e.ts > after) : data.entries;
  return NextResponse.json({ ok: true, count: entries.length, entries });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Omit<AuditEntry, "id" | "ts"> | null;
  if (!body?.action || !body.commanderId || !body.decision) {
    return NextResponse.json(
      { ok: false, error: "action, commanderId, decision required" },
      { status: 400 },
    );
  }
  const entry: AuditEntry = {
    id: makeAuditId(),
    ts: Date.now(),
    ...body,
    dataSnapshot: body.dataSnapshot ?? {},
  };
  await appendAuditEntry(entry);
  return NextResponse.json({ ok: true, id: entry.id });
}
