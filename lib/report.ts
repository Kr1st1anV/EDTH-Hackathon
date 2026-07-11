import type {
  BlackoutZone,
  CarePoint,
  Bus,
  DemandRequest,
  BlackSpot,
  Lighthouse,
  ContainerUnit,
  SupplyCategory,
} from "./types";
import { pointInPolygon } from "./utils";
import { hubTargetFor } from "./priority";
import { hubState } from "./status";
import { SIM_DEMAND_LABEL } from "./scenarios";

// ============================================================
// Staff work (FwDV 100): BEACON collects information that would
// otherwise not exist, EXTRAPOLATES it and turns it into concrete,
// justified action recommendations — the humans in the Stab decide.
// Paper stays the operating system: everything prints.
// ============================================================

/** share of affected households that actively registers needs in the
    first hours — the basis for extrapolating what citizens report */
export const REGISTRATION_RATE = 0.06;

export interface NeedEstimate {
  category: SupplyCategory;
  label: string;
  registered: number; // requests actually reported
  estimated: number; // extrapolated total across the area
}

/** extrapolate registered needs to the whole affected population:
    you never hear from everyone, but you can make an informed call */
export function extrapolateNeeds(demand: DemandRequest[]): NeedEstimate[] {
  const byCat = new Map<SupplyCategory, number>();
  for (const d of demand) {
    if (d.resolved) continue;
    byCat.set(d.category, (byCat.get(d.category) ?? 0) + (d.count ?? 1));
  }
  return [...byCat.entries()]
    .map(([category, registered]) => ({
      category,
      label: SIM_DEMAND_LABEL[category],
      registered,
      estimated: Math.round(registered / REGISTRATION_RATE),
    }))
    .sort((a, b) => b.registered - a.registered);
}

export interface Recommendation {
  priority: "crit" | "warn" | "info";
  text: string;
  reason: string; // the data justification — every proposal is grounded
}

export interface ReportInput {
  blackoutZones: BlackoutZone[];
  carePoints: CarePoint[];
  buses: Bus[];
  demand: DemandRequest[];
  blackSpots: BlackSpot[];
  lighthouses: Lighthouse[];
  containers: ContainerUnit[];
}

/** deterministic, data-backed action recommendations for the Stab —
    proposals with justification, never automatic execution */
export function computeRecommendations(st: ReportInput): Recommendation[] {
  const recs: Recommendation[] = [];
  const now = Date.now();

  for (const z of st.blackoutZones) {
    const inZone = (p: [number, number]) => pointInPolygon(p, z.polygon);
    const zoneName = z.name.split(" — ")[0];

    // hub coverage vs. BBK lighthouse maths
    const hubs = st.carePoints.filter(
      (c) => c.isHub && c.status !== "served" && inZone(c.pos),
    );
    const target = hubTargetFor(z.populationEst);
    if (hubs.length < target) {
      recs.push({
        priority: "crit",
        text: `${target - hubs.length} weitere Care Hub(s) in „${zoneName}“ einrichten`,
        reason: `BBK-Richtwert ~1 Versorgungspunkt je 10.000 Betroffene: ${z.populationEst.toLocaleString("de-DE")} Betroffene → Soll ${target}, vorhanden ${hubs.length}. Berlin-Lehre: Leuchtturm-Aktivierung kam 12 h zu spät, weil der Bedarf nicht sichtbar war.`,
      });
    }

    // unstaffed hubs
    const unstaffed = hubs.filter((c) => c.servedBy.length === 0);
    if (unstaffed.length > 0) {
      recs.push({
        priority: "crit",
        text: `Busse zu ${unstaffed.map((c) => `„${c.name}“`).join(", ")} entsenden`,
        reason: `${unstaffed.length} eingerichtete(r) Hub(s) ohne Besatzung; erwarteter Andrang dort ${unstaffed.reduce((n, c) => n + c.needScore, 0).toLocaleString("de-DE")} Personen.`,
      });
    }

    // medical cluster
    const medical = st.demand
      .filter((d) => !d.resolved && d.category === "medical" && inZone(d.pos))
      .reduce((n, d) => n + (d.count ?? 1), 0);
    if (medical >= 2) {
      recs.push({
        priority: "crit",
        text: `Rettungsdienst und Kliniken für „${zoneName}“ vorwarnen`,
        reason: `${medical} registrierte medizinische Anfragen ≙ hochgerechnet ~${Math.round(medical / REGISTRATION_RATE)} Betroffene mit medizinischem Bedarf (Melderate ${Math.round(REGISTRATION_RATE * 100)} %).`,
      });
    }

    // no patrol in an active zone
    const patrols = st.buses.filter((b) => b.roamZoneId === z.id).length;
    if (patrols === 0) {
      recs.push({
        priority: "warn",
        text: `Patrouille in „${zoneName}“ einrichten`,
        reason: `Kein Fahrzeug bestreift das Gebiet; verstreute Anfragen und immobile Personen bleiben sonst unentdeckt.`,
      });
    }
  }

  // black spots without recent visit
  const overdue = st.blackSpots.filter(
    (b) => !b.lastVisit || now - b.lastVisit > 240_000,
  );
  if (overdue.length > 0) {
    recs.push({
      priority: "warn",
      text: `Kontakt zu ${overdue.map((b) => `„${b.name}“`).join(", ")} herstellen`,
      reason: `${overdue.length} markierte(r) Ort(e) mit immobilen Personen ohne Kontakt seit >4 min — diese Menschen erreichen keinen Hub aus eigener Kraft.`,
    });
  }

  // resupply
  const lowSupply = st.buses.filter(
    (b) => b.status !== "offline" && b.loadout.reduce((n, i) => n + i.quantity, 0) < 10,
  ).length;
  if (lowSupply >= 2) {
    recs.push({
      priority: "info",
      text: `Nachschub am Depot vorbereiten (${lowSupply} Fahrzeuge fast leer)`,
      reason: `Vorratsstand der Flotte sinkt; gestaffelte Depot-Läufe vermeiden gleichzeitige Ausfälle an den Hubs.`,
    });
  }

  const order = { crit: 0, warn: 1, info: 2 } as const;
  return recs.sort((a, b) => order[a.priority] - order[b.priority]).slice(0, 8);
}

