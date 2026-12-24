# Architecture — Du Hí (Travel Planner)

> *"Đi đâu cũng được, miễn là cùng nhau."*

## 1. Tech Stack & Core Principles
- **Zero External Runtime Dependencies**: Pure Vanilla TypeScript ES Modules (`strict: true`, `isolatedModules: true`), Native Web Components (`<tp-*>` Light DOM + `<app-*>` Shadow DOM), Modern CSS3 (`@container`, `color-mix()`, `view-transition`), and inline SVGs.
- **Bundling & Dev**: `esbuild` via [scripts/build.js](../scripts/build.js) (`dist-web/` for GitHub Pages) and local Node HTTP server [server.js](../server.js) (`http://localhost:3730`).
- **Auto-Discovery Plugins**: [scripts/plugin-discovery.js](../scripts/plugin-discovery.js) dynamically discovers `src/themes/*/manifest.ts` and (optionally, none shipped currently) `src/events/*/manifest.ts` via virtual modules (`virtual:theme-manifests`, `virtual:event-manifests`) with 0-byte startup overhead for inactive plugins.

## 2. Bounded Contexts (DDD)
```
src/
├── app/          # Boot, app shell, page nav, planning pipeline, cloud sync, duplicate-trip dialog, lazy itinerary entry
├── common/       # Shared DRY primitives: data/ (storage, network, clipboard), formatters/ (currency, datetime, address, map-links), ui/ (FilterChipGroup, DaySelectorPills, ActionCluster, PopoverMenu, SafeImage, progressive image loader/optimizer)
├── core/         # Types, i18n (vi/en), CoreElement base, Theme/Event registries, UI tokens & gliders (never imports common/ or features/)
├── components/   # Shared <app-*> elements (bottom-nav, bottom-sheet, loading/scraper stage, offline-banner, select)
├── services/     # Infra: IndexedDB + BroadcastChannel (db), Cloud Sync (cloud-db), bilingual catalog/store, place image/reconcile, offline package, View Transitions & Wake Lock (ux)
├── features/
│   ├── trip-form/         # City catalog, combobox, date-range picker, TripRequest validation
│   ├── planner-pipeline/  # API client (/api/scrape/trip, /api/flights, /api/hotels, /api/plan/*) & status element
│   ├── hotel/             # Hotel search, filters, gallery, list & price map (6:4)
│   ├── map/               # Trip route map, popups, offline tile cache (IndexedDB), directions links
│   ├── transport/         # Transport registry + flight / regular & high-speed train strategies, rail network data, train filters & click-only station map
│   ├── itinerary/         # domain (route-optimizer, budget, export xlsx/docx/MD/JSON, timezone, visa), infrastructure (OSM, weather), ui (itinerary-view + controllers/bindings/renderers)
│   ├── notebook-bridge/   # NotebookLM JSON prompts, validator, merge, hydration & <tp-import-progress>
│   ├── guide/             # Interactive user guide dialog
│   ├── trip-history/      # localStorage + IndexedDB + tombstones store, duplicate detection, JSON import/export, Cloud Sync UI
│   └── notifications/     # <tp-toast> stack (max 3)
└── themes/       # Auto-discovered lazy theme plugins (default-theme, anime-sakura, coastal-indigo, kyoto-editorial, matcha-calm, minimal-mono, retro-passport, sunset-terracotta)
```

**Dependency rules**: `core` → nothing; `common` → `core`/`common`; features talk to each other only via `features/<name>/index.ts` barrels; `features/*/domain/` has no `document`/`window`/`fetch`.
## 3. Offline-First & Cloud Sync Architecture
- **Local Persistence**: `localStorage` (`tp_saved_trips_v1`, `tp_deleted_trips_v1`) mirrored asynchronously to **IndexedDB** (`db.service.ts`) + **BroadcastChannel** cross-tab sync + `navigator.storage.persist()`.
- **Service Worker (`src/sw.js`, registered by `src/sw-register.js`)**: Pre-caches built assets with automatic build-hash cache busting (`dev-*` / `prod-*`).
- **Cloud Sync via Cloudflare Worker Proxy**:
  - Default endpoint: `https://du-hi-cloud-proxy.mquandvr.workers.dev` (configurable in `cloud-db.service.ts` or via build-time `__TP_CLOUD_PROXY_URL__` / GitHub Actions `vars.CLOUD_PROXY_URL`).
  - [cloudflare-worker/worker.js](../cloudflare-worker/worker.js) enforces `ALLOWED_ORIGINS` CORS whitelist and authenticates to Firebase Realtime Database using **Google OAuth2 Access Tokens** signed via Web Crypto API (`RSASSA-PKCS1-v1_5`) from `FIREBASE_SERVICE_ACCOUNT` secret (zero legacy Database Secrets, zero secrets exposed to frontend).
  - Deletion **tombstones** (`Record<tripId, deletedAtIso>`, 60-day TTL) + `updatedAt` timestamp comparison in `mergeTrips()` prevent deleted trips from resurrecting and prevent older cloud snapshots from overwriting newer local edits.

## 4. API-First Pricing Architecture (Local Server)
- [server/flights.service.js](../server/flights.service.js) & [server/scrapers/hotels.scraper.js](../server/scrapers/hotels.scraper.js) follow **Network-First, Cache-Fallback**: live APIs are queried first for fresh prices; TTL caches are only used as fallback when upstream APIs fail or time out.
- On static GitHub Pages (`!isLocalApiHost()`), [plan.factory.ts](../src/features/itinerary/domain/plan.factory.ts) (`createServerlessPlan`, lazy-loaded via [lazy-itinerary.ts](../src/app/lazy-itinerary.ts)) generates full client-side plans with live OTA deep links (Google Flights, Trip.com, Booking, Agoda).

## 5. Testing Matrix (details: [TESTING.md](TESTING.md))
- **Unit / Contract**: `npm test` runs `tests/ut/*.test.js` + `tests/cft/*.test.js` on the Node test runner.
- **E2E (Playwright)**: `playwright.config.ts` defines 3 parallel projects (`fullyParallel`, 4 workers locally / 2 on CI): `desktop` (Desktop Chrome 1440×900), `tablet` (iPad mini 7 WebKit 744×1133), `mobile` (iPhone 14 WebKit 375×812). Run via `npm run test:e2e:{desktop,tablet,mobile,all}`. Each test cleans cookies/`localStorage` in `beforeEach` and mocks external networks for isolation. Lighthouse audit runs separately with `workers: 1`.

## 6. Related Docs
- [TRANSPORT.md](TRANSPORT.md) — flight/train strategies, budget & timeline sync.
- [NOTEBOOK_BRIDGE.md](NOTEBOOK_BRIDGE.md) — NotebookLM JSON import pipeline.
- [TESTING.md](TESTING.md) — checks, unit, E2E, Lighthouse.
- [SOURCE_MAP.md](SOURCE_MAP.md), [USER_FLOWS.md](USER_FLOWS.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
