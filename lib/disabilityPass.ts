/** EU European Disability Card (EDC) — demo verification (production: national IdP / EDC registry). */

export interface DisabilityPassEntitlements {
  mobility: boolean;
  sensory: boolean;
  cognitive: boolean;
}

export interface VerifiedDisabilityPass {
  passId: string;
  country: string;
  issuer: string;
  entitlements: DisabilityPassEntitlements;
  verifiedAt: number;
}

const DEMO_REGISTRY: Record<
  string,
  { issuer: string; country: string; entitlements: DisabilityPassEntitlements }
> = {
  "EU-DC-DE-10000001": {
    issuer: "Land Berlin — EDC",
    country: "DE",
    entitlements: { mobility: true, sensory: false, cognitive: false },
  },
  "EU-DC-DE-10000002": {
    issuer: "Bundesagentur — EDC",
    country: "DE",
    entitlements: { mobility: false, sensory: true, cognitive: true },
  },
  "EU-DC-DE-12345678": {
    issuer: "Demo EDC Registry",
    country: "DE",
    entitlements: { mobility: true, sensory: true, cognitive: false },
  },
};

const PASS_RE = /^EU-DC-([A-Z]{2})-(\d{8})$/;

function entitlementsFromFlags(flags: string): DisabilityPassEntitlements {
  const u = flags.toUpperCase();
  return {
    mobility: u.includes("M"),
    sensory: u.includes("S"),
    cognitive: u.includes("C"),
  };
}

/** Parse QR payload from an EU disability card (JSON or compact string). */
export function parseDisabilityPassPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (PASS_RE.test(trimmed)) return trimmed.toUpperCase();

  if (trimmed.startsWith("EDC:")) {
    const parts = trimmed.split(":");
    if (parts.length >= 3) {
      const country = parts[1]?.toUpperCase();
      const id = parts[2]?.padStart(8, "0");
      if (country && id) return `EU-DC-${country}-${id}`;
    }
  }

  try {
    const j = JSON.parse(trimmed) as {
      type?: string;
      country?: string;
      id?: string;
      m?: string | number;
      s?: string | number;
      c?: string | number;
    };
    if ((j.type === "EU-DC" || j.type === "EDC") && j.country && j.id) {
      return `EU-DC-${j.country.toUpperCase()}-${String(j.id).padStart(8, "0")}`;
    }
  } catch {
    /* not JSON */
  }

  return null;
}

export function verifyDisabilityPassCode(passCode: string): VerifiedDisabilityPass | null {
  const normalized = parseDisabilityPassPayload(passCode);
  if (!normalized) return null;

  const m = PASS_RE.exec(normalized);
  if (!m) return null;

  const [, country, num] = m;
  const demo = DEMO_REGISTRY[normalized];
  if (demo) {
    return {
      passId: normalized,
      country: demo.country,
      issuer: demo.issuer,
      entitlements: demo.entitlements,
      verifiedAt: Date.now(),
    };
  }

  // Demo: any well-formed pass ending in even digit gets mobility; odd gets sensory
  const last = Number(num.slice(-1));
  return {
    passId: normalized,
    country,
    issuer: `${country} National EDC Registry (demo)`,
    entitlements: {
      mobility: last % 2 === 0,
      sensory: last % 2 === 1,
      cognitive: last >= 5,
    },
    verifiedAt: Date.now(),
  };
}

export function entitlementsToDisabilityProfile(e: DisabilityPassEntitlements) {
  const any = e.mobility || e.sensory || e.cognitive;
  return {
    enabled: any,
    mobility: e.mobility,
    sensory: e.sensory,
    cognitive: e.cognitive,
    notes: "",
  };
}
