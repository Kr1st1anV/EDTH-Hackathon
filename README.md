# BEACON — Mobile Care Network

**EUCIV Hackathon: "Mobile Care and Supply Units"** — public transport buses become mobile emergency shelters during a winter blackout. BEACON is the coordination software: an EOC cockpit that watches the city's live bus fleet, computes where help is needed, and dispatches care buses automatically.

## Quickstart

```bash
npm install
cp .env.local.example .env.local
npm run dev   # → http://localhost:3000
```

### Demo credentials

| Role | How to access |
|---|---|
| **Citizen (mobile)** | Open on phone or narrow browser — no login |
| **Commander (desktop)** | Official login: `commander@leitstelle.de` / `leitstelle2026` |
| **Commander (access code)** | Code only: `beacon-access-2026` |
| **Disability pass (demo)** | `EU-DC-DE-12345678`, `EU-DC-DE-10000001`, `EU-DC-DE-10000002` |

### Environment variables

```env
BEACON_COMMANDER_EMAIL=commander@leitstelle.de
BEACON_COMMANDER_PASSWORD=leitstelle2026
BEACON_ACCESS_CODE=beacon-access-2026
OPENAI_API_KEY=          # optional — mocks work without it
```

No OpenAI key? Every AI feature falls back to realistic mock responses.

---

## Current architecture (after redesign)

| Device | Experience |
|---|---|
| **Phone (≤1023px)** | `CitizenApp` — Help · Map · Alerts · Settings (no login) |
| **Desktop/laptop** | `CommanderLogin` → `CommanderConsole` (login required) |

**Entry point:** `app/page.tsx` → `AppRoot`

**Stack:** Next.js 16 · React 19 · TypeScript · Tailwind v4 · react-leaflet · Zustand (persist key `beacon-state-v24`)

**i18n:** DE / EN / ES / UA / FR — all user-facing strings via `lib/i18n.ts`

---

## Changelog — vs. zip import baseline

This documents all changes from the original drag-and-drop zip import (git commit `81874e7` — "EDTH Hackathon") to current HEAD (`8d6847b` — "Finish Product").

**Summary:** 95 files changed · ~12,520 lines added · ~3,218 lines removed

---

### 1. App architecture & entry point

| Before (zip) | After (now) |
|---|---|
| `app/page.tsx` → `Cockpit` (single desktop shell for everyone) | `app/page.tsx` → **`AppRoot`** (routes by device + auth) |
| Mobile used `MobileAppShell` + old panel layout | **Phone (≤1023px)** → `CitizenApp` (tabbed, no login) |
| Commander login lived under `components/mobile/` | **Desktop/laptop** → `CommanderLogin` → `CommanderConsole` (login required) |
| 3 roles: Command · Citizen · **Driver** | Driver role removed; mobile always citizen |

**New core files**

- `components/app/AppRoot.tsx`
- `components/citizen/CitizenApp.tsx`
- `components/citizen/CitizenHelpTab.tsx`
- `components/citizen/CitizenAlertsTab.tsx`
- `components/citizen/CitizenSettingsTab.tsx`
- `components/citizen/LanguageBar.tsx`
- `components/command/CommanderLogin.tsx`
- `components/command/CommanderConsole.tsx`

---

### 2. UI / design overhaul

#### Theme

- Rebuilt **`app/globals.css`** — white background, charcoal (`#171717`) accents (no blue primary)
- Colorblind-friendly **grayscale status colors** + shape cues (`lib/status.ts`, `lib/priority.ts`)
- Removed dark theme toggle: deleted `ThemeSync.tsx`, `ThemeToggle.tsx`
- Updated `public/manifest.webmanifest` (white bg, dark theme color)
- Updated `app/layout.tsx` theme color

#### Citizen mobile UI

- Minimal white tabbed app: **Help · Map · Alerts · Settings**
- **Language bar at top** on all tabs (DE / EN / ES / UA / FR)
- Settings replaces old “More” section

#### Commander desktop UI

- Dedicated login screen + full command console
- Sidebar nav (`components/shell/SidebarNav.tsx`)
- Ring gauge component (`components/ui/RingGauge.tsx`)
- Refined primitives (`components/ui/primitives.tsx`)

---

### 3. Citizen features (mobile)

#### Help tab (`CitizenHelpTab.tsx`)

- Nearest help, map integration, emergency flows

#### Alerts tab (`CitizenAlertsTab.tsx`)

- Citizen-facing alerts view

#### Settings tab (`CitizenSettingsTab.tsx`) — **new**

- **Profile:** name, contact phone
- **Household breakdown:** adults, children, elderly, pets (steppers)
- **Disability section:** EU disability card scan — **no self-enable toggles**
- **Offline region pack** card
- Language picker **removed from Settings** (moved to top bar)
- Crash fix for old persisted profiles missing `household` / `disabilities`

