# Architecture & Runtime (`docs/architecture.md`)

> Stack: Internal Micro-Framework (`src/core/`) + Native Light-DOM Web Components + strict TypeScript (`strict: true`, `isolatedModules: true`), zero external runtime frameworks.

## 1. Directory & DDD Boundaries

| Layer | Path | Allowed Imports |
| :--- | :--- | :--- |
| Core | `src/core/` | Only `src/core/` (never `src/common/` or `src/features/`) |
| Common | `src/common/` | Only `src/core/` or `src/common/` |
| Services | `src/services/` | `src/core/`, `src/common/`, `src/services/` (shared infra) |
| Features | `src/features/<name>/` | Intra-feature relative paths; cross-feature strictly via `src/features/<name>/index.ts` |
| Feature Domain | `src/features/*/domain/` | Pure logic only — zero `document`/`window` and zero `fetch()` |
| App Shell | `src/app/` | Boot, routing, orchestration across features |
| Theme Plugins | `src/themes/<id>/` | Auto-discovered lazy plugins (never hardcode theme IDs in `src/core/`, `src/main.ts`, or shared CSS) |

Key features: `hotel`, `map`, `transport`, `itinerary`, `trip-form`, `trip-history`, `notifications`, `planner-pipeline`, `notebook-bridge`, `guide`.

## 2. 4-Page Keep-Alive Architecture

`<app-router>` (`src/app/pages/app-router.element.ts`) keeps 4 independent Light-DOM Page Custom Elements alive in the DOM using `hidden` + `contain: layout style`:

| Route / Role | Custom Element | File |
| :--- | :--- | :--- |
| Saved trips history | `<page-trips>` | `src/app/pages/page-trips.element.ts` |
| 5-step planner (*1. Transport → 5. Schedule*) + Guide/Sources | `<page-planner>` | `src/app/pages/page-planner.element.ts` |
| Final itinerary (compact single-row pill tabs: *Daily Schedule / Guide* + right-aligned *Budget & Checklist* pill + inline weather) | `<page-itinerary>` | `src/app/pages/page-itinerary.element.ts` |
| Full-page preferences & quick tools | `<page-tools>` | `src/app/pages/page-tools.element.ts` |

Keep-alive invariants:
- `0` duplicate DOM IDs across hidden and visible panes — coordinate via `syncActiveItineraryIds()` in `src/app/pages/app-router.element.ts`.
- Use `getPlannerItineraryView()`, `getTimelineItineraryView()`, and `getActiveItineraryView()` in `src/app/page-nav.ts` to resolve the active `<tp-itinerary-view>`.
- Zero node teardown on tab or page switches; apply `contain: none` when a page hosts an open fullscreen `<dialog>`.

## 3. Light-DOM Morphing & Fine-Grained Patching

- All new components extend `BaseElement` (`src/core/ui/base-element.ts`) or `CoreElement` and register via `defineElement()` (`src/core/ui/custom-element.ts`). No Shadow DOM for app/feature UI.
- In-place DOM updates use `morphElementFromHtml()` and `morphChildren()` (`src/common/ui/dom-morph.helper.ts`) so focused inputs, scroll positions, and `<textarea>` state survive re-renders without full container `innerHTML` replacement.
- View-enter micro-transitions use a `WeakMap<HTMLElement, number>` timer in `src/app/page-nav.ts` to avoid leaking timers.

## 4. Dynamic Chunk Loading

- Heavy itinerary UI, maps, and export writers load lazily via `src/app/lazy-itinerary.ts`:
  - `ensureItineraryStyles()` injects `./itinerary.min.css` (production) or `./features/itinerary/ui/itinerary.bundle.css` (dev).
  - `ensureItineraryReady()` dynamically imports `src/features/itinerary/lazy-entry.ts`, registers custom elements, and awaits `customElements.whenDefined('tp-itinerary-view')`.
  - `createServerlessPlanLazy()` creates and enriches plans without inflating startup payload.
