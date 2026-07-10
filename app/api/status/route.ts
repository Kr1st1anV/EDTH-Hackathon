// Public integration surface: proof that BEACON is an open system other
// services can plug into. Honest and small — lists the open interfaces the
// demo already consumes plus the adapters planned next.
export const runtime = "nodejs";

export async function GET() {
  return Response.json({
    name: "BEACON — Mobile Care Network",
    version: "0.1.0",
    status: "operational",
    openInterfaces: [
      { id: "vbb-radar", kind: "consumes", provider: "VBB/BVG transport.rest", url: "https://v6.bvg.transport.rest/radar", purpose: "live public-transport vehicles (requisitionable care buses)" },
      { id: "osrm", kind: "consumes", provider: "Project OSRM", url: "https://router.project-osrm.org", purpose: "street routing for dispatched fleet buses" },
      { id: "nominatim", kind: "consumes", provider: "OpenStreetMap Nominatim", url: "https://nominatim.openstreetmap.org", purpose: "region geocoding / demo relocation" },
      { id: "openai", kind: "consumes", provider: "OpenAI", url: "https://api.openai.com", purpose: "blackout response planning & site proposals" },
      { id: "gtfs-rt", kind: "planned", provider: "GTFS-RT feeds", purpose: "nationwide vehicle positions beyond Berlin" },
      { id: "db", kind: "planned", provider: "Deutsche Bahn APIs", purpose: "rail-replacement & long-distance assets" },
      { id: "sms-cb", kind: "planned", provider: "SMS Cell Broadcast", purpose: "population alerting without internet" },
    ],
    endpoints: [
      { method: "GET", path: "/api/status", purpose: "this document" },
      { method: "POST", path: "/api/blackout-plan", purpose: "AI response plan for a blackout zone" },
      { method: "POST", path: "/api/lighthouse-suggest", purpose: "AI lighthouse site proposals" },
      { method: "POST", path: "/api/loadout", purpose: "AI bus loadout optimisation" },
      { method: "POST", path: "/api/recommend", purpose: "citizen stock-up recommendations" },
      { method: "POST", path: "/api/inventory", purpose: "photo-based household inventory scan" },
    ],
  });
}
