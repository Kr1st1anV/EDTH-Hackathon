import { NextResponse } from "next/server";
import { verifyDisabilityPassCode } from "@/lib/disabilityPass";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { passCode?: string; qrPayload?: string };
    const raw = (body.qrPayload ?? body.passCode ?? "").trim();
    if (!raw) {
      return NextResponse.json({ ok: false, error: "missing_pass" }, { status: 400 });
    }

    const verified = verifyDisabilityPassCode(raw);
    if (!verified) {
      return NextResponse.json({ ok: false, error: "invalid_pass" }, { status: 401 });
    }

    return NextResponse.json({ ok: true, verification: verified });
  } catch {
    return NextResponse.json({ ok: false, error: "bad_request" }, { status: 400 });
  }
}