- **Optional lazy entries:** `src/features/itinerary/ui/visa-export.lazy.ts` and `src/features/trip-history/ui/history-import-dialog.lazy.ts` (zero-dependency `.xlsx`/`.xls`/`.csv` reader, 5-sheet template exporter & AI Prompt generator; renders as a `100dvh` Full-Viewport App Sheet on Mobile `<= 768px` / `html[data-platform="mobile"]` with 3 isolated `role="tabpanel"` views, fixed header/tabs, single internal scroll body, and pinned Save CTA footer).
- Stale-chunk recovery is centralized in `importWithChunkRecovery()` / `recoverChunkFromManifest()` (`src/common/data/chunk-recovery.helper.ts`), fetching `./chunk-manifest.json` (`cache: 'no-store'`) across `src/app/guide-hint.ts`, `src/app/lazy-itinerary.ts`, `src/app/boot-trip-events.ts`, `src/app/boot-trip-history-events.ts`, `src/app/platform/platform-shell.loader.ts`, `src/features/map/index.ts`, `src/features/itinerary/ui/bindings/trip-tool-actions.helper.ts`, and `src/features/itinerary/ui/controllers/async-data.controller.ts`.
- **3-Tier Isolated Adaptive UI & Live Shell Swap:**
  - `src/core/platform/device-profile.ts` (`detectUiPlatform`, `getActiveUiPlatform`, `shouldWatchPlatformResize`, `watchUiPlatformChanges`) resolves `'desktop' | 'tablet' | 'mobile'` by priority: `?platform=`/`?ui=` override → Tablet hardware (iPad `744×1133`/`834×1194`/`1194×834`, iPadOS Mac-masquerade with `maxTouchPoints > 1`, Android Tablet) → Phone hardware lock (`iPhone`/Android Mobile locked `'mobile'` even in landscape `812×375`) or `< 744px` → PC/Mac window split (`744–1199px` `'tablet'`, `>= 1200px` `'desktop'`).
  - `src/app/platform/platform-shell.loader.ts` sets `html[data-platform]` at boot, dynamically imports ONLY the active isolated shell (`src/app/platform/ui-desktop/desktop.shell.ts`, `ui-tablet/tablet.shell.ts`, or `ui-mobile/mobile.shell.ts`) and scoped CSS (`platform-desktop.min.css` bundling `desktop-shell.css` + `desktop-workspace.css`, `platform-tablet.min.css`, `platform-mobile.min.css` bundling `mobile-shell.css` + `mobile-landscape.css` for narrow `370×804` portrait `<= 42%` chrome and `804×371` landscape below-header map & non-sticky compact header with zero Desktop/Tablet leakage), and caches loaded shells/stylesheets in RAM.
  - **Unified Desktop Workspace Shell (`html[data-platform="desktop"]`, `>= 1200px`):** All 5 workspaces (Hotels, Food, Play, Step 5 Map, `#timeline`) share `src/common/ui/desktop-workspace-shell.helper.ts` + `src/app/platform/ui-desktop/desktop-workspace.css` (`260px + 1fr` List Mode with hidden Zone B filter strip, `4:6` `minmax(400px, 4fr) minmax(0, 6fr)` Split-Map Mode on Steps 2–5, and compact edge-to-edge `minmax(400px, 44%) minmax(0, 1fr)` `10px`-gap `12px`-padded Split-View on `#timeline` filling `calc(100dvh - 184px)` with `0` impact on Tablet/Mobile shells).
  - On Desktop PC/Mac window resize across `1200px`/`744px` (`120ms` debounce), `tp:platform-changed` triggers `handlePlatformShellSwap()` on `<tp-itinerary-view>`, re-morphing from the same Headless RAM state with `0` page reload and `0` extra API requests.
- `scripts/build.js` emits `dist-web/`, `platform-{desktop,tablet,mobile}.min.css`, `chunk-manifest.json`, and `sw.js`.

## 5. Persistence: `localStorage`, `IndexedDB` & Service Worker

