"use client";

import { useState } from "react";
import { Radio, Shield, KeyRound, Loader2 } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { useT } from "@/lib/i18n";
import { Btn } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import type { CommanderSession } from "@/store/useAppStore";

type LoginMode = "official" | "code";

export default function CommanderLogin() {
  const t = useT();
  const loginCommander = useAppStore((s) => s.loginCommander);
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);

  const [mode, setMode] = useState<LoginMode>("official");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload =
        mode === "official"
          ? { method: "official" as const, email, password }
          : { method: "code" as const, accessCode };

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok: boolean; session?: CommanderSession; error?: string };
      if (!res.ok || !data.ok || !data.session) {
        setError(t("auth.error"));
        return;
      }
      loginCommander(data.session);
    } catch {
      setError(t("auth.error"));
    } finally {
      setLoading(false);
    }
  }

  const canSubmit = mode === "official" ? !!email && !!password : !!accessCode;

  return (
    <div className="grid h-full place-items-center bg-bg2 px-6">
      <div className="login-card fade-up">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-[var(--radius)] bg-beacondim text-beacon">
            <Radio className="h-7 w-7" strokeWidth={2} />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-fg">{t("auth.title")}</h1>
          <p className="mt-2 text-sm text-muted">{t("auth.subtitle")}</p>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] border border-line bg-panel2 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("official");
              setError(null);
            }}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-2 text-xs font-semibold transition-colors",
              mode === "official" ? "bg-beacon text-white" : "text-muted hover:text-fg",
            )}
          >
            <Shield className="h-3.5 w-3.5" />
            {t("auth.modeOfficial")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("code");
              setError(null);
            }}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-2 text-xs font-semibold transition-colors",
              mode === "code" ? "bg-beacon text-white" : "text-muted hover:text-fg",
            )}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {t("auth.modeCode")}
          </button>
        </div>

        <p className="mb-4 text-center text-xs text-dim">
          {mode === "official" ? t("auth.officialHint") : t("auth.codeHint")}
        </p>

        <form onSubmit={onSubmit} className="space-y-4">
          {mode === "official" ? (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-fg">{t("auth.email")}</label>
                <input
                  className="input-field"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("auth.emailPlaceholder")}
                  autoComplete="email"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-fg">{t("auth.password")}</label>
                <input
                  className="input-field"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                />
              </div>
            </>
          ) : (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-fg">{t("auth.accessCode")}</label>
              <input
                className="input-field"
                type="password"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder={t("auth.accessCodePlaceholder")}
                autoComplete="one-time-code"
                required
              />
            </div>
          )}

          {error && (
            <div className="rounded-[var(--radius-sm)] bg-critdim px-3 py-2 text-sm text-crit">{error}</div>
          )}

          <Btn type="submit" variant="primary" className="w-full py-3" disabled={loading || !canSubmit}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === "official" ? (
              <Shield className="h-4 w-4" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            {mode === "official" ? t("auth.loginOfficial") : t("auth.loginCode")}
          </Btn>
        </form>

        <p className="mt-6 text-center text-[11px] text-dim">
          {mode === "official" ? t("auth.demoHintOfficial") : t("auth.demoHintCode")}
        </p>

        <div className="mt-4 flex justify-center gap-2">
          {(["de", "en"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              className={`rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium ${lang === l ? "bg-beacondim text-beacon" : "text-dim"}`}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
