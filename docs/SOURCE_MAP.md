# Source Code Map — Du Hí (Travel Planner)

## Root & Config
- [package.json](../package.json) — Scripts (`check`, `check:all`, `check:fast`, `typecheck`, `test`, `test:e2e:{desktop,tablet,mobile,all}`, `build:web`, `web`), zero runtime dependencies.
- [server.js](../server.js) — Local dev server (`http://localhost:3730`), on-the-fly esbuild bundling, `/api/*` endpoints.
- [scripts/build.js](../scripts/build.js) — Production `dist-web/` bundler, cache-version generator, `__TP_CLOUD_PROXY_URL__` injection.
- [scripts/check-all.js](../scripts/check-all.js) — 15-stage Pre-Flight Gate (`rules`, `patterns`, `clean-oop`, `deps`, `i18n`, `css-tokens`, `dead-code`, `security`, `dom`, `a11y-perf`, `perf`, `oxlint`, `unslop-detect`, `typecheck`, `unit-cft-tests`).
- [.github/workflows/deploy-pages.yml](../.github/workflows/deploy-pages.yml) — GitHub Actions CI/CD deploying `dist-web/` to GitHub Pages (Node.js 24).

## Frontend Core & Services (`src/`)
- [src/index.html](../src/index.html) — App shell, header (`Du Hí` + inline `Live` badge + Uiverse dark/light switch), main pages, bottom nav & sheet mounts.
- [src/main.ts](../src/main.ts) — Composition root only: imports `virtual:theme-manifests` / `virtual:event-manifests`, registers Web Components, calls `boot()` from `src/app/boot.ts` (page/step routing in `page-nav.ts`, event bus `tp:save-plan` / `tp:update-plan` / `tp:delete-saved-trip` / `tp:cloud-pulled` / `tp:submit-trip` in `boot-trip-events.ts`, duplicate-save dialog in `duplicate-trip-dialog.ts`, Cloud DB auto-sync in `cloud-sync.ts`).
- [src/main.css](../src/main.css) — Shell layout, Uiverse switch, sliding glider pill styles, checkboxes/radios/view-transitions, mobile responsive rules.
- [src/sw.js](../src/sw.js) — Offline-first Service Worker with versioned pre-cache; registered by [src/sw-register.js](../src/sw-register.js) (loaded from `index.html`).
- [src/core/](../src/core/index.ts) — `CoreElement`, `types/models.ts`, `types/virtual.d.ts`, `i18n/locales/` (`vi.ts`, `en.ts`), `plugins/theme.registry.ts` (`ThemeRegistry`), `ui/glider.helper.ts`, `ui/ui-preferences.store.ts`, `ui/styles/theme-tokens.css`.
- [src/services/cloud-db.service.ts](../src/services/cloud-db.service.ts) — Default Cloudflare Worker Proxy (`du-hi-cloud-proxy.mquandvr.workers.dev`), single-flight sync queue, sparse-array & tombstone parsing.
- [src/services/db.service.ts](../src/services/db.service.ts) — IndexedDB persistence + `BroadcastChannel` multi-tab sync + `navigator.storage.persist()`.
- [src/services/ux.service.ts](../src/services/ux.service.ts) — `startViewTransition`, Navigation API / hash routing, Intent state, Screen Wake Lock, Haptics (skips `startViewTransition` on engines where it crashes, e.g. WebKit).

## Shared Components (`src/components/`)
- [app-bottom-nav.ts](../src/components/app-bottom-nav.ts) — Solid opaque mobile tab bar (`Lập kế hoạch`, `Lịch sử`, `Công cụ`).
- [app-bottom-sheet.ts](../src/components/app-bottom-sheet.ts) — Mobile gesture bottom sheet for quick theme/scheme/layout/language/wakelock tools.
- [app-loading-stage.ts](../src/components/app-loading-stage.ts) & [app-scraper-stage.ts](../src/components/app-scraper-stage.ts) — Animated dual-suitcase compass loading stage.
- [app-offline-banner.ts](../src/components/app-offline-banner.ts) — Real-time offline banner & SW update prompt.
- [app-intent-panel.ts](../src/components/app-intent-panel.ts) — Resume panel showing the last session intent (`IntentState`: last page, trip, destination, route).
- [app-select.ts](../src/components/app-select.ts) — Custom accessible dropdown replacement for native `<select>`.

## App & Common (`src/app/`, `src/common/`)
- `src/app/` — `boot.ts`, `boot-shell.ts`, `boot-trip-events.ts`, `app-state.ts`, `page-nav.ts`, `planning-pipeline.ts`, `cloud-sync.ts`, `duplicate-trip-dialog.ts`, `lazy-itinerary.ts`, `guide-hint.ts`.
- `src/common/` — `data/` (`storage`, `network` timeout/retry/mirror, `clipboard`), `formatters/` (`currency`, `datetime`, `address`, `map-links`), `ui/` (`action-cluster`, `day-selector-pills`, `filter-chip-group`, `popover-menu`, `safe-image`, `image-url-optimizer` + LQIP, `image-progressive-loader`, `image-fallback`, `map-viewport`).

