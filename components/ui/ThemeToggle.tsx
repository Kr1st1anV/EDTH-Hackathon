"use client";

import { useAppStore } from "@/store/useAppStore";
import { useT } from "@/lib/i18n";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle({ compact }: { compact?: boolean }) {
  const t = useT();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const next = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      title={t("theme.toggle")}
      className={
        compact
          ? "grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-elev hover:text-fg"
          : "grid h-7 w-7 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-elev hover:text-fg"
      }
      aria-label={t("theme.toggle")}
    >
      {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
    </button>
  );
}
