# Hackathon Defense — Mobile Care & Supply Units

## ✅ BUILD STATUS — "BEACON" MVP läuft

**Ort:** `~/Desktop/APP/beacon` · **Start:** `npm run dev --prefix beacon` → http://localhost:3000
**Stack:** Next.js 16 + React 19 + TS + Tailwind v4 + react-leaflet (Esri-Satellit) + Zustand (localStorage-persist)

**UI-Redesign nach Feedback (9. Juli, neuer Claude-Account):** Weiß/Schwarz-Minimal statt dunklem NATO-Look — Rot nur für Kritisches, Grün nur für Create-/Primär-Buttons, alle Emojis raus (Lucide-Icons, 16px grau) · Bus-first: linkes Panel = Bus-Liste nearest-first mit "Deployable"-Tag (Gov + Citizen), Citizen oben "Nearest help" (Bus + Lighthouse/Shelter mit Distanz) · Citizen rechts = "My supplies"-Menü (Safe-Days-Meter, Foto-Scan grün, manuelles Hinzufügen) · **Neu: Shelter/Bunker** als dritter Lighthouse-Typ (3 geseedet: Schutzraum Nord/Mitte, Tiefbunker Süd), eckige dunkelgraue Marker · localStorage-Key jetzt `beacon-state-v2`. tsc + eslint clean. Custom Agent gesichert: `beacon/.claude/agents/hackathon-engineer.md`.

**Feedback-Runde 2+3 (Nacht 9./10. Juli, alles verifiziert):** Heatmap = weiche Multicolor-ZONEN (Punkte verschmelzen flächig) · BBK-Pin orange/freundlich (blaues Dreieck), alle Marker eindeutig (Bus/Haus/Bunker/Container) · Busse fahren via OSRM auf echten Straßen, 2 Patrouillen-Routen (BUS-03 Nord–Süd, BUS-05 Schutzraum-Loop) · CARE→BUS-01…06 · Driver fest an einen Bus gebunden (Demo-Select unten) · Basemap Satellit/Standard umschaltbar · Population-Layer (Heatmap + Cluster-Zahlen) · KI-Standortvorschläge als Marker auf Karte mit Approve/Dismiss · Google-Maps-Navigation + Offline-Navigation ("Guide me": OSRM-Route gecacht, offline Luftlinie+Kompass) · 4 Conterbase-Module (C2 Smart/C8 Max, Lade-Schließfächer-Stats) strategisch platziert · Leuchttürme/Bunker strategisch (Rathaus, Hbf, Schule, Kreuzungen). **KI läuft ECHT über OpenAI** (`OPENAI_API_KEY` in `.env.local`, Modell gpt-5-mini, reasoning minimal = kostensparend; getestet: recommend + lighthouse-suggest liefern echte Antworten). localStorage-Key `beacon-state-v4`. **Geparkt für später:** Flut-/Höhenkarte, Simulationsbereich.

**Paket 3 (Nacht 10. Juli, verifiziert):** Nordhaven → **echtes Berlin** (Zoom 11, ganze Stadt) · **Live-VBB-Busse ECHT** via v6.bvg.transport.rest/radar (alle 20 s, Viewport-BBox, blaue Punkte mit sanfter Bewegung, ab Zoom 14 Liniennummer; Gov-Stat "Public buses live in view") · **2 Leuchttürme pro Bezirk (24) + 6 Umland** (Hohen Neuendorf, Ahrensfelde, Schönefeld, Potsdam, Teltow, Falkensee) an echten öffentlichen Gebäuden, klein bei weitem Zoom · **BBK-Zahlen integriert** (3–4 km fußläufig, 5–8k EW/Leuchtturm, 1 % Hilfsbedarf — in DetailView, Gov-Stats und KI-Prompts) · **Blackout-Editor**: Polygon klicken → benennen → `/api/blackout-plan` (strukturiert) schlägt Leuchtturm-Aktivierungen + Conterbase-Platzierungen vor → Approve/Dismiss erzeugt echte Assets · Heatmap-Flacker-Bug gefixt (leaflet.heat Frame-Leak + Layer-Update statt Neuaufbau), Icons gecacht → ruhiges App-Gefühl. localStorage `beacon-state-v5`. BBK-PDF-Extrakt: `bbk.txt` im Session-Scratchpad (121 S.).

**Fertig & getestet (Basis):**
- 3 Rollen umschaltbar: **Command (EOC)** · **Citizen** · **Bus Driver**
- Karte: Busse, Leuchttürme (offiziell/Bürger/Bunker), Demand-Heatmap, Blackout-Zonen, Layer-Toggles, Basemap-Switch
- **KI echt via OpenAI** (`OPENAI_API_KEY` in `.env.local`, gpt-5-mini): Foto→Inventar+Safe-Days, Empfehlungen, Loadout, Standortvorschläge, Blackout-Plan — **Mock-Fallback** überall, Demo crasht nie
- Bürger: Help Create · Help Ask · Guide-me-Routing (OSRM, offline-fähig) · Google-Maps-Link
- Warnsystem cross-role ✓ · Offline-SW ✓