| Storage Layer | Implementation | Responsibility |
| :--- | :--- | :--- |
| `localStorage` | `src/common/data/storage.helper.ts` (`lsGet`, `lsSet`, `lsRemove`, `lsGetJson`, `lsSetJson`, TTL bags) | Lightweight app state & cache keys (`tp_*` convention; weather cache via `WEATHER_CACHE_PREFIX` in `src/features/itinerary/infrastructure/weather.api.ts`) |
| Trips `IndexedDB` + cross-tab sync | `src/services/db.service.ts` (`loadTripsFromDb`, `saveAllTripsToDb`, `broadcastSync`, `subscribeSync`, `requestPersistentStorage`) | Durable trip records and cross-tab sync notifications |
| Map tile `IndexedDB` | `src/features/map/infrastructure/map-tile-indexeddb.store.ts` & `map-tile-cache.service.ts` | Bilingual offline map tile storage & retrieval |
| Offline package | `src/services/offline-package.service.ts` (`downloadTripOfflinePackage`, `loadTripOfflinePackage`, `hydratePlanFromOfflinePackage`, `restoreCanonicalUrlsFromOfflineBlobs`, `deleteTripOfflinePackage`) | Full trip offline bundle; always restore canonical `https://` URLs before saving (never persist `blob:`) |
| Service Worker | `src/sw.js` & `src/sw-register.js` | Precaches app shell + lazy CSS (`itinerary.min.css`, `trip-form.min.css`), guards Cache API with `event.waitUntil`, and handles offline reloads; `theme-tokens.css` defines native-first font stacks & `.tp-mono` inline at frame 0 (zero `local('Arial')` `@font-face` FOUT on iOS WebKit page switches) |

## 6. CloudDB Sync & Payload Budget

- Environment isolation (`src/services/firebase-env.ts`): `detectAppEnv()`, `isTestEnvironment()`, `getActiveFirebaseConfig()`. Test collections use the `test_` prefix on `localhost` or `?env=test`.
- Cloud sync orchestration (`src/services/cloud-db.service.ts`): `CLOUD_SYNC_DEBOUNCE_MS`, `pushTripsToCloud()`, `pullTripsFromCloud()`, `getCloudSyncStatus()`, `resetCloudSyncDiffCache()`.
- Sanitization (`src/services/cloud-payload.helper.ts` + `src/services/cloud-payload-entities.helper.ts`): `sanitizeCloudUrl()`, `stripHeavyValuesDeep()`, `sanitizeTripForCloud()`; entity sanitizers preserve `addressEn`, `addressVi`, `addressLocal`, `googlePlaceId`, and sanitized `bilingual` maps on places, itinerary blocks, and hotels while stripping base64/blob/heavy strings.
- Budget thresholds (`src/services/cloud-payload-budget.helper.ts`):
  - `CLOUD_BATCH_TARGET_BYTES`: **`120 KB`** (`120 * 1024`)
  - `CLOUD_SINGLE_TRIP_WARN_BYTES`: **`128 KB`** (`128 * 1024`)
  - `CLOUD_PAYLOAD_TARGET_BYTES` / `CLOUD_PAYLOAD_MAX_BYTES`: **`140 KB`** (`140 * 1024`)
  - `CLOUD_PAYLOAD_CHUNK_THRESHOLD_BYTES`: **`400 KB`** (`400 * 1024`)
  - `CLOUD_PAYLOAD_WARN_BYTES`: **`512 KB`** (`512 * 1024`)
  - Helpers: `getUtf8ByteLength()`, `deduplicateTripsForCloud()`, `trimTombstonesForCloud()`, `compactTripForTightBudget()` (compacts `flights`, `returnFlights`, `trains`, `returnTrains` and keeps `addressEn`/`googlePlaceId` on blocks), `packTripsIntoBatches()`, `fitTripsWithinByteBudget()`.

## 7. Server, Cloud Proxy & CI/CD

| Component | Path | Responsibility |
| :--- | :--- | :--- |
| Local dev server | `server.js` | Serves `dist-web/` on `http://localhost:3730`, `/api/*` endpoints |
| Scrapers & parsers | `server/flights.service.js`, `server/scrapers/hotels.scraper.js`, `server/scrapers/scraper.orchestrator.js`, `server/notebook-parser.js` | API-first enrichment, parallel scraping, NotebookLM server parser |
| Cloud proxy | `cloudflare-worker/worker.js` (`cloudflare-worker/wrangler.toml`) | Origin-whitelisted Firebase proxy with Service Account JWT signing |
| Build & deploy | `scripts/build.js`, `.github/workflows/deploy-pages.yml` | Bundles `dist-web/` with cache versioning and deploys to GitHub Pages (Node 24) |
