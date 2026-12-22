# Source Code Map — Du Hí (Travel Planner)

## Root & Config
- [package.json](../package.json) — Scripts (`check`, `check:fast`, `typecheck`, `test`, `build:web`, `web`), zero runtime dependencies.
- [server.js](../server.js) — Local dev server (`http://localhost:3730`), on-the-fly esbuild bundling, `/api/*` endpoints.
- [scripts/build.js](../scripts/build.js) — Production `dist-web/` bundler, cache-version generator, `__TP_CLOUD_PROXY_URL__` injection.
- [scripts/check-all.js](../scripts/check-all.js) — 15-stage Pre-Flight Gate (`rules`, `patterns`, `clean-oop`, `deps`, `i18n`, `css-tokens`, `dead-code`, `security`, `dom`, `a11y-perf`, `perf`, `oxlint`, `unslop-detect`, `typecheck`, `unit-cft-tests`).
- [.github/workflows/deploy-pages.yml](../.github/workflows/deploy-pages.yml) — GitHub Actions CI/CD deploying `dist-web/` to GitHub Pages (Node.js 24).

## Frontend Core & Services (`src/`)
- [src/index.html](../src/index.html) — App shell, header (`Du Hí` + inline `Live` badge + Uiverse dark/light switch), main pages, bottom nav & sheet mounts.
- [src/main.ts](../src/main.ts) — App bootstrap, page/step routing, event bus (`tp:save-plan`, `tp:update-plan`, `tp:delete-saved-trip`, `tp:cloud-pulled`, `tp:submit-trip`), duplicate-save `<dialog>`, auto-sync Cloud DB.
- [src/main.css](../src/main.css) — Shell layout, Uiverse switch, sliding glider pill styles, checkboxes/radios/view-transitions, mobile responsive rules.
- [src/sw.js](../src/sw.js) — Offline-first Service Worker with versioned pre-cache.
- [src/core/](../src/core/index.ts) — `CoreElement`, `models.ts`, `virtual.d.ts`, `i18n/` (`vi.ts`, `en.ts`), `ThemeRegistry`, `EventRegistry`, `ui/glider.helper.ts`, `ui/ui-preferences.store.ts`, `ui/styles/theme-tokens.css`.
- [src/services/cloud-db.service.ts](../src/services/cloud-db.service.ts) — Default Cloudflare Worker Proxy (`du-hi-cloud-proxy.mquandvr.workers.dev`), single-flight sync queue, sparse-array & tombstone parsing.
- [src/services/db.service.ts](../src/services/db.service.ts) — IndexedDB persistence + `BroadcastChannel` multi-tab sync + `navigator.storage.persist()`.
- [src/services/ux.service.ts](../src/services/ux.service.ts) — `startViewTransition`, Navigation API / hash routing, Intent state, Screen Wake Lock, Haptics.

## Shared Components (`src/components/`)
- [app-bottom-nav.ts](../src/components/app-bottom-nav.ts) — Solid opaque mobile tab bar (`Lập kế hoạch`, `Lịch sử`, `Công cụ`).
- [app-bottom-sheet.ts](../src/components/app-bottom-sheet.ts) — Mobile gesture bottom sheet for quick theme/scheme/layout/language/wakelock tools.
- [app-loading-stage.ts](../src/components/app-loading-stage.ts) & [app-scraper-stage.ts](../src/components/app-scraper-stage.ts) — Animated dual-suitcase compass loading stage.
- [app-offline-banner.ts](../src/components/app-offline-banner.ts) — Real-time offline banner & SW update prompt.
- [app-select.ts](../src/components/app-select.ts) — Custom accessible dropdown replacement for native `<select>`.

## Features (`src/features/`)
- **Trip Form (`trip-form/`)**: `domain/city-catalog.ts` (28 cities + IATA + coords), `domain/trip-form.validator.ts`, `ui/city-combobox.ts`, `ui/date-range-picker.ts`, `ui/trip-form.element.ts`.
- **Itinerary (`itinerary/`)**:
  - `domain/route-optimizer.ts` — Multi-day (`days?: number[]`) route optimization & itinerary builder.
  - `domain/serverless-plan.factory.ts` — Static/GitHub Pages plan generator.
  - `domain/google-sheet-export.ts` & `domain/itinerary-export.ts` — `.xlsx` (checkbox validation), TSV clipboard, Markdown export, VND formatting.
  - `ui/itinerary-view.element.ts` — Main itinerary orchestrator (sticky summary/edit bar, inline form, price mode toggle, event bindings).
  - `ui/itinerary-flights.renderer.ts` — Google Flights-style flight rows, filters, leg timeline, OTA links.
  - `ui/itinerary-hotels.renderer.ts` — Hotels 6:4 list/map view, address-only grouping, lazy scroll, reviews, 2×2 OTA grid.
  - `ui/itinerary-map-tab.renderer.ts` & `ui/trip-map.element.ts` — Interactive Leaflet-free SVG/tile map, `DAY_COLORS`, auto-dismissing popups.
  - `ui/itinerary-tabs.renderer.ts` — Tab 3 color-coded Day Detail timeline (drag-and-drop), Tab 4 Budget & Checklist, Tab 5 Guide & Sources.
- **Trip History (`trip-history/`)**:
  - `infrastructure/history.store.ts` — `localStorage` + `IndexedDB` persistence, `findDuplicateTrip`, `tombstones` (60-day TTL).
  - `domain/data-transfer.ts` — JSON export/import validation & timestamp/tombstone-aware `mergeTrips`.
  - `ui/history-page.element.ts` — Searchable history cards, JSON I/O, Cloud Sync panel.

## Backend & Cloud Proxy (`server/`, `cloudflare-worker/`)
- [server/flights.service.js](../server/flights.service.js) — API-first flight fares + Google Flights / Trip.com deep links.
- [server/scrapers/hotels.scraper.js](../server/scrapers/hotels.scraper.js) — API-first OSM/Nominatim/Photon/Wiki hotel enrichment + fallback cache.
- [server/scrapers/scraper.orchestrator.js](../server/scrapers/scraper.orchestrator.js) — Parallel flight/hotel/places scrape orchestrator.
- [cloudflare-worker/worker.js](../cloudflare-worker/worker.js) — Cloudflare Worker Firebase proxy with Origin whitelist + Google OAuth2 Service Account JWT signing.
- [cloudflare-worker/wrangler.toml](../cloudflare-worker/wrangler.toml) & [cloudflare-worker/README.md](../cloudflare-worker/README.md) — Wrangler config & deploy guide.

## Tests (`tests/`)
- `tests/ut/` — Unit tests (`history_store`, `data_transfer`, `route_optimizer`, `core_smoke`, `flights`, `hotels`, `calendar`, etc.).
- `tests/cft/` — Cross-feature integration tests.
