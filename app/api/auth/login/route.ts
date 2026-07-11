import { NextResponse } from "next/server";
import { randomUUID } from "crypto";

const DEFAULT_EMAIL = "commander@leitstelle.de";
const DEFAULT_PASSWORD = "leitstelle2026";
const DEFAULT_ACCESS_CODE = "beacon-access-2026";

type LoginBody = {
  method?: "official" | "code";
  email?: string;
  password?: string;
  accessCode?: string;
};

function officialCredentials() {
  return {
    email: (process.env.BEACON_COMMANDER_EMAIL ?? DEFAULT_EMAIL).toLowerCase(),
    password: process.env.BEACON_COMMANDER_PASSWORD ?? DEFAULT_PASSWORD,
  };
}

function accessCode() {
  return process.env.BEACON_ACCESS_CODE ?? DEFAULT_ACCESS_CODE;
}

function nameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? email;
  return local
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as LoginBody;
    const method = body.method ?? (body.accessCode ? "code" : "official");

    let sessionName = "Leitstelle";

    let ok = false;
    if (method === "code") {
      const code = body.accessCode?.trim() ?? "";
      ok = !!code && code === accessCode();
      sessionName = "Access code user";
    } else {
      const email = body.email?.trim().toLowerCase() ?? "";
      const password = body.password ?? "";
      const expected = officialCredentials();
      ok = !!email && !!password && email === expected.email && password === expected.password;
      if (ok) sessionName = nameFromEmail(email);
    }

    if (!ok) {
      return NextResponse.json({ ok: false, error: "invalid_credentials" }, { status: 401 });
    }

    const session = {
      id: `cmd-${randomUUID().slice(0, 8)}`,
      name: sessionName,
      loggedInAt: Date.now(),
      authMethod: method,
    };

    return NextResponse.json({ ok: true, session });
  } catch {
    return NextResponse.json({ ok: false, error: "bad_request" }, { status: 400 });
  }
}
