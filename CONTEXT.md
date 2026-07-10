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

