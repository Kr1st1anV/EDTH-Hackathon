import { NextRequest } from "next/server";
import { completeJSON, hasKey } from "@/lib/ai";

export const runtime = "nodejs";

// Structured output schema for proposed lighthouse sites
const SCHEMA = {
  type: "object",
  properties: {
    sites: {
      type: "array",
      items: {
        type: "object",
        properties: {
          lat: { type: "number" },
          lng: { type: "number" },
          name: { type: "string" },
          reason: { type: "string" },
        },
        required: ["lat", "lng", "name", "reason"],
        additionalProperties: false,
      },
    },
    summary: { type: "string" },
  },
  required: ["sites", "summary"],
  additionalProperties: false,
};

interface CitizenIn {
  pos?: [number, number];
  checkedIn?: boolean;
  vulnerable?: boolean;
  safeDays?: number | null;
}
interface ExistingIn {
  pos?: [number, number];
  name?: string;
}
interface Site {
  lat: number;
  lng: number;
  name: string;
  reason: string;
}

/**
 * Mock fallback: cluster unsheltered / vulnerable citizens by proximity and
 * return 2-3 real weighted centroids, so demo mode still yields plausible
 * coordinates near actual population masses.
 */
function mockSites(citizens: CitizenIn[], existing: ExistingIn[]): { sites: Site[]; summary: string } {
  const valid = citizens.filter((c) => Array.isArray(c.pos) && c.pos.length === 2);
  let candidates = valid.filter(
    (c) => !c.checkedIn || c.vulnerable || (typeof c.safeDays === "number" && c.safeDays < 1),
  );
  if (candidates.length === 0) candidates = valid;

  // greedy distance clustering (~900 m threshold in degree-space)
  const THRESHOLD = 0.008;
  const clusters: { latSum: number; lngSum: number; weight: number; n: number; vulnerable: number }[] = [];
  for (const c of candidates) {
    const [lat, lng] = c.pos!;
    const w = c.vulnerable ? 2 : 1;
    const near = clusters.find(
      (cl) => Math.hypot(cl.latSum / cl.weight - lat, cl.lngSum / cl.weight - lng) < THRESHOLD,
    );
    if (near) {
      near.latSum += lat * w;
      near.lngSum += lng * w;
      near.weight += w;
      near.n += 1;
      if (c.vulnerable) near.vulnerable += 1;
    } else {
      clusters.push({ latSum: lat * w, lngSum: lng * w, weight: w, n: 1, vulnerable: c.vulnerable ? 1 : 0 });
    }
  }

  const letters = ["A", "B", "C"];
  const sites: Site[] = clusters
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((cl, i) => {
      const lat = cl.latSum / cl.weight;
      const lng = cl.lngSum / cl.weight;
      // distance to the nearest existing lighthouse, in metres (rough)
      const nearestM = existing
        .filter((e) => Array.isArray(e.pos))
        .reduce(
          (min, e) => Math.min(min, Math.hypot(e.pos![0] - lat, e.pos![1] - lng) * 111_000),
          Infinity,
        );
      const gap = Number.isFinite(nearestM) ? `${Math.round(nearestM / 50) * 50} m to the nearest care point` : "no existing care point nearby";
      return {
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        name: `Proposed care point ${letters[i]}`,
        reason: `${cl.n} at-risk household${cl.n === 1 ? "" : "s"}${cl.vulnerable ? ` (${cl.vulnerable} vulnerable)` : ""} cluster here — ${gap}.`,
      };
    });

  return {
    sites,
    summary: `Identified ${sites.length} coverage gap${sites.length === 1 ? "" : "s"} by clustering unsheltered and vulnerable citizens. Demo mode: centroid analysis without AI.`,
  };
}

export async function POST(req: NextRequest) {
  let citizens: CitizenIn[] = [];
  let existing: ExistingIn[] = [];
  try {
    const body = await req.json();
    citizens = Array.isArray(body.citizens) ? body.citizens : [];
    existing = Array.isArray(body.existing) ? body.existing : [];
    const blackout = Array.isArray(body.blackout) ? body.blackout : [];

    if (!hasKey()) {
      return Response.json({ ...mockSites(citizens, existing), mock: true });
    }

    const parsed = await completeJSON<{ sites?: Site[]; summary?: string }>({
      schemaName: "lighthouse_sites",
      schema: SCHEMA,
      prompt: `You are an AI civil-protection planner for Berlin. Recommend where to open new "lighthouse" care points so unsheltered and vulnerable citizens have one within walking distance, following the official BBK "Katastrophenleuchttürme" planning rules:
- Sites must be public, well-known, barrier-free buildings (Rathaus, Schule, Sporthalle, Feuerwache).
- Each site covers max 3-4 km walking distance and ~5000-8000 residents.
- Expect ~1% of affected residents to actively need assistance.

Citizens (pos = [lat, lng], plus checkedIn / vulnerable / safeDays): ${JSON.stringify(citizens)}
Existing lighthouses: ${JSON.stringify(existing.slice(0, 40))}
Blackout zones: ${JSON.stringify(blackout)}

Identify 2-3 clusters of citizens who are far from any existing lighthouse (prioritise vulnerable citizens and safeDays < 1). For each cluster propose one new site: exact lat/lng at the cluster centroid (must lie between the citizen positions, NOT at an existing lighthouse), a short descriptive name in the style of a public building, and a one-line reason referencing the BBK rules. Also write a one-sentence summary. Return JSON only.`,
    });

    if (!parsed || !Array.isArray(parsed.sites) || parsed.sites.length === 0) {
      return Response.json({ ...mockSites(citizens, existing), mock: true });
    }
    return Response.json({ sites: parsed.sites, summary: parsed.summary ?? "" });
  } catch (e) {
    return Response.json(
      {
        ...mockSites(citizens, existing),
        mock: true,
        error: e instanceof Error ? e.message : "Analysis failed",
      },
      { status: 200 },
    );
  }
}
