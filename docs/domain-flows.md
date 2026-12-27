# Domain Flows & Business Invariants (`docs/domain-flows.md`)

> Pure business rules live in `src/features/*/domain/` (zero DOM, zero `fetch`). Every invariant below must stay synchronized across planner, timeline, exports, and tests.

## 1. Boot, Sync & Saved Trip Lifecycle

- **Boot & sync (`src/app/boot.ts`):** Loads UI preferences (`theme`, `colorScheme`, `layout`, `density`) and `vi`/`en`, syncs gliders (`syncGliders`), hydrates from `localStorage` → `IndexedDB` (`loadTripsFromDb`) → Cloud DB (`pullTripsFromCloud`), and merges tombstones (`mergeDeletedTombstones`) + trips (`mergeTrips` keeping newest `updatedAt`). An ephemeral default trip (`isBootDefault`) is never pushed to Firebase.
- **Inline edit & save (`src/app/boot-trip-events.ts`):** Submitting route/filter changes triggers fresh API-first fetching; changing only dates/guests/rooms scales prices and clamps stop days without losing selections. Before saving (`tp:save-plan`), `findDuplicateTrip()` checks normalized `origin + destination + departDate + returnDate` across distinct IDs and opens the duplicate-trip dialog (`src/app/duplicate-trip-dialog.ts`).

## 2. Combined Budget & Mixed Transport (Flights & Trains)

- **Single source:** `buildDetailedBudgetBreakdown()` in `src/features/itinerary/domain/budget-detail.helper.ts`, paired with `buildDayScheduleCosts()` and `scaleBudgetVnd()` in `src/features/itinerary/domain/day-budget.helper.ts`.
- **Strategy registry:** `src/features/transport/domain/transport-registry.ts` registers flight (`flight-transport.strategy.ts`) and train (`train-transport.strategy.ts`, backed by `rail-network.data.ts`) strategies.
- **Invariants:**
  - All totals rendered in `<budget-summary>`, `<selection-summary-strip>`, detailed budget breakdowns, day pills (`Ngày 1..N`), day headers (`Lộ trình tối ưu · Ngày k`), and individual timeline block/transit costs must derive from the same `DetailedBudgetReport` with **`0 ₫` delta** (`sum(visibleBlockCostsInDay[k]) === displayedDayHeaderTotal[k] === displayedDayPillTotal[k] === dayTotals[k]`).
  - Hotel check-in/return blocks (`category: 'hotel'`) and airport/rail terminal blocks (`category: 'airport' | 'station'`) NEVER display nightly hotel rates or intercity ticket prices as daily costs; they contribute `0 ₫` to `dayTotals` and display non-monetary badges (*Đã tính trong tiền phòng / Included in hotel*, *Đã tính trong vé chặng / Included in ticket*) because those costs are accounted for in the **Accommodation** and **Flights / Main Transport** sections.
  - Local transport legs (`route.legs`) scale per-leg by `priceMode` (`group` ↔ `perPerson`) and attach to their destination block (or a compact day transit summary row when `blocks` is empty), ensuring closed-loop `0 ₫` summation across all `guests` counts (including non-divisible counts such as `3` guests) and `hotelRooms`.
  - Outbound and return legs may use the same or mixed modes (e.g., flight out, train back); both contribute once without double-counting return legs.
  - Scale consistently across `guests`, `nights`, `hotelRooms`, and transport legs. Routes with no direct rail suggest multimodal options (station + ferry) or switching to flights.
  - Clicking a train card (click-only, no hover) opens the station route map; `station` stops are inserted into Day 1 / last day.

## 3. Route Optimization & 3-Tier Itinerary

