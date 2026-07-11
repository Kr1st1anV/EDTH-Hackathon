import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export interface NinaAlert {
  id: string;
  ts: number;
  severity: "info" | "warn" | "crit";
  title: string;
  message: string;
  area?: string;
  source: "nina" | "mowas" | "mock" | "ingest";
}

const MOCK_ALERTS: NinaAlert[] = [
  {
    id: "nina-mock-1",
    ts: Date.now() - 3600000,
    severity: "warn",
    title: "Stromversorgung eingeschränkt",
    message:
      "In mehreren Bezirken kommt es zu Stromausfällen. Bitte halten Sie sich an behördliche Hinweise und meiden Sie unnötige Fahrten.",
    area: "Berlin",
    source: "mock",
  },
];

async function fetchNinaFeed(url: string): Promise<NinaAlert[]> {
  const res = await fetch(url, { next: { revalidate: 60 } });
  if (!res.ok) throw new Error(`NINA feed HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data.map((item: Record<string, unknown>, i: number) => ({
    id: String(item.id ?? `nina-${i}`),
    ts: Number(item.ts ?? item.sent ?? Date.now()),
    severity: (item.severity as NinaAlert["severity"]) ?? "warn",
    title: String(item.title ?? item.headline ?? "Warnung"),
    message: String(item.message ?? item.description ?? ""),
    area: item.area ? String(item.area) : undefined,
    source: "nina" as const,
  }));
}

/** GET /api/alerts/nina — MoWaS/NINA-style population alerts (live feed or mock) */
export async function GET(req: NextRequest) {
  const feedUrl = process.env.NINA_FEED_URL ?? process.env.MOWAS_FEED_URL ?? "";
  const mockOnly = req.nextUrl.searchParams.get("mock") === "1";

  if (feedUrl && !mockOnly) {
    try {
      const live = await fetchNinaFeed(feedUrl);
      return NextResponse.json({
        ok: true,
        source: "nina",
        feedUrl,
        alerts: live.length > 0 ? live : MOCK_ALERTS,
      });
    } catch (e) {
      return NextResponse.json({
        ok: true,
        source: "mock-fallback",
        error: e instanceof Error ? e.message : "feed unavailable",
        alerts: MOCK_ALERTS,
      });
    }
  }

  return NextResponse.json({
    ok: true,
    source: "mock",
    hint: "Set NINA_FEED_URL for live MoWaS/NINA integration",
    alerts: MOCK_ALERTS,
  });
}

/** POST — inject a test alert (simulates NINA push during demos) */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body?.title || !body?.message) {
    return NextResponse.json({ ok: false, error: "title and message required" }, { status: 400 });
  }
  const alert: NinaAlert = {
    id: `nina-test-${Date.now()}`,
    ts: Date.now(),
    severity: (body.severity as NinaAlert["severity"]) ?? "warn",
    title: String(body.title),
    message: String(body.message),
    area: body.area ? String(body.area) : undefined,
    source: "ingest",
  };
  return NextResponse.json({ ok: true, alert });
}
