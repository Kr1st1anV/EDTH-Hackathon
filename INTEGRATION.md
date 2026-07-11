# BEACON Integration Guide (für Engineers)

BEACON nimmt Live-Events aus externen Systemen (SCADA, Unterkunfts-Verwaltung,
Callcenter, Sensorik) über eine einfache HTTP-Ingest-API an. Alles, was du
postest, erscheint innerhalb von ~5 Sekunden live im Cockpit — inklusive
automatischer Reaktion (Blackout-Zone, Bus-Dispatch, KI-Leuchtturm-Vorschläge).

Basis-URL (dev): `http://localhost:3000`

## Events pushen

### Umspannwerk-Ausfall melden (SCADA)
Löst die volle Ausfallkette aus: echte Gebietsgrenze wird geladen, Care Points
entstehen, der Dispatcher schickt Busse, die KI schlägt Ersatz-Leuchttürme vor.

```bash
curl -X POST http://localhost:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{"type":"substation-failure","name":"Umspannwerk Mitte"}'
```
`name` wird unscharf gegen die Umspannwerke der aktiven Region gematcht.

### Warnung ausspielen (Lagezentrum)
```bash
curl -X POST http://localhost:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{"type":"alert","severity":"crit","title":"Trinkwasser abkochen","message":"Druckabfall im Netz Nord. Wasser vor Gebrauch abkochen.","zone":"Nordstadt"}'
```
`severity`: `info | warn | crit`

### Belegung einer Unterkunft aktualisieren (Unterkunfts-System)
```bash
curl -X POST http://localhost:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{"type":"shelter-occupancy","name":"Pankstraße","occupancy":2100}'
```
`name` matcht unscharf gegen Leuchttürme/Schutzräume; ab 90 % Kapazität
wechselt der Status automatisch auf Warnung.

### Hilfe-Anfrage einspeisen (Callcenter / 115)
```bash
curl -X POST http://localhost:3000/api/ingest \
  -H 'content-type: application/json' \
  -d '{"type":"demand","lat":52.53,"lng":13.40,"category":"medical","label":"Insulin benötigt","urgency":"high"}'
```
`category`: `water | food | medical | power | warmth | light | hygiene | comms | other`
`urgency`: `low | medium | high`

## Events lesen (Polling)

```bash
curl 'http://localhost:3000/api/ingest?after=0'
```
Antwort: `{ latest: <seq>, events: [...] }` — das Cockpit selbst pollt so alle 5 s.

## Lagebild abrufen

`GET /api/status` liefert das maschinenlesbare Lagebild (Busse, Leuchttürme,
Zonen) für nachgelagerte Systeme.

## Grenzen (Demo-Stand)

- Persistenz unter `.data/` (ingest, audit, region-pack) — überlebt Server-Neustarts auf Edge-Nodes
- Keine Authentifizierung am Ingest — Produktion: API-Key/mTLS + Message-Broker
- Matching über Namen (fuzzy). Für Produktion: stabile IDs vereinbaren.

## Offline-Regionalpaket

```bash
curl -X POST http://localhost:3000/api/region-pack \
  -H 'content-type: application/json' \
  -d '{"city":{"name":"Berlin","center":[52.52,13.405],"zoom":11},"lighthouses":[],"substations":[],"containers":[],"blackoutZones":[],"reserveSites":[],"kritisSites":[],"depot":{"name":"Depot","pos":[52.52,13.405]}}'
```

## Audit-Trail

```bash
curl http://localhost:3000/api/audit
```

## NINA/MoWaS

```bash
curl http://localhost:3000/api/alerts/nina
```