- **Route optimizer:** `optimizeDayStops()`, `getPlaceDays()`, and `optimizeTripRoutes()` in `src/features/itinerary/domain/route-optimizer.ts` (and `buildItineraryFromRoutes()` in `src/features/itinerary/domain/route.helper.ts`).
- **3-Tier Itinerary builder:** `stopToItineraryBlock()` and `buildPlanItineraryFromNotebook()` in `src/features/notebook-bridge/domain/notebook-itinerary.helper.ts`.
- **Invariants:**
  - Respects opening hours and timezone rules (`src/features/itinerary/domain/timezone-hours.helper.ts`, backed by `src/features/itinerary/domain/timezone-city.data.ts`).
  - Keeps daily schedules ordered geographically and grouped by period/tier (morning / midday / afternoon / evening) without dropping selected places.
  - `buildItineraryFromRoutes()` sets `estimatedCostVnd = 0` and clean inclusion `costNote` labels for `hotel`, `airport`, and `station` blocks, and scales `estimatedDayCostVnd` by `guests` for `food`/`play` blocks plus local `route.legs` so stored daily estimates stay aligned with `buildDetailedBudgetBreakdown()`.
  - Switching `Cả nhóm` (`group`) ↔ `1 người` (`perPerson`) synchronously patches `<trip-header-bar>`, `<budget-summary>`, day pills, day headers, block/transit prices, and the Budget & Checklist rail/dialog via `morphElementFromHtml` / `patchText`.
  - Field naming: `ItineraryBlock.placeId` stores internal `TripPlace.id`; external Google Place IDs use **`googlePlaceId`**.
  - Two-way sync between `<page-planner>` and `<page-itinerary>` must never clobber `_viewMode`, reset active planner steps, or leak stale state into a newly created trip.

## 4. Navigation: *View Itinerary* -> `#timeline`

- Navigation orchestration lives in `src/app/page-nav.ts` and `src/app/pages/app-router.element.ts`.
- Clicking **Xem lịch trình / View Itinerary** from saved trips or planner actions MUST route directly to **`#timeline`** (`<page-itinerary>`), skipping the pipeline status step without double-firing `page:enter` telemetry or tearing down Keep-Alive DOM.
- `<page-itinerary>` presents a single compact row sub-bar on Desktop & Tablet (`>= 768px`): fit-content pill tabs (*Daily Schedule / Guide* with sliding `.tp-glider-pill` via `syncGliders()`) on the left and a single right-aligned **Budget & Checklist** toggle pill (`#btn-toggle-budget-rail`) on the right, plus inline weather in `<trip-header-bar>`. On Mobile (`< 768px`), tabs and the budget pill wrap compactly within the `<= 42%` above-the-fold chrome budget.
- `<page-itinerary>` always auto-saves (no bottom *Save plan* CTA). Clicking a schedule card body or title text does NOT jump to the map; map focus/pan happens strictly via the explicit `📍` pin button inside `<trip-place-actions>`.
- **Eager Itinerary Image Preload & Cross-View Image Sync:**
  - Single resolver: `resolveItemDisplayImage(item, plan, cacheLookup?)` in `src/features/itinerary/domain/place-media.helper.ts` resolves an item's photo from its own fields → `plan.places` → `plan.hotels` (by `placeId` or normalized name via `normalizeEntityNameKey()`) → `findCachedPlaceImageUrlSync()` in `src/services/place-image-cache.helper.ts`.
  - Background enrichment (`enrichMissingPlanImages` in `src/features/itinerary/ui/controllers/place-image-sync.controller.ts`) runs automatically on trip load/sync across hotels, places, and unlinked `itinerary[].blocks` with bounded concurrency (`5` workers), prioritizing timeline items (`priority: 0`), calling `preloadImageUrls()` via `new Image()`, and flushing resolved timeline items immediately so Timeline, Map Popup, and Planner cards stay 100% synchronized.
  - Timeline thumbnails (`.tp-vtl-thumb-frame` / `.tp-vtl-thumb`) render directly with `loading="eager"` (`fetchpriority="high"` on the first real thumbnail, never trapped in `data-src`), showing `<trip-skeleton-player>` while loading and falling back to topic SVG only when no real photo exists or loading fails/times out.

## 5. NotebookLM Data Bridge (2-Prompt Bilingual VI/EN)

