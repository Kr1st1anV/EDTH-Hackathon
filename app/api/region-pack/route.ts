import { NextRequest, NextResponse } from "next/server";
import { buildRegionPack, packFileName, validateRegionPack } from "@/lib/regionPack";
import { loadRegionPackFile, saveRegionPackFile } from "@/lib/serverPersist";
import type { RegionPackExportInput } from "@/lib/regionPack";

export const runtime = "nodejs";

/** GET — return edge-stored pack or 404 */
export async function GET() {
  const stored = await loadRegionPackFile();
  if (!stored) {
    return NextResponse.json({ ok: false, error: "No region pack stored on this node" }, { status: 404 });
  }
  const pack = validateRegionPack(stored);
  if (!pack) return NextResponse.json({ ok: false, error: "Invalid stored pack" }, { status: 500 });
  return NextResponse.json({ ok: true, pack, fileName: packFileName(pack.manifest.region) });
}

/** POST — export pack from client state snapshot or store on edge node */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | (RegionPackExportInput & { store?: boolean })
    | null;
  if (!body?.city?.name) {
    return NextResponse.json({ ok: false, error: "city.name required" }, { status: 400 });
  }
  const pack = buildRegionPack(body);
  pack.manifest.byteSize = JSON.stringify(pack).length;

  if (body.store !== false) {
    await saveRegionPackFile(pack);
  }

  return NextResponse.json({
    ok: true,
    pack,
    fileName: packFileName(pack.manifest.region),
    byteSize: pack.manifest.byteSize,
  });
}

/** PUT — upload a pre-built pack to the edge node */
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const pack = validateRegionPack(body);
  if (!pack) return NextResponse.json({ ok: false, error: "Invalid region pack" }, { status: 400 });
  await saveRegionPackFile(pack);
  return NextResponse.json({ ok: true, region: pack.manifest.region });
}
