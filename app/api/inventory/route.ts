import { NextRequest } from "next/server";
import { completeJSON, hasKey } from "@/lib/ai";

export const runtime = "nodejs";

// ============================================================
// Photo -> inventory. The model only EXTRACTS (items, liters,
// kcal); autonomy is computed HERE with civil-protection math:
//   water: 2 L / person / day  (BBK guideline)
//   food:  2000 kcal / person / day
//   fats/oils/snacks are supplements — they cannot be the sole
//   diet, so they count at most 50% on top of staple calories.
// safeDays = min(waterDays, foodDays). No more "6 days" from
// six bottles of cooking oil.
// ============================================================

const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["water", "food", "medical", "power", "warmth", "light", "hygiene", "comms", "other"],
          },
          label: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string" },
          waterLiters: { type: "number" }, // total drinkable liters in this item (0 if none)
          kcal: { type: "number" }, // total edible calories in this item (0 if none)
          role: { type: "string", enum: ["staple", "supplement", "none"] },
        },
        required: ["category", "label", "quantity", "unit", "waterLiters", "kcal", "role"],
        additionalProperties: false,
      },
    },
    summary: { type: "string" },
  },
  required: ["items", "summary"],
  additionalProperties: false,
};

interface RawItem {
  category: string;
  label: string;
  quantity: number;
  unit: string;
  waterLiters: number;
  kcal: number;
  role: "staple" | "supplement" | "none";
}

const WATER_L_PER_PERSON_DAY = 2;
const KCAL_PER_PERSON_DAY = 2000;

/** Deterministic autonomy math — the single source of truth for safeDays. */
function computeSafety(items: RawItem[], household: number) {
  const hh = Math.max(1, household);
  const waterL = items.reduce((n, i) => n + Math.max(0, i.waterLiters), 0);
  const stapleKcal = items.filter((i) => i.role === "staple").reduce((n, i) => n + Math.max(0, i.kcal), 0);
  const suppKcal = items.filter((i) => i.role === "supplement").reduce((n, i) => n + Math.max(0, i.kcal), 0);

  const waterDays = waterL / (WATER_L_PER_PERSON_DAY * hh);
  // supplements (oil, snacks, sweets) top up staples by at most 50%
  const effKcal = stapleKcal + Math.min(suppKcal, stapleKcal * 0.5);
  const foodDays = effKcal / (KCAL_PER_PERSON_DAY * hh);

  const safeDays = Math.round(Math.min(waterDays, foodDays) * 10) / 10;

  const out = items.map((i) => {
    let daysCoverage: number | undefined;
    if (i.waterLiters > 0) {
      daysCoverage = Math.round((i.waterLiters / (WATER_L_PER_PERSON_DAY * hh)) * 10) / 10;
    } else if (i.kcal > 0) {
      const factor = i.role === "supplement" ? 0.5 : 1;
      daysCoverage = Math.round(((i.kcal * factor) / (KCAL_PER_PERSON_DAY * hh)) * 10) / 10;
    }
    return {
      category: i.category,
      label: i.label,
      quantity: i.quantity,
      unit: i.unit,
      daysCoverage,
    };
  });

  return {
    items: out,
    safeDays,
    waterDays: Math.round(waterDays * 10) / 10,
    foodDays: Math.round(foodDays * 10) / 10,
  };
}

const LANG_NAME: Record<string, string> = {
  de: "German",
  en: "English",
  es: "Spanish",
  uk: "Ukrainian",
  fr: "French",
};

// Mock raw items (no API key): realistic small pantry
const MOCK_ITEMS: RawItem[] = [
  { category: "water", label: "Wasserflaschen 1,5 L", quantity: 6, unit: "Fl.", waterLiters: 9, kcal: 0, role: "none" },
  { category: "food", label: "Konserven", quantity: 8, unit: "Dosen", waterLiters: 0, kcal: 3200, role: "staple" },
  { category: "food", label: "Snacks", quantity: 6, unit: "Pck.", waterLiters: 0, kcal: 1500, role: "supplement" },
  { category: "power", label: "Powerbank", quantity: 1, unit: "Stk.", waterLiters: 0, kcal: 0, role: "none" },
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { imageBase64, mediaType, householdSize, lang } = body as {
      imageBase64?: string;
      mediaType?: string;
      householdSize?: number;
      lang?: string;
    };
    const hh = householdSize || 1;
    const language = LANG_NAME[lang ?? "de"] ?? "German";

    if (!hasKey() || !imageBase64) {
      const safety = computeSafety(MOCK_ITEMS, hh);
      return Response.json({
        ...safety,
        summary: `Demo-Modus (kein API-Key): Beispiel-Inventar. Wasser reicht ${safety.waterDays} Tage, Essen ${safety.foodDays} Tage.`,
        mock: true,
      });
    }

    const parsed = await completeJSON<{ items: RawItem[]; summary: string }>({
      schemaName: "supply_inventory",
      schema: SCHEMA,
      imageBase64,
      mediaType,
      prompt: `You are an emergency-preparedness inspector for a civil-protection network. A household of ${hh} person(s) must survive a winter blackout. Analyse the photo of their supplies.

For EACH clearly visible supply item report:
- category, short label, quantity, unit
- waterLiters: total DRINKABLE liters (bottled/canister water; 0 for juice with sugar counts partially, 0 for non-drinkables)
- kcal: total edible calories of the item, using realistic package sizes (canned meal ~400 kcal, 1 L cooking oil ~8800 kcal, snack packet ~250 kcal, cereal box ~1400 kcal)
- role: "staple" for real meals (canned food, rice, pasta, bread, cereal), "supplement" for oils/fats/snacks/sweets (they cannot be a sole diet), "none" for non-food

Be CONSERVATIVE: count only what is visible, do not invent items. Do NOT estimate days — the server computes autonomy from your liters/kcal (2 L water and 2000 kcal per person per day; supplements count at most 50% on top of staples).

summary: ONE short sentence in ${language} naming the biggest gap (water or food) and what to get first.`,
    });

    if (!parsed) {
      const safety = computeSafety(MOCK_ITEMS, hh);
      return Response.json({ ...safety, summary: "Analyse fehlgeschlagen — Beispieldaten.", mock: true });
    }

    const safety = computeSafety(parsed.items ?? [], hh);
    return Response.json({ ...safety, summary: parsed.summary });
  } catch (e) {
    const safety = computeSafety(MOCK_ITEMS, 1);
    return Response.json(
      { error: e instanceof Error ? e.message : "Analysis failed", ...safety, mock: true },
      { status: 200 },
    );
  }
}
