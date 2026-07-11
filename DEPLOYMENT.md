# BEACON Deployment Guide

Deploy BEACON as an **edge crisis portal** on care-bus hardware or municipal servers so citizens and commanders can coordinate during blackouts.

## Quick start (development)

```bash
cp .env.local.example .env.local
npm install
npm run dev
```

Open http://localhost:3000 — install as PWA (Add to Home Screen) for offline shell caching.

## Regional offline pack (before crisis)

1. Search your region on the map (e.g. Leipzig).
2. In **Command Actions → Offline region pack**, click **Save pack**.
3. The pack is stored in:
   - Browser IndexedDB (citizen device)
   - Server `.data/region-pack.json` (edge node)
   - Downloaded JSON file (share across devices)

During a blackout, citizens click **Load pack** to restore shelters, bunkers, and substations without internet.

## Docker edge node (care bus / Conterbase)

```bash
docker compose up -d --build
```

| Service | URL | Purpose |
|---------|-----|---------|
| BEACON app | http://localhost:3000 | Next.js standalone |
| nginx portal | http://localhost:8080 | Beacon Wi-Fi front door |

Data persists in Docker volume `beacon-data` (ingest queue, audit log, region pack).

### Environment

See `.env.local.example`:

- `OPENAI_API_KEY` — optional; mocks work offline
- `NINA_FEED_URL` — JSON array feed for MoWaS/NINA alerts
- `BEACON_DATA_DIR` — persistence path (default `.data`)

## Configuration per municipality

Edit `config/beacon.config.json`:

- `region`, `locale`, emergency numbers
- BBK constants (catchment, water, calories)
- Transit radar URL, OSRM endpoint

No code changes required for new deployments.

## API surface

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/region-pack` | GET/POST/PUT | Offline regional data bundle |
| `/api/audit` | GET/POST | Commander decision audit trail |
| `/api/alerts/nina` | GET/POST | Population alerting (NINA/MoWaS) |
| `/api/ingest` | GET/POST | SCADA, shelter, call-center events |
| `/api/status` | GET | Capability manifest |

## Human-in-the-loop command

- **Auto-Assist defaults OFF** — commanders approve every AI proposal.
- Every approve/dismiss is logged to `auditLog` (client + server).
- Export audit trail from Command Actions for post-crisis review.

## Post-crisis learning

1. Export audit log (`.txt`) from Command Actions.
2. Review which AI proposals were approved vs dismissed.
3. Tune `config/beacon.config.json` BBK constants and `lib/priority.ts` weights.
4. Do **not** enable live ML during active crises — learn between events.

## PWA (Plan B — no Docker)

Safari/Chrome → Share → **Add to Home Screen**. Service worker caches:

- App shell
- Map tiles
- Region pack API responses
- Cached walking routes (IndexedDB)

## Production checklist

- [ ] Pre-download regional pack for each deployment zone
- [ ] Set `NINA_FEED_URL` or wire MoWaS adapter
- [ ] Run Docker on care-bus hardware with Beacon Wi-Fi AP
- [ ] Commander SSO / API keys for ingest (replace demo in-memory auth)
- [ ] Test offline: airplane mode → Load pack → Guide me to nearest shelter
