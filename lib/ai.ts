// Server-only OpenAI client. Key comes from beacon/.env.local (OPENAI_API_KEY).
// Model is cost-optimised: gpt-5-mini with minimal reasoning — vision + strict
// JSON output at a few cents per demo. Override via OPENAI_MODEL if needed.
export const MODEL = process.env.OPENAI_MODEL || "gpt-5-mini";

export function hasKey() {
  return Boolean(process.env.OPENAI_API_KEY);
}

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

type ChatMessage = { role: "system" | "user"; content: string | ContentPart[] };

async function chat(messages: ChatMessage[], responseFormat?: object): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      max_completion_tokens: 2000,
      // gpt-5 family: don't burn reasoning tokens on extraction tasks
      ...(MODEL.startsWith("gpt-5") ? { reasoning_effort: "minimal" } : {}),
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