## ✅ FEEDBACK-RUNDE 4 (Fr 10.07.) — UMGESETZT & im Browser verifiziert
1. ✅ **Echte Zahlen:** 49 registrierte Haushalte (133 Personen, deterministisch in den Blackout-Bezirken generiert) · Blackout-Zonen jetzt 41,8k/29,4k/26,1k Betroffene (Polygonfläche × 12k EW/km²) · Blackout-Editor rechnet mit 12k/km²
2. ✅ **Request-Spam-Fix:** gleicher Bürger + gleiche Kategorie = EIN wachsender roter Punkt mit Zähler (5× klicken → count 5, verifiziert) · **„Meine Anfragen zurücksetzen"** im Bürger-Panel · **Demo-Reset-Knopf** in der Topbar (setzt alles inkl. Region zurück)
3. ✅ **Fliegende blaue Punkte gefixt:** Ursache war ID-Kollision (2 Fahrzeuge gleicher Linie teilten einen Marker) → nur noch tripId-basiert; Gleit-Transition 16 s ≈ kontinuierliche Bewegung zwischen Radar-Polls
4. ✅ Bus-Klick fliegt jetzt zum Bus (Karte + Listen) · rote Populations-Cluster-Badges entfernt (Heat bleibt)
5. ✅ **Zoom-LOD:** weit = Punkte · ab Zoom 13 = Icon + Liniennummer · ab Zoom 16 = **animierte 3D-Seitenansicht-Busse** (drehende Räder + Wippen beim Fahren; BVG blau mit N5/N40/M…, Flotte in Statusfarbe mit BUS-XX) — Screenshot am Roten Rathaus verifiziert
6. ✅ **Leitstelle links entrümpelt:** 4 große Kacheln (Busse/Versorgte/Betroffene/Gefährdete) + 1 leise Sekundärzeile, alles Deutsch
7. ✅ **Sprachwahl DE·EN·ES·UA·FR** in Topbar (links von Online), ~95 Keys, KI-Antworten (Scan-Summary + Empfehlungen) antworten in gewählter Sprache. **Lücke:** GovRight (Command Actions), DetailView, Blackout-Editor-Texte noch Englisch → Runde 5
8. ✅ **7 echte Bunker:** + Mehrzweckanlage Pankstraße U8 (3.339 Plätze, echte Zahl), Hochbunker Pallasstraße, Humboldthain, Reinhardtstraße
9. ✅ **Regionssuche** (oben links auf Karte, Nominatim): „Leipzig" suchen → gesamte Infrastruktur (Busse, Leuchttürme, Bunker, Container, Zonen, Haushalte) zieht in die Region um, Topbar zeigt Region — verifiziert. Live-BVG gibt's nur in Berlin (API-Abdeckung)
11. ✅ **Citizen:** Distanz → „~N Min zu Fuß" überall · Care-Buses Top‑3 · Notfall-Meldungen mit farbigem Balken+Tint direkt unter „Nächste Hilfe"
12. ✅ **Supply-Mathe deterministisch im Server:** KI extrahiert nur noch Liter/kcal/Rolle(staple|supplement) pro Item; Server rechnet safeDays = min(Wasser: 2 L/P/Tag, Essen: 2000 kcal/P/Tag), Öl/Snacks zählen max. +50 % auf Grundnahrung. 6 L Öl ≠ 6 Tage — gefixt.
- localStorage jetzt **beacon-state-v6** · tsc + eslint clean · 0 Console-Errors nach Fix (Zustand-Selector-Loop behoben)

## ✅ KERN-KONZEPT „BUS-DISPATCH-SYSTEM" (Session B, 10.07. ~05:00) — UMGESETZT & verifiziert
- **Care Points** (Bedarf aus Haushaltsdichte + offene Anfragen + Blackout-Schwere): Leitstelle legt per Karten-Klick an, KI-Vorschläge als Care Point approven, 4 geseedet · eigene Marker (pulsierend offen / amber in Versorgung / grüner Haken versorgt)
- **Supply-Score 0–10** pro Bus (`computeSupplyScore`: Ladung 75 % + Sprit 25 %), „Vorräte 7/10"-Meter überall, Seeds entuniformiert · **HQ-Depot BVG-Betriebshof Lichtenberg**
- **Dispatcher im Store-Tick, komplett hands-off:** nächster fähiger Bus (Score ≥ 3) → OSRM-Anfahrt → versorgt (Vorräte & Bedarf sinken sichtbar) → leer → automatisch Depot → ~20 s Refill → zurück in den Pool. Dispatch-Feed in der Leitstelle (letzte 6 Events)
- **Central Heated Care Hub:** Checkbox oder auto ab Bedarf ≥ 500 → bis 3 vernetzte Busse (= offizielles Challenge-Szenario)
- **Driver-Pings:** Slide-in „Neuer Einsatz: … — N Personen · X km" mit Accept
- **Requisition:** Live-VBB-Bus anklicken → „Als Care-Bus requirieren" → wird BUS-07+ mit zufälliger Ladung, sofort disponiert (verifiziert: Linie 418 → BUS-07)
- **Broadcast mit Gebiet:** Zone wählen oder Polygon zeichnen, Zone blinkt beim Push
- **Umspannwerk-Simulation:** 6 echte Umspannwerke als Infrastruktur-Layer → „Ausfall simulieren" → Blackout-Zone (+57k Betroffene aus Dichte) + 3 Care Points + Dispatcher reagiert sofort — der End-to-End-Wow
- **Offenes System:** Karte in der Leitstelle (VBB-Radar, OSRM, Nominatim, OpenAI live · GTFS-RT/DB/SMS-CB geplant) + echter `GET /api/status` (JSON, verifiziert)
- localStorage **beacon-state-v7** · tsc/lint clean · 0 Console-Errors · alle neuen Strings i18n (DE/EN/ES/UA/FR)