- **Prompt generation:** `src/features/notebook-bridge/domain/notebook-prompt.helper.ts` + `src/features/notebook-bridge/domain/notebook-sample-schema.helper.ts` (`buildSampleJsonSchema()`).
- **Validation & sanitization:** `notebook-json.validator.ts`, `notebook-json-coerce.helper.ts`, `notebook-import-guards.helper.ts` (rejects non-JSON, `> 2 MB` files, and unsafe URLs such as `javascript:`), and `notebook-transport.sanitizer.ts`.
- **Merge, hydration & UI:** `notebook-merge.helper.ts` (`fill_missing` only fills gaps), `src/features/notebook-bridge/infrastructure/notebook-hydration.service.ts`, `src/features/notebook-bridge/ui/notebook-bridge-dialog.renderer.ts`, `<tp-import-progress>` (`import-progress.element.ts`), and server parser `server/notebook-parser.js`.
- **Invariants:**
  - Single entry point: one **NotebookLM** button (`#tools-btn-notebook`) in the first action group of `<page-tools>` (`src/app/pages/page-tools.markup.ts`), synced to the active step's smart scope via `ActiveTripToolsContext.notebookScope`. Removed from `<trip-header-bar>` to maximize mobile above-the-fold space.
  - Responsive dialog & copy feedback: `#tp-notebook-bridge-dialog` scales cleanly across Desktop (`>= 1200px`: `min(1040px, 90vw)` × `min(86dvh, 860px)`), Tablet (`768–1199px`: `min(92vw, 860px)` × `<= 88dvh`), and Mobile (`< 768px`: fullscreen `100vh`/`100dvh`, `border-radius: 0`, `>= 44×44px` SVG close, `contain: none` on open ancestor page), with flex-column auto-growing `<textarea>` and wrapped `Phạm vi` chips. Copy Prompt 1 / Prompt 2 / JSON Schema reuse `copyButtonWithFeedback()` (`2200ms` `.is-copied` Light/Dark state + `#tp-nb-copy-status` `aria-live="polite"` + Top-Layer `<tp-toast>`).
  - Flow: copy Prompt 1/2 → upload `.json` (`<= 2 MB`) → validate → sanitize → merge → open `#timeline` directly → hydrate images/coords in background via `<tp-import-progress>`.
  - Supports bilingual **VI / EN** across all 5 sections (*Flights/Trains, Hotels, Food, Activities, 3-Tier Auto Itinerary*) plus `lite`, `full`, `budget` detail levels.
  - Merged imports must preserve existing `trains` and `guide` fields across cloud sync and offline saves.

## 6. Weather Forecast (Open-Meteo + Seasonal Fallback)

- **Live API + cache:** `src/features/itinerary/infrastructure/weather.api.ts`
  - `buildOpenMeteoForecastUrl()`, `fetchTripWeatherApi()`
  - `buildWeatherCacheKey()`, `readCachedTripWeather()`, `writeCachedTripWeather()` (`WEATHER_CACHE_PREFIX`)
  - `findDayWeather()`, `findHourlyWeather()`
- **Seasonal fallback:** `src/features/itinerary/domain/weather-simulation.helper.ts` (`generateSimulatedTripWeather()`, `ensureVariedTripWeather()`), backed by `src/features/itinerary/domain/weather-simulation.data.ts`.
- **Advisory & rendering:** `src/features/itinerary/domain/weather-advisory.helper.ts` and `src/features/itinerary/ui/renderers/itinerary-weather.renderer.ts` (`renderSafeWeatherIcon()`, `renderInlineWeatherBar()`, `renderWeatherFullscreenDialog()`).
- **Invariants:**
  - Live forecast runs through fail-fast timeout and falls back cleanly to seasonal simulation when dates are out of Open-Meteo range or the device is offline.
  - Inline weather badge sits on the `<trip-header-bar>` route headline (`Nơi đi → Nơi đến`) and opens the fullscreen `<dialog id="tp-wx-fs-dialog">` (`100dvh` with `vh` fallback) on tap.

## 7. 3-Tier Display, Map Interactions & Exports

