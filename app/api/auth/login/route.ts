import { NextResponse } from "next/server";
import { randomUUID } from "crypto";

const DEFAULT_PIN = "leitstelle2026";
const DEFAULT_ACCESS_CODE = "beacon-access-2026";

type LoginBody = {
  method?: "official" | "code";
  pin?: string;
  accessCode?: string;
  name?: string;
};

function validCodes(): { official: string; access: string } {
  return {
    official: process.env.BEACON_COMMANDER_PIN ?? DEFAULT_PIN,
    access: process.env.BEACON_ACCESS_CODE ?? DEFAULT_ACCESS_CODE,
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as LoginBody;
    const method = body.method ?? (body.accessCode ? "code" : "official");
    const codes = validCodes();

    let ok = false;
    if (method === "code") {
      const accessCode = body.accessCode?.trim() ?? "";
      ok = !!accessCode && accessCode === codes.access;
    } else {
      const pin = body.pin?.trim() ?? "";
      ok = !!pin && pin === codes.official;
    }

    if (!ok) {
      return NextResponse.json({ ok: false, error: "invalid_credentials" }, { status: 401 });
    }

    const name =
      body.name?.trim() ||
      (method === "code" ? "Access code user" : "Leitstelle");

    const session = {
      id: `cmd-${randomUUID().slice(0, 8)}`,
      name,
      loggedInAt: Date.now(),
      authMethod: method,
    };

    return NextResponse.json({ ok: true, session });
  } catch {
    return NextResponse.json({ ok: false, error: "bad_request" }, { status: 400 });
  }
}