#### Disability pass verification — **new**

- `components/citizen/DisabilityPassScanner.tsx`
- `lib/disabilityPass.ts`
- `app/api/disability-verify/route.ts`
- Priority only applies **after verified scan** (not self-declared)

---

### 4. Vulnerability & prioritization — **new**

- `lib/vulnerability.ts` — scoring, household normalization, disability verification checks
- `lib/priority.ts` — zone/citizen priority tiers
- `lib/types.ts` extended with `HouseholdComposition`, `DisabilityVerification`, richer citizen profile fields
- Store algorithm updated to prioritize children, elderly, verified disabilities
- **No visible priority score** shown to citizens in Settings

---

### 5. Commander / government features

#### Auth (desktop only)

- `app/api/auth/login/route.ts` — **new**
- Dual login modes on `CommanderLogin.tsx`:
  1. **Official / commander:** email + password (`BEACON_COMMANDER_EMAIL`, `BEACON_COMMANDER_PASSWORD`)
  2. **Access code:** code only (`BEACON_ACCESS_CODE`)
- Session stored as `commanderSession` with `authMethod: "official" | "access_code"`

#### New commander panels & tools

- `components/panels/government/AuditPanel.tsx` — decision audit trail
- `components/panels/government/CaseRecipe.tsx` — incident case workflows
- `components/panels/government/CommanderGuide.tsx`
- `components/panels/shared/AIBriefPanel.tsx` — AI brief for command
- `components/map/MapCommandMenu.tsx` — map context actions
- Major expansions: `GovLeft.tsx`, `GovRight.tsx`, `MapOverlay.tsx`, `MapView.tsx`

#### Background bridges — **new**

- `IngestBridge.tsx` — live ingest polling
- `CoordinatorBridge.tsx` — AI coordination
- `NinaBridge.tsx` — MoWaS/NINA alert feed
- `OfflinePackAutoSync.tsx` — hourly offline cache on mobile

---

### 6. Offline / blackout readiness — **new**

| File | Purpose |
|---|---|
| `lib/regionPack.ts` | Build/export regional data packs |
| `lib/offlineStore.ts` | IndexedDB storage for packs & routes |
| `lib/syncRegionPack.ts` | Hourly sync logic + timestamps |
| `lib/serverPersist.ts` | Server-side pack persistence |
| `app/api/region-pack/route.ts` | GET/POST/PUT region packs |
| `components/panels/shared/OfflinePackCard.tsx` | Settings UI for offline status |
| `components/shell/OfflinePackAutoSync.tsx` | Auto-sync every hour + on reconnect |
| `public/sw.js` | Updated service worker caching |

**Behavior**

- Mobile auto-downloads region pack **every hour** and on **online** event
- Settings shows: auto-sync badge, last updated, next update, **Update now**, **Load pack**
- “Show saved packs” list removed (simplified UI)
- Store fields: `offlinePackReady`, `offlinePackLastSync`
- Persist key bumped to **`beacon-state-v24`**

---

### 7. New API routes

| Route | Purpose |
|---|---|
| `/api/auth/login` | Commander email/password or access code |
| `/api/audit` | Audit log sync |
| `/api/brief` | AI command brief |
| `/api/coordinate` | AI coordination |
| `/api/disability-verify` | EU disability card verification |
| `/api/ingest` | Live data ingest queue |
| `/api/region-pack` | Offline regional pack export/store |
| `/api/alerts/nina` | NINA/MoWaS alert feed |
| `/api/status` | **Modified** — expanded status endpoint |

*(Existing routes kept: blackout-plan, inventory, lighthouse-suggest, loadout, recommend)*

---

### 8. New library modules

| Module | Purpose |
|---|---|
| `lib/auditLog.ts` | Structured audit entries |
| `lib/beaconConfig.ts` | Deployment config loader |
| `lib/commandOps.ts` | Command operations helpers |
| `lib/disabilityPass.ts` | Pass parsing/verification |
| `lib/offlineStore.ts` | IndexedDB offline storage |
| `lib/priority.ts` | Priority tier computation |
| `lib/regionData.ts` | Regional seed/import data |
| `lib/regionPack.ts` | Region pack format |
| `lib/report.ts` | Incoming report handling |
| `lib/scenarios.ts` | Crisis scenario simulation |
| `lib/serverPersist.ts` | Edge node file persistence |
| `lib/syncRegionPack.ts` | Background sync scheduler |
| `lib/vulnerability.ts` | Household/disability scoring |
| `config/beacon.config.json` | Municipality deployment config |

**Modified libs:** `ai.ts`, `i18n.ts`, `seed.ts`, `status.ts`, `types.ts`, `utils.ts`, `useMedia.ts`

---

### 9. Zustand store (`store/useAppStore.ts`)

