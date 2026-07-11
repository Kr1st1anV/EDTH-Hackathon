"use client";

import { LANGS } from "@/lib/i18n";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";

export default function LanguageBar({ compact }: { compact?: boolean }) {
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);

  return (
    <div
      className={cn(
        "flex flex-wrap gap-1",
        compact ? "justify-end" : "justify-start",
      )}
      role="group"
      aria-label="Language"
    >
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          onClick={() => setLang(l.id)}
          className={cn(
            "rounded-[var(--radius-sm)] border px-2 py-1 text-[11px] font-semibold transition-colors",
            lang === l.id
              ? "border-beacon bg-beacon text-white"
              : "border-line bg-panel text-muted hover:border-line2 hover:text-fg",
          )}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
