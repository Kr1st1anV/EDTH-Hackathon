"use client";

import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useT } from "@/lib/i18n";
import { Shield, Loader2 } from "lucide-react";

/** Desktop-only commander login gate (demo: any 4+ char code). */
export default function CommanderLogin() {
  const t = useT();
  const loginCommander = useAppStore((s) => s.loginCommander);
  const setRole = useAppStore((s) => s.setRole);
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(false);
    setTimeout(() => {
      const ok = loginCommander(code);
      if (!ok) setError(true);
      setLoading(false);
    }, 400);
  }

  return (
    <div className="fixed inset-0 z-[700] grid place-items-center bg-bg/95 backdrop-blur-sm">
      <div className="w-full max-w-sm px-6">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl beacon-mark">
            <Shield className="h-7 w-7 text-accentfg" />
          </div>
          <h1 className="text-xl font-semibold text-fg">{t("login.title")}</h1>
          <p className="mt-2 text-sm text-muted">{t("login.sub")}</p>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("login.placeholder")}
            className="w-full rounded-lg border border-line bg-bg px-4 py-3 text-sm text-fg outline-none focus:border-fg/50"
            autoComplete="current-password"
          />
          {error && <p className="text-xs text-crit">{t("login.fail")}</p>}
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-semibold text-accentfg disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("login.submit")}
          </button>
        </form>
        <button
          type="button"
          onClick={() => setRole("citizen")}
          className="mt-4 w-full py-2 text-center text-xs text-muted"
        >
          {t("login.backApp")}
        </button>
      </div>
    </div>
  );
}
