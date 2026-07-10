"use client";

import { useT } from "@/lib/i18n";
import { Monitor, X } from "lucide-react";

export default function CommanderMobileNotice({ onClose }: { onClose: () => void }) {
  const t = useT();

  return (
    <div className="fixed inset-0 z-[600] flex items-end bg-black/40 sm:items-center sm:justify-center">
      <div className="app-sheet-modal w-full max-w-md rounded-t-2xl bg-bg p-6 sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between">
          <Monitor className="h-6 w-6 text-muted" />
          <button type="button" onClick={onClose} className="rounded-full p-1 text-dim">
            <X className="h-5 w-5" />
          </button>
        </div>
        <h2 className="text-lg font-semibold text-fg">{t("app.commandTitle")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("app.commandBody")}</p>
        {t("app.commandHint") && (
          <p className="mt-3 text-xs text-dim">{t("app.commandHint")}</p>
        )}
        <button type="button" onClick={onClose} className="app-cta mt-6 w-full">
          {t("app.gotIt")}
        </button>
      </div>
    </div>
  );
}