## Features (`src/features/`)
- **Trip Form (`trip-form/`)**: `domain/city-catalog.ts`, `domain/trip-form.validator.ts`, `ui/city-combobox.ts`, `ui/date-range-picker.ts`, `ui/trip-form.element.ts`.
- **Planner Pipeline (`planner-pipeline/`)**: `infrastructure/planner.api.ts` + status element.
- **Hotel (`hotel/`)**: `domain/` (bounds cache, gallery), `infrastructure/` (area source, Wikimedia images), `ui/` (`hotel-card|list|toolbar.renderer.ts`, `hotel-filters.helper.ts`, `hotel-map.element.ts`, `styles/`).
- **Map (`map/`)**: `domain/` smart tiles & bounds, `infrastructure/` tile cache (IndexedDB, overzoom), `ui/trip-map.element.ts`, `trip-map.renderer.ts`, `offline-schematic.renderer.ts`, `styles/`.
- **Transport (`transport/`)**: `domain/transport-registry.ts`, `flight-transport.{strategy,renderer}.ts`, `train-transport.{strategy,renderer}.ts`, `rail-network.data.ts`; `ui/flights.{renderer,helper}.ts`, `train-section.renderer.ts`, `trains.helper.ts`, `train-transport.css`. See [TRANSPORT.md](TRANSPORT.md).
- **Itinerary (`itinerary/`)**:
  - `domain/` — `route-optimizer.ts`, `route.helper.ts`, `plan.factory.ts`, `budget-detail.helper.ts`, `custom-place.helper.ts`, `hotel-place-sync.helper.ts`, `place-media.helper.ts`, `timezone-*.ts`, `weather-simulation.*`, `visa-export.helper.ts`, exporters (`itinerary-export.ts`, `xlsx-writer.ts`, `docx-writer.ts`, `zip-writer.ts`).
  - `infrastructure/` — `osm-places.api.ts`, `osm-destination.service.ts`, `osm-reverse-geocode.service.ts`, `weather.api.ts`.
  - `ui/itinerary-view.element.ts` — orchestrator, with `controllers/` (`*.controller.ts`), `bindings/` (`bind-*.ts`), `renderers/` (`*.renderer.ts`), `styles/` (incl. `itinerary-mobile-responsive.css`).
- **Notebook Bridge (`notebook-bridge/`)**: see [NOTEBOOK_BRIDGE.md](NOTEBOOK_BRIDGE.md).
- **Guide (`guide/`)**: `ui/user-guide.dialog.ts`, `guide.steps.ts`, `guide.screens.ts`.
- **Trip History (`trip-history/`)**: `infrastructure/history.store.ts` (localStorage + IndexedDB, `findDuplicateTrip`, 60-day tombstones), `domain/data-transfer.ts` (`mergeTrips`), `ui/history-page.element.ts`.
- **Notifications (`notifications/`)**: `toast.element.ts` (`<tp-toast>`).
## Backend & Cloud Proxy (`server/`, `cloudflare-worker/`)
- [server/flights.service.js](../server/flights.service.js) — API-first flight fares + Google Flights / Trip.com deep links.
- [server/scrapers/hotels.scraper.js](../server/scrapers/hotels.scraper.js) — API-first OSM/Nominatim/Photon/Wiki hotel enrichment + fallback cache.
- [server/scrapers/scraper.orchestrator.js](../server/scrapers/scraper.orchestrator.js) — Parallel flight/hotel/places scrape orchestrator.
- [cloudflare-worker/worker.js](../cloudflare-worker/worker.js) — Cloudflare Worker Firebase proxy with Origin whitelist + Google OAuth2 Service Account JWT signing.
- [cloudflare-worker/wrangler.toml](../cloudflare-worker/wrangler.toml) & [cloudflare-worker/README.md](../cloudflare-worker/README.md) — Wrangler config & deploy guide.

## Tests (`tests/`)
- `tests/ut/` — Unit tests (`history_store`, `data_transfer`, `route_optimizer`, `core_smoke`, `flights`, `hotels`, `calendar`, etc.).
- `tests/cft/` — Cross-feature integration tests.
- `tests/e2e/` — Playwright specs (`full-matrix-and-audit.spec.ts`, `iphone-touch-and-full-flow.spec.ts`) across `desktop` / `tablet` / `mobile` projects configured in [playwright.config.ts](../playwright.config.ts).

## Docs Index
- [ARCHITECTURE.md](ARCHITECTURE.md) · [USER_FLOWS.md](USER_FLOWS.md) · [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) · [TESTING.md](TESTING.md) · [TRANSPORT.md](TRANSPORT.md) · [NOTEBOOK_BRIDGE.md](NOTEBOOK_BRIDGE.md)
