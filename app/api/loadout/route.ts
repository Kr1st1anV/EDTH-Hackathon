import { NextRequest } from "next/server";
import { completeText } from "@/lib/ai";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { buses, demand, citizens } = body;

  const system =
    "You are an AI logistics planner for a fleet of mobile emergency care buses in a winter blackout. Output a crisp, per-bus loadout plan an operator can act on immediately. Use the format 'CALLSIGN → items' one per line, then one short rationale line. No preamble.";

  const user = `Buses and current cargo: ${JSON.stringify(buses)}.
Open citizen supply requests (demand): ${JSON.stringify(demand)}.
Aggregated citizen inventory gaps: ${JSON.stringify(citizens)}.

For each bus, recommend what to load/restock next based on the demand and gaps in its sector. Prioritise vulnerable households and units low on fuel/supplies. Keep it to one line per bus + a 1-sentence rationale.`;

  const fallback = `BUS-01 → +water, +power banks (high charging demand in Sektor Nord)
BUS-02 → +insulin cooling, +first-aid (medical requests Sektor Ost)
BUS-04 → RESTOCK water + blankets urgently (near-empty, 52 aboard)
Rationale: match cargo to open requests; refuel BUS-04 first.`;

  const result = await completeText(system, user, fallback);
  return Response.json(result);
}
