# Architecture — Du Hí (Travel Planner)

> *"Đi đâu cũng được, miễn là cùng nhau."*

## 1. Tech Stack & Core Principles
- **Zero External Runtime Dependencies**: Pure Vanilla TypeScript ES Modules (`strict: true`, `isolatedModules: true`), Native Web Components (`<tp-*>` Light DOM + `<app-*>` Shadow DOM), Modern CSS3 (`@container`, `color-mix()`, `view-transition`), and inline SVGs.
- **Bundling & Dev**: `esbuild` via [scripts/build.js](../scripts/build.js) (`dist-web/` for GitHub Pages) and local Node HTTP server [server.js](../server.js) (`http://localhost:3730`).
- **Auto-Discovery Plugins**: [scripts/plugin-discovery.js](../scripts/plugin-discovery.js) dynamically discovers `src/themes/*/manifest.ts` and `src/events/*/manifest.ts` via virtual modules (`virtual:theme-manifests`, `virtual:event-manifests`) with 0-byte startup overhead for inactive plugins.

## 2. Bounded Contexts (DDD)
```
src/
├── core/         # Types, i18n (vi/en), CoreElement base, Theme/Event registries, UI tokens & gliders
├── components/   # Reusable Shadow/Light Web Components (<app-bottom-nav>, <app-bottom-sheet>, <app-loading-stage>, <app-scraper-stage>, <app-offline-banner>, <app-select>)
├── services/     # Infrastructure services: IndexedDB + BroadcastChannel (db.service.ts), Cloud Sync (cloud-db.service.ts), View Transitions & Wake Lock (ux.service.ts)
├── features/
│   ├── trip-form/         # City catalog, combobox, date/calendar picker, TripRequest validation
│   ├── planner-pipeline/  # API client (/api/scrape/trip, /api/flights, /api/hotels) & pipeline status UI
│   ├── itinerary/         # Domain (route-optimizer, budget, export .xlsx/MD/JSON) + UI (Flights, Hotels 6:4 Map, Day Builder Map, Day Detail Timeline, Budget, Guide)
│   ├── trip-history/      # localStorage + IndexedDB + Tombstones store, duplicate detection, JSON import/export, Cloud Sync UI
│   └── notifications/     # <tp-toast> stacked toast notification system
└── themes/       # Pluggable themes (default-theme, anime, minimalist, ...)
```

## 3. Offline-First & Cloud Sync Architecture
- **Local Persistence**: `localStorage` (`tp_saved_trips_v1`, `tp_deleted_trips_v1`) mirrored asynchronously to **IndexedDB** (`db.service.ts`) + **BroadcastChannel** cross-tab sync + `navigator.storage.persist()`.
- **Service Worker (`src/sw.js`)**: Pre-caches built assets with automatic build-hash cache busting (`dev-*` / `prod-*`).
- **Cloud Sync via Cloudflare Worker Proxy**:
  - Default endpoint: `https://du-hi-cloud-proxy.mquandvr.workers.dev` (configurable in `cloud-db.service.ts` or via build-time `__TP_CLOUD_PROXY_URL__` / GitHub Actions `vars.CLOUD_PROXY_URL`).
  - [cloudflare-worker/worker.js](../cloudflare-worker/worker.js) enforces `ALLOWED_ORIGINS` CORS whitelist and authenticates to Firebase Realtime Database using **Google OAuth2 Access Tokens** signed via Web Crypto API (`RSASSA-PKCS1-v1_5`) from `FIREBASE_SERVICE_ACCOUNT` secret (zero legacy Database Secrets, zero secrets exposed to frontend).
  - Deletion **tombstones** (`Record<tripId, deletedAtIso>`, 60-day TTL) + `updatedAt` timestamp comparison in `mergeTrips()` prevent deleted trips from resurrecting and prevent older cloud snapshots from overwriting newer local edits.

## 4. API-First Pricing Architecture (Local Server)
- [server/flights.service.js](../server/flights.service.js) & [server/scrapers/hotels.scraper.js](../server/scrapers/hotels.scraper.js) follow **Network-First, Cache-Fallback**: live APIs are queried first for fresh prices; TTL caches are only used as fallback when upstream APIs fail or time out.
- On static GitHub Pages (`!isLocalApiHost()`), [serverless-plan.factory.ts](../src/features/itinerary/domain/serverless-plan.factory.ts) generates full client-side plans with live OTA deep links (Google Flights, Trip.com, Booking, Agoda).