## 📋 OFFEN → RUNDE 5
- GovRight/DetailView/Blackout-Editor i18n (aktuell Englisch in DE-Modus)
- **TestFlight bis So 12.07.:** Weg = `next build` statisch/Standalone + **Capacitor**-Wrapper + Xcode + Apple-Developer-Account (99 €, Freischaltung dauert!) → HEUTE Account beantragen, sonst reicht die Zeit nicht. Plan B sofort: **PWA** — Safari → Teilen → „Zum Home-Bildschirm" (läuft bereits, manifest vorhanden)
- Heatmap-Feintuning (Sami: „wird schon besser, noch nicht optimal")

---


## Challenge

**Thema:** Mobile Care and Supply Units  
**Track / Veranstalter:** EUCIV (European Civil Protection)  
**Mentoren:** Vic-Fabienne Wendt, Falk Zanini

**Offizielles Problem Statement:**  
> Develop a concept and any kind of hardware- and/or software toolbox needed to transform public transport buses as mobile emergency shelters providing power, climate control, and information during infrastructure failures in a short amount of time. Also related tooling like management software of such resources are needed.

**Kernidee:** Öffentliche Busse sind vielseitige mobile Assets. Bei Strom-/Heizungsausfall können sie umgerüstet werden, um sofortige Hilfe für verdrängte Bürger zu bieten.

**Operational Scenario (offiziell):**  
> Während eines lokalen Winterblackouts wird eine Flotte von Stadtbussen in ein Viertel entsendet. Sie werden vernetzt, um einen zentralen beheizten "Care Hub" zu bilden, wo Bewohner Handys laden und medizinische Updates erhalten können.

**Inspiration / Referenzen:**
- Conterbase — http://conterbase.com/ (mobile/containerisierte Infrastruktur)
- BBK "Katastrophenleuchttürme" — Konzept-PDF des Bundesamts für Bevölkerungsschutz (physische Anlaufpunkte für Bürger im Krisenfall, offline funktionsfähig)

---

## 🖊️ WHITEBOARD VERSION (zum Abmalen)

### ① DAS PROBLEM
```
   ❄️ WINTER-BLACKOUT
        ↓
  STROM WEG → keine Heizung, kein Laden, kein Licht, keine Info
        ↓
  MENSCHEN IN GEFAHR (v.a. Alte, Kranke, Kinder)
        ↓
  Klassische Notunterkunft = LANGSAM + ORTSFEST ❌
```

### ② DIE IDEE
```
  Stadt hat schon etwas Mobiles → 🚌 BUSSE

  1 BUS  =  Strom + Wärme + Platz für ~50
         =  fährt in MINUTEN zum Bedarf
```

### ③ DAS KONZEPT
```
  "KATASTROPHEN-LEUCHTTURM  AUF  RÄDERN"

  Fester Anlaufpunkt (BBK) ──→ jetzt MOBIL
  Bürger geht nicht hin → BUS KOMMT ZUM BÜRGER
```

### ④ 3 KERNFUNKTIONEN PRO BUS
```
  ⚡ POWER        🔥 WÄRME/KLIMA        📢 INFO
  (Laden)         (Shelter)             (Bürger-Updates)
```

### ⑤ DER CLOU (wichtigste Zeile!)
```
  NICHT 1 Bus  →  VIELE Busse VERNETZT
              →  = 1 VERSORGUNGSNETZ im Viertel

        🚌 ── 🚌 ── 🚌
         \    |    /
          CARE-HUB
```

### ⑥ CHALLENGE VERLANGT 2 TEILE
```
  [ A ]  UMRÜST-KONZEPT   →  wie wird Bus zum Hub? (HW/SW)
  [ B ]  MANAGEMENT-SW    →  Flotte koordinieren
```

### ⑦ UNSER BUILD (Software-Team)
```
  ┌─────────────────┐   ┌──────────────┐   ┌──────────────┐
  │ COMMAND CENTER  │   │ CITIZEN VIEW │   │ BUS-TERMINAL │
  │ Behörde/Karte   │   │ nächster Bus │   │ Onboard-Crew │
  │ = HERZSTÜCK     │   │ = JURY-WOW   │   │ = Vorräte    │
  └─────────────────┘   └──────────────┘   └──────────────┘
```

### 🎨 DESIGN-CODE
```
  🟢 OK   🟡 Warnung   🔴 Kritisch   🔵 Info
  Dark UI · Karte zentral · NATO/EOC-Look
```

---

## Was jeder Bus bieten soll

- Unterkunft / Wärme
- Strom + Handyladen
- Bürgerinformation
- Koordination
- Ressourcenmanagement

---

## Module die wir bauen

### 1. Command Center Dashboard (Koordinatoren)
- Live Bus-Positionen (Karte)
- Deployment-Status, Ressourcen, Batterie/Sprit, Auslastung
- Aktive Vorfälle, Alerts, Wetterlayer, Blackout-Zonen

### 2. Bus Detail Page
- Kapazität, Auslastung, Sprit, Heizung, Generator
- Ladestationen verfügbar, Internet-Status
- Vorräte, Medizin, Ankunftszeit

### 3. Citizen View (Bürger-App)
- Nächster Bus, Navigation, Öffnungszeiten
- Verfügbare Services, Auslastung, Wartezeit
- Sprachen, Barrierefreiheit, Notfalldurchsagen

### 4. Resource Management
- Tracking: Essen, Wasser, Medizin, Decken, Powerbanks, Sprit, Generatoren, Medkits
- Inventarwarnungen

### 5. Dispatch System
- Busse zuweisen, Routen ändern, Status setzen
- Vorräte anfordern, Einsatz beenden

### 6. Emergency Communication
- Push-Alerts, Durchsagen, SMS (Mock), Statusupdates

### 7. Analytics
- Karten, Charts, Einsatzstatistiken
- Versorgte Personen, Wartezeiten, Energieverbrauch

---

## Bonus / Innovation Ideas

- AI Deployment Recommendations (optimale Bus-Platzierung)
- Blackout-Vorhersage
- Demand Heatmaps / Crowd Estimation
- Drohnen-Support
- Volunteer Coordination
- Medical Triage Support
- Offline Sync / Mesh Networking
- QR Code Check-in / Digital ID

---

## Design-Vorgaben

- **Dark Professional UI** (NATO / EOC / Civil Protection Stil)
- Karte ist zentral
- Status-Farben: 🟢 Grün = OK | 🟡 Gelb = Warning | 🔴 Rot = Kritisch | 🔵 Blau = Info

---

## Tech Stack

- Next.js + React + TypeScript
- Tailwind + shadcn/ui
- Leaflet oder Mapbox (Karte)
- Supabase oder Firebase (optional)
- Mock APIs akzeptabel

---

## Architektur-Prinzipien

- Modularer Aufbau
- Reusable Components
- Clean, production-like Code
- Erklärung vor jeder großen Architekturentscheidung
- Kein Warten auf Erlaubnis zum Verbessern

---

## Ziele für den Hackathon

- Impressive UX
- Realistische Workflows
- Visuelle Wirkung
- Praktischer Nutzen
- Skalierbarkeit


---

## 🔄 SYNC — STAND 11. JULI 2026, ~13:10 (Runden 7–16, alles verifiziert, tsc clean)

**Für jede KI, die hier weiterarbeitet: Das ist der aktuelle Gesamtzustand. localStorage-Key ist `beacon-state-v14`. Dev-Server läuft auf Port 3000 (NUR einer — alte Doppel-Server-Falle beachten).**

### Kernmechanik heute: Szenario-Simulation (das Herz der App)
- **Reload = Null:** Die Stadt lädt RUHIG (keine Zonen, kein Demand, keine Alerts). Jede Krise ist ein **Szenario** im Simulations-Panel (unten rechts, FlaskConical-Button, nur Government). Seed-Krisen (Prenzlauer Berg/Kreuzberg/Friedrichshain) + Region-Krisen liegen dort AUSGESCHALTET bereit (`scenariosFromZones`: active:false + frozen-Snapshot).
- **Szenario-Typen** (`lib/scenarios.ts`, SCENARIO_SPECS): blackout, earthquake, flood (2.6× gestreckt), attack-grid (failt nächstes Umspannwerk), attack-drone. Typ wählen → Karte klicken (mapMode "pick-scenario") → Zone + Hubs + Demand-Burst + Alert + Not-Leuchttürme entstehen sofort.
- **Toggle on/off:** `setScenarioActive` — aus friert ALLES ein (Zonen, Care Points, Sim-Haushalte `hh-sim-<scnId>-*`, Volunteer-Leuchttürme) und gibt Busse frei, Umspannwerke werden repariert, Sim-Demand (`citizenId` Prefix `sim-<scnId>`) gelöscht; an = restore. `removeScenario` löscht endgültig.
- **tickScenarios** (alle 2s aus Cockpit, neben tickBuses): Demand-Spawn an Zuhause-Positionen (p=0.18, Cap 14/Szenario) · versorgte Care Points füllen sich wieder (p=0.015) · Freiwillige öffnen ihr EIGENES Zuhause als citizen-Leuchtturm (max 3/Szenario, VOLUNTEER_SPACES) · Shelter-Occupancy steigt · **Hub-Garantie**: jede aktive Zone hält 1–4 Care HUBS (clamp(pop/15000,1,4)), 1/Tick nachgelegt.

### Dispatcher-Prinzip: "Der NÄCHSTE Bus, sofort, lokal"
- **Jeder unresolvte Demand >4s ohne aktiven Care Point <700m wird SOFORT selbst KI-Care-Point** (tickBuses Schritt 3.5, max 3/Tick, Cap 20 aktive CPs) → nächster Bus im selben Tick zugewiesen.
- **Distanz-Gate:** CP <30s alt nimmt nur Busse <2,5 km; danach max 8 km. NIE quer durch die Stadt (Katastrophen-Traffic-Argument).
- **Requirierung:** jeder unbesetzte CP zieht den NÄCHSTEN Live-Linienbus <3 km aus dem VBB-Radar (autoRequisitionCheck, 8/Pass, Cap 60, Radar-Poll 10s), übersprungen nur wenn Idle-Flottenbus <1,2 km. Patrouillen-Busse sind dispatchbar (patrol wird bei Zuweisung gestrippt). Requisitions-IDs mit Random-Suffix (Kollisions-Fix).
- **Hilfe sichtbar:** versorgender Bus resolvet Demand <800m (3/Tick), vorbeifahrender nur <250m, Walk-in zu Leuchtturm nur <350m p=0.12 — Demand verschwindet NIE ohne sichtbare Ursache (war ein Bug).
- Rounds: offene CPs erst 1 Bus (breadth-first, nach Zonen-Priorität sortiert), dann Hubs bis 3 / normale bis 2.

### Strategische Platzierung (kein Punkt mehr im Wasser)
- `strategicSpot` im Store: nächster echter Anker im Polygon (reserveSites → Leuchttürme → KRITIS → Container → UWs), sonst Bürger-Zuhause, sonst towardCentroid.
- **startScenario spawnt 12 synthetische Haushalte** um die Hubs — Demand kommt von echten Adressen.
- **Async-Snap auf echte OSM-Gebäude:** `fetchStrategicSites` (lib/regionData.ts, Overpass: Schulen/Hallen/Rathäuser/Kirchen/Bahnhöfe) → Hubs + Not-Leuchttürme werden auf reale Gebäude verlegt, Namen "Care Hub <Gebäudename>".
- Not-Leuchttürme (2/Szenario) werden beim Start DIREKT AKTIVIERT (nicht nur Proposals), landen in scenario.lighthouseIds.

### Prioritäten-System (`lib/priority.ts`)
- Score 0–100 pro Zone (Severity + Pop + gewichtete Anfragen [medical ×2] + unversorgter Bedarf + Dauer − Kräfte vor Ort), Tier p1/p2/p3 (rot/orange/gelb, TIER_HEX).
- Karten-Layer "priority" (default an, Gov only): Zonen-Umrisse in Tier-Farbe, **Badge zeigt "P1 · 42k" = Rang + BETROFFENE** (nicht Score — wurde als Personenzahl missverstanden). Ranking-Liste in GovLeft (Klick = flyTo). Dispatcher priorisiert CPs nach Zonen-Score.

### UI-Kontrollen (MapOverlay / Cockpit)
- **SimulationPanel** unten rechts (right-[6.75rem]): Szenario-Liste mit Toggles + Trash, Kind-Grid zum Starten.
- **SpeedControl** (right-14, neben Fadenkreuz): 1×/2×/4×/8× Zeitraffer = Tick-Loop läuft n× pro 2s. STEP = 0.0003 (~60 km/h realistisch), Depot-Fahrten ×2.
- **Seitenpanels einklappbar:** Chevron-Handles Mitte links/rechts der Karte (Cockpit, grid-cols via CSS-Var).
- **ProposalToasts** oben mittig: KI-Vorschläge als Action-Cards (Übernehmen grün = store.approveProposal / Zeigen / X).
- **Care-Point-Icon:** blaues Haus-Badge, Ring rot=wartet/amber=in Versorgung, grün=versorgt; Hubs 44px mit Flammen-Dot.
- Heatmap dezent (r=26, 1 Mini-Ring); **Citizen sieht KEINE Heatmap/Demand-Marker**, nur offene Hubs <4km + Leuchttürme.

### KI / APIs
- **lib/ai.ts: gpt-5.1, reasoning medium, max 6000 Tokens** (Upgrade von gpt-5-mini/minimal). Override via OPENAI_MODEL. Key in .env.local (nach Hackathon rotieren!).
- Routen: /api/inventory (Vision), /api/recommend, /api/loadout, /api/lighthouse-suggest, /api/blackout-plan, /api/ingest (externe Events, INTEGRATION.md), /api/status.
- Extern: Nominatim (UA-Pflicht in Node!), Overpass-Mirror-Kette (overpass-api.de → maps.mail.ru → private.coffee), OSRM, VBB/DB/BVG-Radar (transport.rest).

### Gotchas für die nächste KI
- **Neue UI-Strings MÜSSEN in lib/i18n.ts in ALLE 5 Sprachen** (de/en/es/uk/fr) — Blöcke enden bei ~Zeile 261/496/731/966/1201.
- IDs immer mit Random-Suffix (`Date.now()` allein kollidiert bei Burst-Erzeugung — zweimal gefixt).
- localStorage-Key-Bump bei Layer-/State-Shape-Änderungen (aktuell v14).
- Scenario-Assets IMMER in scenario.zoneIds/carePointIds/lighthouseIds registrieren, sonst räumt der Toggle nicht auf.
- pointInPolygon lebt in lib/utils.ts (Store re-exportiert).
- Leaflet + Panel-Collapse: window-resize-Event dispatchen, sonst graue Fläche.
- **Offen/Ideen:** Mobile-App für Citizen (4-km-Radius-View ist vorbereitet) · Einsatztagebuch-Export existiert · 72h-Notstrom-Tracking geskippt.

### Nachtrag 11. Juli ~14:20 (Runde 19): Hubs-only + KI-Koordinator
- **Hubs-only-Modell:** Auto-Care-Point-pro-Demand ENTFERNT (grüne Häuser-Flut an Kreuzungen war der Bug). Es gibt nur noch CARE HUBS (blau, isHub) — Szenario-Start, Hub-Garantie, Umspannwerk-Ausfall und Command erzeugen Hubs. Demand bleibt auf eigenem Layer (Marker + dezente Heatmap) sichtbar, bis Hilfe da ist: Hub-Crews versorgen 1,2 km ins Umfeld (3/Tick), Leute laufen zu besetzten Hubs (<600m, p=0.25) und Leuchttürmen (<350m). localStorage `beacon-state-v15`.
- **KI-Koordinator-Agent:** `/api/coordinate` (gpt-5.1 + BEACON_SYSTEM, strict JSON: summary + actions[create-hub|broadcast|note]) + `components/shell/CoordinatorBridge.tsx` (alle 75s bei aktivem Szenario, Kickoff nach 12s): schickt kompakte Lage (Zonen-Prioritäten, Hub-Zustände, Flotte, offener Demand), wendet Entscheidungen mit Guardrails an (create-hub nur in aktiver Zone + >800m Lücke, max 2/Zyklus; broadcast 5-min-Cooldown; alles im Einsatztagebuch als "KI-Koordinator: …"). Mock-Modus = still, deterministischer Dispatcher läuft immer weiter.
- **Hub-Betriebszustände (Task-Vokabular):** lib/status.ts hubState() → Aufbau/betriebsbereit/ausgelastet/Nachversorgung nötig/Rückbau/geschlossen, farbig im Hub-Popup + "{n} Busse im Verbund" (i18n hub.state.* ×5).
- **Beacon Wi-Fi-Status:** lib/status.ts busCommState() → offline/lokales Portal/Internet/kritisch aus bus.connectivity, im Bus-Popup (i18n comm.* ×5).
- Verifiziert: tsc + eslint + next build clean, /api/coordinate + /api/recommend live getestet.

### Nachtrag 11. Juli ~14:45 (Runde 20): Stationäre Hub-Crews + Bevölkerungs-Index
- **hubTargetFor(pop) = clamp(round(pop/10000), 1, 8):** Hub-Anzahl skaliert mit Betroffenen (Berlin-Zone 127k → 8 Hubs, Kleinstadt → 1-2). startScenario verteilt sie kreisförmig (Himmelsrichtungs-Namen), Hub-Garantie in tickScenarios nutzt dieselbe Formel.
- **Stationäre 3-Bus-Besatzung:** Hubs werden NIE "served" — needScore 0 heißt "Crew steht bereit" (kein Vorrats-Drain im Leerlauf). Zulauf-Regel: besetzte Hubs mit needScore <25% bekommen p=0.3 pro Tick +20-70 Personen Zulauf. Depot-Lauf setzt `homeCarePointId` (neues Bus-Feld) → Homecoming-Schritt im Assignment schickt den Bus nach dem Refill zurück zu SEINEM Hub. Kein Hin-und-Her mehr.
- **Requirierung = Regions-Sweep:** understaffed = jeder CP mit Crew < Soll (Hub 3 / normal 2); pro CP werden Slots mit den nächsten Linienbussen ≤2,5 km gefüllt (12/Pass, Cap 60), Idle-Flottenbusse <1 km zählen auf die Slots. Assignment-Gate: frisch 2,5 km, danach max 4 km (vorher 8).
- Verifiziert: tsc/eslint/build clean.

### Nachtrag 11. Juli ~15:10 (Runde 21): Ready-Hubs, Patrouillen, ruhige Karte
- **Hub-Ready-Anzeige:** carePointHtml hat crew/ready-Params — Crew-Zähler-Pill "n/3" unten links am Haus-Badge (grün wenn voll), voll besetzter Hub = solider grüner Ring statt Puls. Hub-Marker zIndexOffset 750 (über Bus-Icons); ankommende Crew parkt im Ring ~120m UM den Hub (Winkel nach servedBy-Index) statt auf ihm.
- **Patrouillen-Busse:** Bus-Feld `roamZoneId` — pro aktiver Zone patrouillieren 2-4 Busse (clamp(pop/35000,2,4)), fahren via resolveBusTarget immer zum nächsten offenen Demand in ihrer Zone (sonst Zentrum), verweilen dort (Drive-by-Resolution 250m räumt ab), dann weiter. Rekrutierung in tickScenarios (1/Tick, idle+<4km vom Zentrum, nicht hub-gebunden), Dispatch-Feed "→ Patrouille <Gebiet>". Rover sind von Hub-Assignment/Requisition ausgenommen (available() + nearIdle prüfen !roamZoneId); Zone weg → standby (Movement-Cleanup + setScenarioActive-Release inkl. homeCarePointId).
- **Karte ruhiger:** Haushalts-Layer (graue/rote/orange Punkte, Mitte-Cluster) default AUS (Layer-Toggle bleibt). localStorage `beacon-state-v16`.
- Verifiziert: tsc/eslint/build clean.

### ⚠️ PIVOT 11. Juli ~16:00 (Runde 22): HUMAN-IN-THE-LOOP-Leitstelle (Challenger-Feedback!)
**Challenger-Feedback:** Bus-Tracking gut, Automatisierung problematisch ("man weiß nie, wie reliable AI ist"), Fahrer-Uber-App unnötig, Leitstelle = Kern: Menschen platzieren/entscheiden alles, KI nur als optionaler Entwurfs-Button. Danach umgebaut:
- **Case-Workflow:** Ereignis (Szenario/UW-Ausfall) erzeugt NUR noch Zone + Sim-Haushalte + Demand + **Eingangs-Meldung** (`inbox`, IncomingReport) — KEINE Auto-Hubs/-Leuchttürme/-Dispatch mehr. Leitstelle: Eingang → „Fall anlegen" (`cases`, IncidentCase mit CASE_CHECKLIST) → GovLeft wird Fall-Workspace: Checkliste A–H (Meldung prüfen / Black Spots markieren / Hubs platzieren / Busse entsenden / Patrouillen / Bevölkerung warnen / Überwachen / Entwarnung+schließen), jeder Schritt mit Action-Buttons + optionalem „KI-Entwurf"-Button (Sparkles). closeCase = Szenario off + Fall zu.
- **Manuelle Werkzeuge (Store):** placeHub (mapMode pick-hub), armBlackSpot/addBlackSpot (pick-blackspot), dispatchBusesToCarePoint/dispatchAllHubs (Flotte ≤4km, Fehlbestand requiriert nächste Linienbusse ≤2,5km aus `liveCandidates`), startPatrol (idle Bus oder Requirierung), sendCaseAlert, suggestBlackSpots (KRITIS-Kliniken in Zone), suggestHubs (Proposals kind "hub" via strategicSpot — Mensch gibt frei, approveProposal legt Hub an + Scenario-Adoption).
- **Black Spots:** `blackSpots` (BlackSpot: care-home/hospital/dialysis/other, lastVisit) — immobile Menschen, Patrouillen fahren sie ALLE 4 min an (resolveBusTarget priorisiert überfällige vor Demand, Besuch stempelt lastVisit in tickBuses via bsVisits-Map). Marker: dunkles Badge (Bett/Kreuz), roter Puls-Ring wenn überfällig, Popup mit letztem Besuch + Entfernen.
- **Auto-Assist-Schalter** (`autoAssist`, default AUS, Toggle im Sim-Panel mit Hinweistext): gated Auto-Assignment (tickBuses Step 4), autoRequisitionCheck, Hub-Garantie, Auto-Patrouillen-Rekrutierung, CoordinatorBridge. Homecoming (Depot-Rückkehr zum Heimat-Hub) bleibt IMMER an (stehende Order des Menschen). Mit Auto-Assist AN = alte Voll-Demo.
- GovLeft neu: Eingang → Aktive Fälle → 4 Stats → Prioritäten → Warnfeed (BusList raus); Fall offen = Workspace ersetzt alles. localStorage `beacon-state-v18`? NEIN: **v17**. i18n case.*/bs.*/sim.autoAssist* ×5 (~40 Keys).
- Verifiziert: tsc/eslint/build clean. Fahrer-Ansicht unangetastet gelassen (De-Priorisierung, kein Abriss).

### Nachtrag 11. Juli ~16:45 (Runde 23): NINA-Eingang + Rezept rechts
Korrektur nach User-Klärung des Pivots:
- **Startbild = Karte + fast nichts:** GovLeft zeigt NUR noch "Eingang — NINA" (MoWaS/NINA-Branding, echte Anbindung = warnung.bund.de-Feed als späterer Schritt). Stats/Prioritäten/Warnfeed/Busliste aus GovLeft ENTFERNT. Neben dem Zähler ein "Simulieren"-Button → Formular (Ereignistyp-Select, Titel/Warntext customizable, Prefill = SCENARIO_SPECS) → armScenario(kind, {title,message}) → Karten-Klick löst die simulierte NINA-Warnung aus (`pendingScenarioCustom` im Store, startScenario nutzt Custom-Texte für den Report).
- **Rechts poppt erst mit Fall auf:** GovRight ohne aktiven Fall = Leerzustand ("Kein aktiver Fall …") + Journal. "Fall bearbeiten" auf der NINA-Karte → CaseRecipe (neue Datei components/panels/government/CaseRecipe.tsx, aus GovLeft verschoben, NINA-Kopf rot) + ProposalList + DispatchFeed + eingeklapptes "Erweiterte Werkzeuge" (Broadcast/CarePoint/Blackout-Editor/AI-Cards/OpenSystem) + Journal.
- **Fahrer = Busübersicht:** driverView default "mine"→"fleet".
- i18n nina.*/case.edit/right.* ×5. tsc/eslint/build clean.
- **Offen (User-Wunsch, noch nicht gebaut):** Bürger-Ansicht als "ein Bild"/3-Click-System; echtes Drag&Drop der Rezept-Pins (aktuell Button→Karten-Klick); echte NINA-API-Anbindung.

### Nachtrag 11. Juli ~17:00 (Runde 24): Beide Leitstellen-Fenster
GovLeft hat jetzt ZWEI Tabs (User: "beide Menüs sind wichtig"): **"Eingang"** (NINA-Warnungen + Simulieren + aktive Fälle, mit rotem Ungelesen-Badge) und **"Lage"** (die komplette alte Datenansicht: 4 Stat-Kacheln, Sekundärzeile Haushalte/Conterbase/Live-ÖPNV, Prioritäten-Ranking, Bus-Einheiten-Liste nearest-first, Warnmeldungs-Feed). Tab-Switcher unter dem PanelHeader, default "Eingang". tsc/eslint/build clean.

### Nachtrag 11. Juli ~17:15 (Runde 25): Alle Menüs zurück, in Tabs sortiert
GovRight hat jetzt ebenfalls 2 Tabs: **"Einsatz"** (aktiver Fall → CaseRecipe + Proposals + DispatchFeed + Journal; sonst Leerzustand + Journal) und **"Aktionen"** (ALLE alten Command-Action-Karten dauerhaft verfügbar: Broadcast, Care-Point-Anlage, DispatchFeed, Blackout-Editor, ProposalList, Loadout-KI, Leuchtturm-Vorschläge, OpenSystem, Journal — nicht mehr hinter Collapse versteckt). Selection-DetailView überlagert weiterhin beide. i18n right.tabCase/right.tabActions ×5. Vollständige Menü-Matrix: links Eingang|Lage, rechts Einsatz|Aktionen. tsc/eslint/build clean.

### Nachtrag 11. Juli ~18:00 (Runde 26): Stabs-Arbeit nach Mentoren-Gespräch
Erkenntnisse aus Mentoren-Transkript (WICHTIG für Pitch!): (1) Kernwert = "BEACON bringt Informationen zusammen, die sonst nicht existieren, und macht sie auswertbar" — Berlin-Beispiel: Leuchttürme 12h zu spät aktiviert, weil Bedarf unsichtbar; (2) Papier ist das Operating System des Stabs; (3) Vorschläge MIT Begründung statt Steuerung (andere Leitstelle kontrolliert die Busse); (4) Hochrechnung: nie hören alle Bürger, aber informed decision via Extrapolation; (5) FwDV 100 = Stabs-Prozedere; (6) Pitch: EIN Ding gut zeigen, nicht alles; (7) Nutzer lenken, so wenig Klicks wie möglich; (8) Bürger-Dedupe via Handynummer, Info-Kiosk/Terminal-Idee.
Umgesetzt:
- **lib/report.ts:** REGISTRATION_RATE=6%, extrapolateNeeds (gemeldet→hochgerechnet je Kategorie), computeRecommendations (deterministisch, JEDE Empfehlung mit Daten-Begründung: Hub-Defizit vs BBK-Richtwert inkl. Berlin-12h-Lehre, unbesetzte Hubs, Medizin-Cluster→Rettungsdienst vorwarnen, fehlende Patrouille, überfällige Black Spots, Nachschub), buildLageberichtHtml + printLagebericht (Druckfenster: Kopf mit FwDV-100-Verweis, 1. Schadenlage, 2. Bedarfslage hochgerechnet, 3. Eigene Lage/Mittel mit Hub-Zuständen + Hinweis "verfügbares, nicht kontrolliertes Material", 4. Handlungsempfehlungen mit ☐-Checkboxen [SOFORT/ZEITNAH/PLANUNG] zum Abarbeiten, 5. Einsatztagebuch-Auszug; window.print onload).
- **Lage-Tab:** "Lagebericht drucken (für den Stab)"-Button prominent, Handlungsempfehlungen-Liste (farbige Priorität + Begründung klein), Bedarfslage-Tabelle (gemeldet|hochgerechnet, 6%-Hinweis).
- **CaseRecipe:** FwDV-100-Phasen-Tags je Schritt (Lagefeststellung/Planung/Befehlsgebung/Kontrolle/Einsatzende).
- i18n gov.print/recs/needs/registered/estimated/needsHint + fwdv.* ×5. Lagebericht selbst bewusst Deutsch (Stabsdokument).
- **Offen/Pitch-Notizen:** Bürger-Dedupe via Handynummer, Info-Kiosk-Modus (Terminal ohne eigenes Gerät), Bürger "ein Bild"/3-Klick. PITCH-FOKUS: Bedarfs-Transparenz + Hochrechnung + Lagebericht zeigen, nicht alles.

### Nachtrag 11. Juli ~18:45 (Runde 27): Steuerbarkeit-Fixes + KI-Analyse-Karte
- **Klick-Bug in Zonen GEFIXT:** Zonen-Polygone `interactive` nur wenn mapMode==="none" && Government — bei JEDEM Platzier-Modus (Standort setzen, Hub, Black Spot) fallen Klicks durch aufs Map-Click-Handling; für Citizen ganz non-interactive (kein "Wilmersdorf 84.700"-Popup mehr beim Platzieren). alertFlash ebenfalls non-interactive.
- **Bürger → Care Hubs:** CitizenLeft rankt Care Hubs ZUERST (blaues BusFront-Hero-Icon, "n/3 Busse vor Ort"); Leuchttürme nur Fallback wenn kein Hub <6 km ("nur wenn Kacke am Dampfen"). Alternativen-Klick selektiert carepoint korrekt.
- **Zeitraffer GEFIXT:** statt n Ticks pro 2s-Beat verkürzt Cockpit den Beat selbst (2000/speed ms, min 200) — Beschleunigung sichtbar/smooth; Interval reagiert auf simSpeed-Änderung.
- **Drucken auffindbar:** Lagebericht-Button zusätzlich im Rezept-Schritt "Überwachen" (printLagebericht(getState())).
- **Einsatz-UI-Politur:** Fortschrittsbalken im NINA-Kopf, aktueller (erster offener) Schritt mit border-fg hervorgehoben.
- **KI-Analyse-Karte:** store.analysisHeatmap (Toggle-Button im Hubs-Schritt "KI-Analyse-Karte (beste Standorte)"), MapView rendert blau→violett-Heatmap (ANALYSIS_GRADIENT) aus Haushalten (householdSize), offenem Demand (count) und Black Spots — Advisory-Overlay, Hotspots ohne Hub = Platzierungs-Empfehlung.
- **Black Spots automatisch + Bahnhöfe:** BlackSpotKind + "station" ("U"-Glyph). createCase markiert automatisch: KRITIS-Kliniken sofort + fetchBlackSpotSites (regionData: Overpass nursing_home/social_facility/hospital/railway station|halt/subway, 2,5km, Cap 10, Dedupe 150m, nur in Zone) async — Patrouillen fahren Bahnhöfe/Heime damit von selbst an (resolveBusTarget-Blackspot-Logik greift).
- tsc/eslint/build clean.
