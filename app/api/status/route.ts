import { BEACON_CONFIG } from "@/lib/beaconConfig";

export const runtime = "nodejs";

export async function GET() {
  return Response.json({
    name: "BEACON — Mobile Care Network",
    version: "0.2.0",
    status: "operational",
    config: {
      region: BEACON_CONFIG.region,
      locale: BEACON_CONFIG.locale,
      edgeMode: BEACON_CONFIG.offline.edgeMode,
    },
    openInterfaces: [
      { id: "vbb-radar", kind: "consumes", provider: "VBB/BVG transport.rest", url: "https://v6.bvg.transport.rest/radar", purpose: "live public-transport vehicles (requisitionable care buses)" },
      { id: "osrm", kind: "consumes", provider: "Project OSRM", url: BEACON_CONFIG.integrations.osrm, purpose: "street routing for dispatched fleet buses" },
      { id: "nominatim", kind: "consumes", provider: "OpenStreetMap Nominatim", url: "https://nominatim.openstreetmap.org", purpose: "region geocoding / demo relocation" },
      { id: "openai", kind: "consumes", provider: "OpenAI", url: "https://api.openai.com", purpose: "blackout response planning & site proposals" },
      { id: "nina", kind: "consumes", provider: "NINA/MoWaS", url: "/api/alerts/nina", purpose: "population alerting" },
      { id: "region-pack", kind: "offers", provider: "BEACON", url: "/api/region-pack", purpose: "offline regional shelter/infrastructure bundle" },
      { id: "audit", kind: "offers", provider: "BEACON", url: "/api/audit", purpose: "commander decision audit trail" },
      { id: "gtfs-rt", kind: "planned", provider: "GTFS-RT feeds", purpose: "nationwide vehicle positions beyond Berlin" },
      { id: "db", kind: "planned", provider: "Deutsche Bahn APIs", purpose: "rail-replacement & long-distance assets" },
      { id: "sms-cb", kind: "planned", provider: "SMS Cell Broadcast", purpose: "population alerting without internet" },
    ],
    endpoints: [
      { method: "GET", path: "/api/status", purpose: "this document" },
      { method: "GET", path: "/api/region-pack", purpose: "stored offline regional pack" },
      { method: "POST", path: "/api/region-pack", purpose: "export & store regional pack" },
      { method: "GET", path: "/api/audit", purpose: "commander decision audit log" },
      { method: "POST", path: "/api/audit", purpose: "append audit entry" },
      { method: "GET", path: "/api/alerts/nina", purpose: "NINA/MoWaS population alerts" },
      { method: "POST", path: "/api/ingest", purpose: "external SCADA/shelter/call-center events" },
      { method: "POST", path: "/api/blackout-plan", purpose: "AI response plan for a blackout zone" },
      { method: "POST", path: "/api/lighthouse-suggest", purpose: "AI lighthouse site proposals" },
      { method: "POST", path: "/api/coordinate", purpose: "AI incident coordinator (human approves)" },
      { method: "POST", path: "/api/brief", purpose: "citizen/command decision briefs" },
    ],
  });
}
