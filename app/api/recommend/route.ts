import { NextRequest } from "next/server";
import { completeText } from "@/lib/ai";

export const runtime = "nodejs";

const LANG_NAME: Record<string, string> = {
  de: "German",
  en: "English",
  es: "Spanish",
  uk: "Ukrainian",
  fr: "French",
};

const FALLBACK: Record<string, (d: string) => string> = {
  de: (d) => `Ihr Vorrat reicht ~${d} Tage.
• Priorität: 2 L Wasser pro Person und Tag einlagern (Ziel: 10 Tage, BBK)
• Haltbare Grundnahrung (Konserven, Reis, Nudeln) + Powerbank ergänzen
• Unter 1 Tag Vorrat? Bitte jetzt zum nächsten Care-Bus oder Schutzraum.`,
  en: (d) => `You are covered for ~${d} days.
• Priority: stock 2 L water per person per day (target: 10 days, BBK)
• Add shelf-stable staples (canned food, rice, pasta) + a power bank
• Below 1 day? Head to the nearest care bus or shelter now.`,
  es: (d) => `Tus reservas alcanzan ~${d} días.
• Prioridad: 2 L de agua por persona y día (objetivo: 10 días, BBK)
• Añade alimentos no perecederos (conservas, arroz, pasta) + una batería externa
• ¿Menos de 1 día? Acude ya al bus de asistencia o refugio más cercano.`,
  uk: (d) => `Ваших запасів вистачить на ~${d} днів.
• Пріоритет: 2 л води на особу на день (ціль: 10 днів, BBK)
• Додайте тривалі продукти (консерви, рис, макарони) + павербанк
• Менше 1 дня? Негайно йдіть до найближчого автобуса допомоги чи укриття.`,
  fr: (d) => `Vos réserves couvrent ~${d} jours.
• Priorité : 2 L d'eau par personne et par jour (objectif : 10 jours, BBK)
• Ajoutez des aliments non périssables (conserves, riz, pâtes) + une batterie externe
• Moins d'un jour ? Rejoignez le bus d'assistance ou l'abri le plus proche.`,
};

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { inventory, householdSize, safeDays, lang } = body;
  const language = LANG_NAME[lang ?? "de"] ?? "German";

  const system = `You are a calm, concise civil-protection preparedness advisor during a winter blackout. Give clear, actionable advice a stressed citizen can read in 10 seconds. Use short bullet points. Reference the German BBK 10-day autonomy guideline. Answer entirely in ${language}. Ground every number in real needs: 2 L drinking water per person per day, ~2000 kcal per person per day; oils/snacks are supplements, not meals.`;

  const user = `Household size: ${householdSize}. Current autonomy: ${safeDays} days.
Inventory: ${JSON.stringify(inventory)}.

In under 90 words: (1) state how many days they are safe, (2) the top 2-3 concrete items still missing to reach 10-day autonomy WITH realistic amounts (e.g. "18 L water"), (3) if below 1 day, tell them to head to the nearest care bus/shelter. Direct and reassuring.`;

  const fb = (FALLBACK[lang ?? "de"] ?? FALLBACK.de)(String(safeDays ?? "?"));
  const result = await completeText(system, user, fb);
  return Response.json(result);
}
