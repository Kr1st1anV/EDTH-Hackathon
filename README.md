# BEACON — Mobile Care Network

**EUCIV Hackathon: "Mobile Care and Supply Units"** — public transport buses become mobile emergency shelters during a winter blackout. BEACON is the coordination software: an EOC cockpit that watches the city's live bus fleet, computes where help is needed, and dispatches care buses automatically — Uber for civil protection.

## Quickstart

```bash
npm install
cp .env.local.example .env.local   # add your OPENAI_API_KEY (optional — mocks work without it)
npm run dev                        # → http://localhost:3000
```

No key? Every AI feature falls back to realistic mock responses — the demo never crashes.

## The core idea

1. **Every public bus is a versatile mobile asset.** The map shows real live VBB/BVG vehicles (blue dots, open API). In command role, any real line bus can be **requisitioned** into the care fleet with one click.
2. **Care Points** are computed from need: population density, open supply requests, blackout severity. The command center creates them by clicking the map; the AI proposes them.
3. **The dispatcher** runs hands-off: best available bus (supply score 0–10) → drives to the point on real streets (OSRM) → serves (supplies drain, need falls) → empty → auto-returns to the HQ depot → refills → redeploys. Drivers get assignment pings.
4. **Central Heated Care Hubs**: high-need points get 2–3 networked buses — the official challenge scenario.
5. **Failure simulation**: click a real Berlin substation → "Simulate failure" → blackout zone + care points appear and the fleet responds end-to-end.

## Three roles (switch in the top bar)

- **Leitstelle (Command/EOC)** — live map, blackout polygon editor, broadcast alerts (optionally pinned to an area), AI decision support (bus loadout, lighthouse sites, blackout response plan), dispatch feed, failure simulation.
- **Bürger (Citizen)** — nearest help with walking ETA, photo-scan your supplies (AI computes safe days: 2 L water + 2000 kcal per person/day, BBK 10-day guideline), request supplies, create safe spaces, offline guide-me navigation.
- **Fahrer (Driver)** — one bus per driver, assignment pings, onboard systems (heating, Starlink, Wi-Fi, charging), loadout, resupply requests.

## Grounded in real concepts

- **BBK Katastrophenleuchttürme**: 2 lighthouses per Berlin district + surrounding towns, 3–4 km walking coverage, ~5–8k residents per site, ~1% assistance rate — the official planning numbers drive the UI and the AI prompts.
- **Conterbase C2/C8** container modules as fixed support points (charging lockers, satcom, signage).
- **Real Berlin bunkers** (Pankstraße, Fichtebunker, Humboldthain …) with real capacities.

## Open system

Consumes open interfaces and offers one: `GET /api/status` returns machine-readable capabilities. Live vehicles: [transport.rest](https://transport.rest) (VBB/BVG radar) · Routing: OSRM · Geocoding: Nominatim · Planning: OpenAI (`gpt-5-mini`, swap via `OPENAI_MODEL`). GTFS-RT / DB adapters are the intended next integrations.

## Stack & architecture

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · react-leaflet + leaflet.heat · Zustand (localStorage persist, key `beacon-state-v7`). No backend database — all state client-side (demo-first, offline-capable PWA), AI calls via server routes in `app/api/*` (key stays server-side). i18n: DE (default) / EN / ES / UA / FR in `lib/i18n.ts` — **all new user-facing strings must go through it**.

```
app/api/            inventory · recommend · loadout · lighthouse-suggest · blackout-plan · status
components/map/     MapView (layers, live VBB, LOD markers incl. 3D buses) · MapOverlay · markerIcons
components/panels/  government/ · citizen/ · driver/ · shared/ (BusList, DetailView)
lib/                types · seed (Berlin data) · status · i18n · ai (OpenAI wrapper) · utils
store/useAppStore.ts  the heart: state + tickBuses + the dispatcher
```

See **CONTEXT.md** for the full build history, decisions, and open TODOs.
