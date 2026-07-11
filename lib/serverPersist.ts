import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import type { AuditEntry } from "@/lib/auditLog";
import type { IngestEvent } from "@/app/api/ingest/route";

const DATA_DIR = process.env.BEACON_DATA_DIR ?? path.join(process.cwd(), ".data");

interface PersistedIngest {
  seq: number;
  queue: IngestEvent[];
}

interface PersistedAudit {
  entries: AuditEntry[];
}

async function ensureDir() {
  await mkdir(DATA_DIR, { recursive: true });
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(path.join(DATA_DIR, file), "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(file: string, data: unknown) {
  await ensureDir();
  await writeFile(path.join(DATA_DIR, file), JSON.stringify(data, null, 2), "utf8");
}

export async function loadIngestQueue(): Promise<PersistedIngest> {
  return readJson<PersistedIngest>("ingest.json", { seq: 0, queue: [] });
}

export async function saveIngestQueue(data: PersistedIngest) {
  await writeJson("ingest.json", data);
}

export async function loadAuditLog(): Promise<PersistedAudit> {
  return readJson<PersistedAudit>("audit.json", { entries: [] });
}

export async function appendAuditEntry(entry: AuditEntry) {
  const data = await loadAuditLog();
  data.entries.unshift(entry);
  if (data.entries.length > 500) data.entries.length = 500;
  await writeJson("audit.json", data);
}

export async function loadRegionPackFile(): Promise<unknown | null> {
  return readJson<unknown | null>("region-pack.json", null);
}

export async function saveRegionPackFile(pack: unknown) {
  await writeJson("region-pack.json", pack);
}
