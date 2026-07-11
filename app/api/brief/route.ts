import { NextRequest } from "next/server";
import { completeJSON, completeText } from "@/lib/ai";

export const runtime = "nodejs";

const LANG: Record<string, string> = {
  de: "German",
  en: "English",
  es: "Spanish",
  uk: "Ukrainian",
  fr: "French",
};

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["text", "accuracy"],
  properties: {
    text: { type: "string" },
    accuracy: { type: "string", enum: ["high", "medium", "low"] },
    baseRecommended: { type: "boolean" },
  },
};

type BriefOut = {
  text: string;
  accuracy: "high" | "medium" | "low";
  baseRecommended?: boolean;
  mock?: boolean;
};

export async function POST(req: NextRequest) {
  const body = await req.json();
  const language = LANG[body.lang ?? "de"] ?? "German";
  const audience = body.audience === "command" ? "command" : "citizen";

  if (audience === "citizen") {
    const safe = Number(body.safeDays ?? 0);
    const localDemand = Number(body.localDemand ?? 0);
    const fbText =
      safe < 1
        ? `Supplies < 1 day. Check nearest care hub on map.\n• Water + power bank first\n• Send request if medical`
        : safe < 3
          ? `~${safe} days left. Add water (2 L/person/day), shelf-stable food.\n• Prefer hub with crew on site`
          : `Supplies OK (~${safe} d). Charge power bank, refill water.`;

    const prompt = `BEACON citizen advisor. Answer in ${language}. Max 4 short bullets. No clichés — action only.
Household ${body.householdSize}. Safe days: ${safe}. Inventory: ${JSON.stringify(body.inventory ?? [])}.
Local demand heat: ${localDemand}. Nearby hubs: ${JSON.stringify(body.nearestHub ?? [])}.
Return JSON with text and accuracy (high if inventory exists, else low).`;

    const parsed = await completeJSON<BriefOut>({
      prompt,
      schema: SCHEMA,
      schemaName: "citizen_brief",
    });
    if (parsed) return Response.json(parsed);

    const text = await completeText(
      `BEACON citizen advisor in ${language}. Short bullets only.`,
      prompt,
      fbText,
    );
    return Response.json({
      text: text.text,
      accuracy: body.inventory?.length ? "medium" : "low",
      mock: text.mock,
    } satisfies BriefOut);
  }

  const openDemand = Number(body.openDemand ?? 0);
  const hubs = Number(body.hubs ?? 0);
  const crit = Number(body.critZones ?? 0);
  const fbText =
    openDemand > 5
      ? `Hotspot visible — tap map → Rescue.\n• ${openDemand} open requests\n• ${hubs} hubs active\n• Call operator: 2 buses`
      : `Situation calm. Check heatmap.\n• ${hubs} hubs\n• Critical zones: ${crit}`;

  const prompt = `BEACON command advisor for new recruits. Answer in ${language}. Max 5 bullets.
Open demand: ${openDemand}. Active hubs: ${hubs}. Buses: ${body.buses}. Critical zones: ${crit}.
Sample requests: ${JSON.stringify(body.hotspots ?? [])}.
Say IF a care base is warranted at hottest cluster (baseRecommended). Rate accuracy high/medium/low.`;

  const commandSchema = {
    ...SCHEMA,
    required: ["text", "accuracy", "baseRecommended"],
  };

  const parsed = await completeJSON<BriefOut>({
    prompt,
    schema: commandSchema,
    schemaName: "command_brief",
  });
  if (parsed) return Response.json(parsed);

  const text = await completeText(
    `BEACON command advisor in ${language}.`,
    prompt,
    fbText,
  );
  return Response.json({
    text: text.text,
    accuracy: openDemand > 3 ? "high" : "medium",
    baseRecommended: openDemand > 8 && hubs < 2,
    mock: text.mock,
  } satisfies BriefOut);
}
