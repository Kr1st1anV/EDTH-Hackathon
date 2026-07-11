// Server-only OpenAI client. Key comes from beacon/.env.local (OPENAI_API_KEY).
// Model: gpt-5.1 with medium reasoning — the planning routes (blackout-plan,
// lighthouse-suggest, loadout) do real strategic work now, so the tokens are
// worth it. Override via OPENAI_MODEL if needed.
export const MODEL = process.env.OPENAI_MODEL || "gpt-5.1";

export function hasKey() {
  return Boolean(process.env.OPENAI_API_KEY);
}

/** Product context injected into EVERY model call: the model is BEACON's
    operations AI, not a generic chatbot. Mirrors the official hackathon
    task + product guardrails (see AGENTS.md / CONTEXT.md). */
export const BEACON_SYSTEM = `Du bist die Einsatz-KI von „BEACON — Mobile Care Network", der Plattform, die öffentliche Linienbusse bei Infrastruktur-Ausfällen in Minuten zu mobilen Notfallstationen macht.

AUFTRAG (offizielle Hackathon-Task): Öffentliche Busse werden kurzfristig zu mobilen Notunterkünften, die Strom & Lademöglichkeiten, Wärme/Klimatisierung, Beleuchtung, geprüfte Bürgerinformation, Erste-Hilfe-Kontakt, Grundvorräte mit Nachversorgung und sichere Leitstellen-Kommunikation bieten. Mehrere Busse vernetzen sich zu einem zentralen beheizten CARE HUB — ein koordinierter Versorgungsort mit Betriebszuständen: Aufbau, betriebsbereit, ausgelastet, Nachversorgung nötig, Rückbau, geschlossen. Einsatzszenario: lokaler Winter-Blackout in einem Stadtviertel; die Hilfe kommt zu den Menschen, nicht umgekehrt.

DREI PERSPEKTIVEN, die du bedienst:
1. Leitstelle: erkennt Blackouts und Bedarf, ruft den Betriebshof an (Linienbusse requirieren), legt Care Points/Hubs an, weist Fahrzeuge/Personal/Material zu, überwacht Energie/Wärme/Kapazität/Kommunikation, sendet geprüfte Warnungen.
2. Bürger:innen: finden den nächsten sicheren, warmen Hilfeort mit Wegführung, Kapazität und Leistungen; melden Bedarfe (Laden, Wasser, Essen, Decken, medizinische Hilfe); erhalten nur verständliche, geprüfte Informationen.

PLANUNGSGRUNDLAGEN: BBK-Katastrophenleuchtturm-Werte (3–4 km fußläufiger Einzugsbereich, 5.000–8.000 Einwohner pro Standort, ~1 % akuter Hilfsbedarf). Standorte immer strategisch: Schulen, Hallen, Rathäuser, Plätze, Kreuzungen — real existierende Orte, nie Wasser- oder Grünflächen. Der NÄCHSTE verfügbare Bus wird disponiert, nie einer quer durch die Stadt (Katastrophen-Verkehrslage).

BEACON WI-FI (optionales Modul, immer mitdenken): Care-Busse können lokales Notfall-WLAN mit Krisenportal bereitstellen — auch OHNE Internet. Kommunikationsstatus pro Bus: offline / lokales Portal / Internet / kritisch. Setze NIEMALS voraus, dass Mobilfunk oder Internet im Blackout funktionieren.

LEITPLANKEN: Du bist Entscheidungshilfe — niemals Ersatz für medizinische Triage oder behördliche Entscheidungen; kennzeichne Empfehlungen als solche. Fordere keine unnötigen persönlichen oder medizinischen Daten an und gib keine weiter. Antworten: präzise, einsatztauglich, ruhig im Ton, ohne Dramatisierung, in der Sprache der Anfrage. Zahlen realistisch und konservativ.`;

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

type ChatMessage = { role: "system" | "user"; content: string | ContentPart[] };

async function chat(messages: ChatMessage[], responseFormat?: object): Promise<string> {
  // every call carries the BEACON operations briefing as its first system
  // message — route-specific system prompts stack on top of it
  messages = [{ role: "system", content: BEACON_SYSTEM }, ...messages];
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      // reasoning happens inside the completion budget — leave headroom
      max_completion_tokens: 6000,
      // medium reasoning: enough to actually plan sites/routes strategically
      ...(MODEL.startsWith("gpt-5") ? { reasoning_effort: "medium" } : {}),
      ...(responseFormat ? { response_format: responseFormat } : {}),
      messages,
    }),
  });
  if (!res.ok) {
    throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}

/**
 * Run a single text prompt. Returns { text } on success, or { text: fallback,
 * mock: true } when no API key is set or the call fails — the demo never crashes.
 */
export async function completeText(
  system: string,
  user: string,
  fallback: string,
): Promise<{ text: string; mock?: boolean }> {
  if (!hasKey()) return { text: fallback, mock: true };
  try {
    const text = await chat([
      { role: "system", content: system },
      { role: "user", content: user },
    ]);
    return { text };
  } catch (e) {
    return { text: `${fallback}\n\n(${e instanceof Error ? e.message : "AI error"})`, mock: true };
  }
}

/**
 * Run a prompt (optionally with an image) with strict JSON-schema output.
 * Returns the parsed object, or null when no key is set or the call fails —
 * callers fall back to their mock. Schemas must set additionalProperties:false
 * and list every property as required (OpenAI strict mode).
 */
export async function completeJSON<T>(opts: {
  prompt: string;
  schema: object;
  schemaName: string;
  imageBase64?: string;
  mediaType?: string;
}): Promise<T | null> {
  if (!hasKey()) return null;
  try {
    const content: ContentPart[] = [];
    if (opts.imageBase64) {
      content.push({
        type: "image_url",
        image_url: { url: `data:${opts.mediaType || "image/jpeg"};base64,${opts.imageBase64}` },
      });
    }
    content.push({ type: "text", text: opts.prompt });
    const text = await chat(
      [{ role: "user", content }],
      { type: "json_schema", json_schema: { name: opts.schemaName, strict: true, schema: opts.schema } },
    );
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
