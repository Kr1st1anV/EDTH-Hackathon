"use client";

import { useT } from "@/lib/i18n";
import { useAppStore } from "@/store/useAppStore";
import { Card } from "@/components/ui/primitives";
import { Flame, MapPin, Bus, Sparkles, ClipboardList } from "lucide-react";

const STEPS = [
  { key: "guide.1", icon: Flame },
  { key: "guide.2", icon: MapPin },
  { key: "guide.3", icon: Bus },
  { key: "guide.4", icon: Sparkles },
  { key: "guide.5", icon: ClipboardList },
] as const;

export default function CommanderGuide() {
  const t = useT();
  const toggleLayer = useAppStore((s) => s.toggleLayer);
  const layers = useAppStore((s) => s.layers);

  return (
    <Card className="border-accent/20 bg-accent/5">
      <div className="text-sm font-semibold text-fg">{t("guide.title")}</div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{t("guide.sub")}</p>
      <ol className="mt-3 space-y-2">
        {STEPS.map(({ key, icon: Icon }, i) => (
          <li key={key} className="flex gap-2.5 text-xs">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/15 text-[11px] font-bold text-accent">
              {i + 1}
            </span>
            <span className="flex min-w-0 items-start gap-1.5 pt-0.5 text-muted">
              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-dim" />
              <span>{t(key)}</span>
            </span>
          </li>
        ))}
      </ol>
      {!layers.heatmap && (
        <button
          type="button"
          onClick={() => toggleLayer("heatmap")}
          className="mt-3 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[11px] font-medium text-fg hover:bg-elev"
        >
          {t("cmd.showHeat")}
        </button>
      )}
    </Card>
  );
}