**Before:** ~1,000 lines · **After:** ~3,350 lines

**Added/changed state & actions (high level)**

- `commanderSession`, `loginCommander`, `logoutCommander`
- `offlinePackReady`, `offlinePackLastSync`, auto-sync hooks
- `auditLog`, `journal`, cases/inbox, scenarios, black spots
- `reserveSites`, `kritisSites`, requisitioned trips
- Citizen profile migrations (household, disability verification)
- Vulnerability-aware dispatch and demand weighting
- Persist migrations **v18 → v24** (driver→citizen, audit, commander session, profile normalization, offline sync)

---

### 10. i18n (`lib/i18n.ts`)

- **~1,300+ new/changed translation keys** across DE / EN / ES / UK / FR
- New strings for: auth modes, citizen settings, household, disability pass, offline sync, audit, AI brief, commander console, etc.

---

### 11. Files removed

| Removed | Reason |
|---|---|
| `components/mobile/CommanderLogin.tsx` | Moved to `components/command/` |
| `components/mobile/CommanderMobileNotice.tsx` | Desktop-only commander now |
| `components/mobile/DriverMobileHome.tsx` | Driver role removed |
| `components/panels/driver/DriverLeft.tsx` | Driver role removed |
| `components/panels/driver/DriverRight.tsx` | Driver role removed |
| `components/panels/shared/CommentsPanel.tsx` | Replaced by other flows |
| `components/panels/shared/LighthouseRadios.tsx` | Removed from UI |
| `lib/comment-store.ts` | Comments feature removed |
| `components/ui/ThemeSync.tsx` | Fixed white theme |
| `components/ui/ThemeToggle.tsx` | Fixed white theme |

---

### 12. DevOps & documentation — **new**

- `Dockerfile`
- `docker-compose.yml`
- `nginx.conf`
- `DEPLOYMENT.md`
- `INTEGRATION.md`
- `AGENTS.md`, `CONTEXT.md` updated
- `package.json`: added `docker:build`, `docker:up` scripts
- `.gitignore` updated

---

### 13. Map & markers

- `MapView.tsx` — major rewrite (layers, scenarios, priority, citizens, etc.)
- `MapOverlay.tsx` — expanded controls/legend
- `markerIcons.ts` — updated icons for colorblind-friendly palette

---

### 14. Mobile legacy components (partially superseded)

These from the zip repo were **modified but largely superseded** by `CitizenApp` on phone:

- `CitizenMobileHome.tsx`
- `MobileAppShell.tsx`
- `AppHeader.tsx`, `AppTabBar.tsx`
- `CitizenLeft.tsx`, `CitizenRight.tsx` (desktop citizen panels still used in commander layout)

---

### 15. Git commit history (since zip import)

1. **`81874e7`** — EDTH Hackathon *(zip baseline)*
2. **`b2c7450`** — Added changes *(bulk of the work above)*
3. **`61ab6c6`** — Added Changes *(more i18n)*
4. **`8d6847b`** — Finish Product *(dual login: email/password vs access code)*

---

## The core idea

1. **Every public bus is a versatile mobile asset.** The map shows real live VBB/BVG vehicles. In command role, any real line bus can be **requisitioned** into the care fleet with one click.
2. **Care Points** are computed from need: population density, open supply requests, blackout severity.
3. **The dispatcher** runs hands-off: best available bus → drives on real streets (OSRM) → serves → returns to depot → refills → redeploys.
4. **Central Heated Care Hubs**: high-need points get 2–3 networked buses.
5. **Failure simulation**: click a substation → blackout zone + care points appear and the fleet responds.

## Grounded in real concepts

- **BBK Katastrophenleuchttürme** planning numbers drive UI and AI prompts
- **Conterbase C2/C8** container modules as fixed support points
- **Real Berlin bunkers** with real capacities

## Open system

Consumes open interfaces and offers one: `GET /api/status`. Live vehicles via [transport.rest](https://transport.rest) · Routing: OSRM · Geocoding: Nominatim · AI: OpenAI (optional).

## Stack layout

```
app/
  page.tsx              → AppRoot
  api/                  auth · audit · brief · coordinate · disability-verify · ingest · region-pack · alerts/nina · …
components/
  app/                  AppRoot
  citizen/              CitizenApp + tabs + LanguageBar + DisabilityPassScanner
  command/              CommanderLogin + CommanderConsole
  map/                  MapView · MapOverlay · MapCommandMenu
  panels/               government/ · citizen/ · shared/
  shell/                bridges · OfflinePackAutoSync · Cockpit · Topbar
lib/                    types · seed · i18n · vulnerability · regionPack · offlineStore · …
store/useAppStore.ts    state + dispatcher + persist (beacon-state-v24)
```

See **CONTEXT.md** for full build history and **DEPLOYMENT.md** / **INTEGRATION.md** for ops details.
