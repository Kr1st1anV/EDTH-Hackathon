import { NextRequest } from "next/server";
import { completeJSON } from "@/lib/ai";

export const runtime = "nodejs";

// The AI incident coordinator: every cycle it receives the compact
// situation picture and answers with a FEW high-value decisions (or none).
// It manages the response like an operations chief — consolidating instead
// of multiplying, always naming its reasoning for the ops journal.

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "actions"],
  properties: {
    summary: {
      type: "string",
      description:
        "Ein Satz Lagebeurteilung für das Einsatztagebuch, ruhig und präzise, in der Sprache der Lage (Deutsch).",
    },
    actions: {
      // cap enforced client-side (OpenAI strict mode rejects maxItems)
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "name", "lat", "lng", "reason", "title", "message"],
        properties: {
          type: {
            type: "string",
            enum: ["create-hub", "broadcast", "note"],
            description:
              "create-hub NUR bei echter Versorgungslücke (>800 m kein aktiver Hub, relevanter Bedarf). broadcast NUR bei neuer, relevanter Information für die Bevölkerung. note = Koordinations-Hinweis ins Einsatztagebuch.",
          },
          name: { type: "string", description: "Hub-Name (create-hub), sonst leer" },
          lat: { type: "number", description: "Position (create-hub), sonst 0" },
          lng: { type: "number", description: "Position (create-hub), sonst 0" },
          reason: { type: "string", description: "Begründung, ein Satz, Deutsch" },
          title: { type: "string", description: "Warn-Titel (broadcast), sonst leer" },
          message: { type: "string", description: "Warn-Text (broadcast), sonst leer" },
        },
      },
    },
  },
};

interface CoordinateResult {
  summary: string;
  actions: {
    type: "create-hub" | "broadcast" | "note";
    name: string;
    lat: number;
    lng: number;
    reason: string;
    title: string;
    message: string;
  }[];
}

export async function POST(req: NextRequest) {
  const { situation } = await req.json();

  const result = await completeJSON<CoordinateResult>({
    prompt: `Du agierst jetzt als KI-EINSATZKOORDINATOR der Leitstelle. Unten die aktuelle Lage als JSON.

Deine Aufgabe: Manage die Versorgung wie ein erfahrener Organisationsleiter.
- Konsolidieren statt vermehren: wenige starke Care Hubs an strategischen Orten schlagen viele kleine Punkte.
- create-hub NUR, wenn ein Gebiet mit relevantem offenem Bedarf >800 m vom nächsten aktiven Hub entfernt ist — Position an Kreuzungen/Plätzen im Krisengebiet, NIE auf Wasser.
- broadcast NUR bei neuer, handlungsrelevanter Information (z. B. neuer Hub betriebsbereit, Lage verschärft sich) — kurz, ruhig, geprüft formuliert.
- Sonst: eine note mit dem wichtigsten Koordinations-Hinweis, oder GAR KEINE Aktion, wenn die Lage stabil läuft.
- Maximal 3 Aktionen, meist 0-1. Antworte auf Deutsch.

LAGE:
${JSON.stringify(situation)}`,
    schema: SCHEMA,
    schemaName: "coordination",
  });

  if (!result) {
    // no key / model error: the deterministic dispatcher keeps running,
    // the coordinator simply stays quiet
    return Response.json({
      summary: "KI-Koordinator im Mock-Modus — deterministischer Dispatcher aktiv.",
      actions: [],
      mock: true,
    });
  }
  return Response.json(result);
}
