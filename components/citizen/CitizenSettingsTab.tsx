"use client";

import { Minus, Plus } from "lucide-react";
import { useMemo } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useT } from "@/lib/i18n";
import OfflinePackCard from "@/components/panels/shared/OfflinePackCard";
import DisabilityPassScanner from "./DisabilityPassScanner";
import {
  DEFAULT_HOUSEHOLD,
  householdHeadcount,
  isDisabilityVerified,
  normalizeCitizenProfile,
} from "@/lib/vulnerability";
import type { HouseholdComposition } from "@/lib/types";
import type { VerifiedDisabilityPass } from "@/lib/disabilityPass";

function peopleCount(hh: HouseholdComposition) {
  return hh.adults + hh.children + hh.elderly;
}

function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 12,
  disableDecrease,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  disableDecrease?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-fg">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] border border-line bg-panel text-fg disabled:opacity-30"
          disabled={disableDecrease || value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          aria-label={`${label} decrease`}
        >
          <Minus className="h-4 w-4" />
        </button>
        <span className="tabular w-8 text-center text-base font-semibold">{value}</span>
        <button
          type="button"
          className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] border border-line bg-panel text-fg disabled:opacity-30"
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          aria-label={`${label} increase`}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default function CitizenSettingsTab() {
  const t = useT();
  const citizens = useAppStore((s) => s.citizens);
  const currentId = useAppStore((s) => s.currentCitizenId);
  const updateCitizen = useAppStore((s) => s.updateCitizen);
  const applyDisabilityPass = useAppStore((s) => s.applyDisabilityPass);
  const revokeDisabilityPass = useAppStore((s) => s.revokeDisabilityPass);

  const raw = citizens.find((c) => c.id === currentId) ?? citizens[0];
  const me = useMemo(() => (raw ? normalizeCitizenProfile(raw) : null), [raw]);
  const hh = me?.household ?? DEFAULT_HOUSEHOLD;
  const verified = me ? isDisabilityVerified(me) : false;
  const totalPeople = peopleCount(hh);

  if (!me) {
    return (
      <div className="surface-card py-10 text-center text-sm text-muted">
        {t("cit.settingsEmpty")}
      </div>
    );
  }

  const citizenId = me.id;

  function setHousehold(patch: Partial<HouseholdComposition>) {
    const next = { ...hh, ...patch };
    if (peopleCount(next) === 0) return;
    updateCitizen(citizenId, { household: next });
  }

  function minFor(field: keyof HouseholdComposition): number {
    if (field === "pets") return 0;
    if (totalPeople <= 1) return hh[field] as number;
    return 0;
  }

  return (
    <div className="fade-up space-y-6 pb-6">
      <div>
        <h2 className="text-lg font-semibold text-fg">{t("app.tab.settings")}</h2>
        <p className="mt-1 text-sm text-muted">{t("app.citizen.settingsHint")}</p>
      </div>

      <section className="surface-card space-y-4 p-4">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("app.profile")}</div>
        <label className="block text-sm text-muted" htmlFor="citizen-name">{t("cit.yourName")}</label>
        <input
          id="citizen-name"
          className="input-field"
          value={me.name}
          onChange={(e) => updateCitizen(citizenId, { name: e.target.value })}
          autoComplete="name"
        />
        <label className="block text-sm text-muted" htmlFor="citizen-phone">{t("cit.contactPhone")}</label>
        <input
          id="citizen-phone"
          className="input-field"
          type="tel"
          value={me.contactPhone ?? ""}
          onChange={(e) => updateCitizen(citizenId, { contactPhone: e.target.value })}
          placeholder={t("cit.contactPhonePlaceholder")}
          autoComplete="tel"
        />
      </section>

      <section className="surface-card p-4">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("cit.householdBreakdown")}</div>
        <p className="mt-1 text-xs text-dim">{t("cit.householdBreakdownHint")}</p>
        <div className="mt-3 divide-y divide-line">
          <Stepper
            label={t("cit.adults")}
            value={hh.adults}
            min={minFor("adults")}
            disableDecrease={totalPeople <= 1 && hh.adults > 0}
            onChange={(n) => setHousehold({ adults: n })}
          />
          <Stepper
            label={t("cit.children")}
            value={hh.children}
            min={minFor("children")}
            disableDecrease={totalPeople <= 1 && hh.children > 0}
            onChange={(n) => setHousehold({ children: n })}
          />
          <Stepper
            label={t("cit.elderly")}
            value={hh.elderly}
            min={minFor("elderly")}
            disableDecrease={totalPeople <= 1 && hh.elderly > 0}
            onChange={(n) => setHousehold({ elderly: n })}
          />
          <Stepper label={t("cit.pets")} value={hh.pets} onChange={(n) => setHousehold({ pets: n })} />
        </div>
        <div className="mt-4 rounded-[var(--radius-sm)] border border-line bg-panel2 px-3 py-2 text-sm text-muted">
          {t("cit.householdTotal", { n: householdHeadcount(hh) })}
          {hh.pets > 0 ? ` · ${t("cit.petsNote", { n: hh.pets })}` : ""}
        </div>
      </section>

      <section className="surface-card p-4">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">{t("cit.disabilities")}</div>
        <p className="mt-1 text-xs text-dim">{t("edc.sectionHint")}</p>
        <div className="mt-4">
          <DisabilityPassScanner
            verified={verified}
            passId={me.disabilityVerification?.passId}
            issuer={me.disabilityVerification?.issuer}
            entitlements={
              verified
                ? {
                    mobility: me.disabilities.mobility,
                    sensory: me.disabilities.sensory,
                    cognitive: me.disabilities.cognitive,
                  }
                : undefined
            }
            onVerified={(pass: VerifiedDisabilityPass) => applyDisabilityPass(citizenId, pass)}
            onRemove={() => revokeDisabilityPass(citizenId)}
          />
        </div>
      </section>

      <OfflinePackCard />
    </div>
  );
}