- **3-Tier Display (`List Mode ↔ Split Map + Slide-Over Detail Drawer`) across 5 surfaces (Step 2 Hotels, Step 3 Food, Step 4 Play, Step 5 Map, `#timeline`):**
  - Desktop (`>= 1024px`) `List Mode` enforces **Single Filter Surface**: shows a ~260px sticky left sidebar (Map Preview CTA + vertical filters) alongside rich horizontal cards and **hides** duplicate horizontal filter chip/dropdown bars (`.tp-hotel-filters` on Hotels; `.tp-single-chip-row` on Food/Play/Map). Mobile (`< 768px`) hides the desktop sidebar to preserve the `<= 42%` above-the-fold chrome budget and exposes a compact `Show on map` chip opening fullscreen `#tp-mobile-map-sheet-dialog` (`100vh`/`100dvh`).
  - `Split Map Mode` (`minmax(360px, 35%) 1fr` desktop, `minmax(300px, 40%) 1fr` tablet) is **viewport-locked** (`height: calc(100dvh - var(--tp-chrome-offset))`) with independent list scrolling, moves filters into a single compact sticky header inside the left list column (`<= 96px`, Hotels `renderHotelSplitCompactHeader()` + `Bộ lọc` popover), and adds `<` list collapse, SVG `Close map`, bottom drag-scrollable Quick Area Pills (`split-map-shell.helper.ts`), price pills on Steps 2/3/4, and day/order pins (`D1..Dn` / `#1, #2` with `--day-color`) on Step 5 & `#timeline`.
  - **On-Demand Budget Slide-Over Drawer:** Detailed Budget Breakdown (`#tp-budget-fs-dialog`) is **closed by default** across Steps 2–5 and `#timeline` (no bottom table tail). Clicking the single `#btn-toggle-budget-rail` pill opens it as a full-height slide-over drawer (`min(460px, 90vw)` desktop/tablet with `#btn-swap-budget-side` Left/Right toggle; `100dvh` fullscreen mobile) showing `0 ₫` delta totals from `DetailedBudgetReport`.
  - Clicking a card image/title/body on all 5 surfaces opens `<trip-place-detail-drawer>` (`src/common/ui/trip-place-detail-drawer.ts`, view-model in `src/features/itinerary/domain/place-detail.helper.ts`, pure Haversine nearby lookup in `src/features/itinerary/domain/nearby-places.helper.ts` with `0` external `fetch`, `0 ₫` delta with `DetailedBudgetReport`, and inclusion badges for `hotel`/`airport`/`station` on `#timeline`). Its adaptive **Bento Media Gallery** (`1`, `2`, `3`, `4` with `is-span-wide`, `5+` with `+N` badge) hides the duplicate thumbnail strip (`hideThumbs` / `data-hide-thumbs="1"`), locks height with `object-fit: cover` (`CLS = 0.00`), and covers 100% viewport height (`100dvh`).
  - **Map click-only invariant:** `src/features/map/ui/trip-map.element.ts` and `src/features/hotel/ui/hotel-map.element.ts` open popups only on explicit click/focus — never on hover. Clicking a card opens the Detail Drawer without jumping the map; map focus/pan occurs only via the explicit `📍` pin action, a map marker, or `View on map` inside the Drawer.
  - **Modal Background Scroll Lock:** Every `<dialog>` modal (`Detail Drawer`, `Mobile Map Sheet`, `NotebookLM`, `Weather`, `Budget`, `Add Place`, `Gallery`, `Duplicate Trip`) opens via `openModalDialogWithScrollLock()` (`src/common/ui/modal-scroll-lock.helper.ts` + `modal-scroll-lock.css`), toggling `.tp-has-open-modal { contain: none !important; }` on its Keep-Alive page ancestor and locking background scroll with `0` CLS (no `overflow: hidden` / `position: fixed` on `html`/`body`).
- **Deep-Link Fidelity (Google Flights & Google Maps Hotel):**
  - Flight cards (`src/features/transport/ui/flights.helper.ts`, `src/features/transport/domain/flight-transport.strategy.ts`) encode `https://www.google.com/travel/flights?tfs=<base64url>&tfu=EgYIABAAGAA&curr=VND&hl=<vi|en>` via the zero-dependency Protobuf encoder in `src/common/formatters/deep-links.helper.ts`, pinning per-leg dates, explicit `max_stops=0` for direct flights, per-leg 2-char IATA carrier codes (without locking an unselected partner leg to a mismatched carrier), guest count (`1..9`), cabin (`1..4`), and trip type (`1=RT`, `2=OW`).
  - Hotel actions on Step 2 Hotels (`hotel-card.renderer.ts`, `hotel-map-popup.renderer.ts` via `HotelMapBase` + `render-maps.helper.ts`) and hotel rows on Step 5 Map (`itinerary-map-tab.renderer.ts`) forward `buildHotelStayContext(plan.request)` (`departDate`, `returnDate`, `guests`) into `<trip-place-actions>` / `buildGoogleMapsHotelUrl()` to pin check-in, UTC nights, and guests (with optional `/@lat,lng,16z`), while Food, Play, Station/Airport, and `#timeline` preserve standard `buildGoogleMapsUrl()` (`?api=1&query=`).
- **Bilingual map tiles:** Tile cache keys include language (`vi` | `en`) via `src/features/map/infrastructure/map-tile-cache.service.ts`.
- **Exports:** `src/features/itinerary/domain/itinerary-export.ts`, `src/features/itinerary/domain/visa-export.helper.ts`, `src/features/itinerary/domain/docx-writer.ts`, `src/features/itinerary/domain/xlsx-writer.ts`, `src/features/itinerary/domain/zip-writer.ts`. All exported place addresses & Google Maps links must go through `src/common/place-address-service.ts`.