// ---- printable situation report (the Stab works on paper) -----------------

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildLageberichtHtml(
  st: ReportInput & {
    city: { name: string };
    journal: { ts: number; text: string }[];
  },
): string {
  const now = new Date();
  const recs = computeRecommendations(st);
  const needs = extrapolateNeeds(st.demand);
  const hubs = st.carePoints.filter((c) => c.isHub);
  const deployed = st.buses.filter((b) => b.status === "deployed").length;
  const enroute = st.buses.filter((b) => b.status === "enroute").length;
  const standby = st.buses.filter((b) => b.status === "standby").length;
  const affected = st.blackoutZones.reduce((n, z) => n + z.populationEst, 0);

  const HUB_STATE_DE: Record<string, string> = {
    setup: "Aufbau",
    operational: "betriebsbereit",
    atCapacity: "ausgelastet",
    resupply: "Nachversorgung nötig",
    teardown: "Rückbau",
    closed: "geschlossen",
  };

  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>BEACON Lagebericht</title>
<style>
  body{font:12px/1.5 -apple-system,system-ui,sans-serif;color:#111;margin:32px;max-width:720px}
  h1{font-size:18px;margin:0}
  h2{font-size:13px;text-transform:uppercase;letter-spacing:.06em;border-bottom:1.5px solid #111;padding-bottom:3px;margin:22px 0 8px}
  table{width:100%;border-collapse:collapse;font-size:12px}
  td,th{border:1px solid #999;padding:4px 8px;text-align:left;vertical-align:top}
  th{background:#f0f0f0}
  .meta{color:#555;font-size:11px;margin-top:2px}
  .rec{margin:0 0 10px;padding-left:0;list-style:none}
  .rec li{margin-bottom:9px}
  .box{display:inline-block;width:12px;height:12px;border:1.5px solid #111;margin-right:8px;vertical-align:-2px}
  .prio{font-weight:700;text-transform:uppercase;font-size:10px;letter-spacing:.05em}
  .p-crit{color:#b91c1c}.p-warn{color:#b45309}.p-info{color:#555}
  .reason{color:#444;font-size:11px;margin-left:20px}
  .footer{margin-top:26px;color:#666;font-size:10px;border-top:1px solid #ccc;padding-top:6px}
  @media print{body{margin:12mm}}
</style></head><body>
<h1>BEACON — Lagebericht ${esc(st.city.name)}</h1>
<div class="meta">Stand: ${now.toLocaleString("de-DE")} · Führungsvorgang nach FwDV 100 (Lagefeststellung → Planung → Befehlsgebung → Kontrolle) · zur Vorlage im Stab</div>

<h2>1. Schadenlage</h2>
${
  st.blackoutZones.length === 0
    ? "<p>Keine aktiven Schadensgebiete.</p>"
    : `<table><tr><th>Gebiet</th><th>Betroffene (geschätzt)</th><th>seit</th></tr>${st.blackoutZones
        .map(
          (z) =>
            `<tr><td>${esc(z.name)}</td><td>~${z.populationEst.toLocaleString("de-DE")}</td><td>${new Date(z.since).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr</td></tr>`,
        )
        .join("")}</table>
<p>Gesamt: ~${affected.toLocaleString("de-DE")} Personen betroffen.</p>`
}

<h2>2. Bedarfslage — hochgerechnet aus Bürgermeldungen</h2>
<div class="meta">Annahme: ~${Math.round(REGISTRATION_RATE * 100)} % der betroffenen Haushalte melden aktiv (Terminal, App, Care-Bus). Die Hochrechnung macht den GESAMT-Bedarf sichtbar, bevor er eskaliert.</div>
${
  needs.length === 0
    ? "<p>Keine offenen Bedarfsmeldungen.</p>"
    : `<table><tr><th>Kategorie</th><th>gemeldet</th><th>hochgerechnet</th></tr>${needs
        .map(
          (n) =>
            `<tr><td>${esc(n.label)}</td><td>${n.registered}</td><td><b>~${n.estimated.toLocaleString("de-DE")}</b></td></tr>`,
        )
        .join("")}</table>`
}

<h2>3. Eigene Lage — einsatzbereites Material</h2>
<table>
<tr><th>Mittel</th><th>Status</th></tr>
<tr><td>Care-Busse (${st.buses.length})</td><td>${deployed} im Einsatz · ${enroute} auf Anfahrt · ${standby} bereit</td></tr>
<tr><td>Care Hubs (${hubs.length})</td><td>${
    hubs.length === 0
      ? "—"
      : hubs
          .map((c) => `${esc(c.name)}: ${HUB_STATE_DE[hubState(c, st.buses)]} (${c.servedBy.length}/3)`)
          .join(" · ")
  }</td></tr>
<tr><td>Leuchttürme / Schutzräume</td><td>${st.lighthouses.length} Standorte</td></tr>
<tr><td>Conterbase-Module</td><td>${st.containers.length}</td></tr>
<tr><td>Black Spots (immobile Personen)</td><td>${st.blackSpots.length} markiert</td></tr>
</table>
<div class="meta">Hinweis: Fahrzeuge unterstehen ggf. der Verkehrsleitstelle — Werte = verfügbares, nicht kontrolliertes Material.</div>

<h2>4. Handlungsempfehlungen — zum Abarbeiten</h2>
${
  recs.length === 0
    ? "<p>Keine offenen Empfehlungen — Lage stabil.</p>"
    : `<ul class="rec">${recs
        .map(
          (r) =>
            `<li><span class="box"></span><span class="prio p-${r.priority}">[${r.priority === "crit" ? "SOFORT" : r.priority === "warn" ? "ZEITNAH" : "PLANUNG"}]</span> ${esc(r.text)}<div class="reason">Begründung: ${esc(r.reason)}</div></li>`,
        )
        .join("")}</ul>`
}

<h2>5. Einsatztagebuch (Auszug)</h2>
${
  st.journal.length === 0
    ? "<p>—</p>"
    : `<table>${st.journal
        .slice(0, 14)
        .map(
          (j) =>
            `<tr><td style="width:70px">${new Date(j.ts).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</td><td>${esc(j.text)}</td></tr>`,
        )
        .join("")}</table>`
}

<div class="footer">BEACON Mobile Care Network — bringt Informationen zusammen, die sonst nicht existieren. Entscheidung und Verantwortung: der Stab (Human in the Loop).</div>
<script>window.onload=function(){window.print()}</script>
</body></html>`;
}

/** open the report in a new window and trigger the print dialog */
export function printLagebericht(
  st: ReportInput & { city: { name: string }; journal: { ts: number; text: string }[] },
) {
  const w = window.open("", "_blank", "width=820,height=900");
  if (!w) return;
  w.document.write(buildLageberichtHtml(st));
  w.document.close();
}
