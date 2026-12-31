# Shared Catalog — Single Source of Truth (`docs/shared-catalog.md`)

> **Mandatory Rule:** Before writing any new helper, formatter, network wrapper, or reusable UI element, search this catalog and reuse the existing primitive. Duplicating address formatting, `navigator.clipboard.writeText`, or `google.com/maps` URL builders outside `src/common/` is forbidden (enforced by `scripts/checks/check-patterns.js`).

## 1. Data, Network & Clipboard (`src/common/data/`)

| Module | Key Exports | Use For |
| :--- | :--- | :--- |
| `src/common/data/storage.helper.ts` | `lsGet`, `lsSet`, `lsRemove`, `lsGetJson`, `lsSetJson`, `lsReadTtlBagEntry`, `lsWriteTtlBagEntry`, `openIndexedDb`, `runIndexedDbRead`, `runIndexedDbCursor`, `runIndexedDbWrite` | Safe `localStorage` / TTL cache & `IndexedDB` transactions |
| `src/common/data/network.helper.ts` | `withAbortTimeout`, `fetchWithTimeout`, `fetchWithMirrorFallback` | External HTTP fetches with fail-fast timeout & mirror fallback |
| `src/common/data/clipboard.helper.ts` | `registerCommonNotifier`, `copyToClipboard`, `copyButtonWithFeedback` | Clipboard copy with `execCommand('copy')` fallback, `.is-copied` button feedback (`resetMs`, optional `onCopied`) & toast feedback |
| `src/common/data/chunk-recovery.helper.ts` | `importWithChunkRecovery`, `recoverChunkFromManifest` | Global stale-chunk recovery via `./chunk-manifest.json` (`cache: 'no-store'`) |
| `src/common/data/fifo-list.helper.ts` | `MAX_CANDIDATE_ITEMS`, `enforceFifoCap`, `enforceCategoryFifoCap` | Hard `100`-item FIFO cap per category (`hotels`, `food`, `play`), always pinning `selected` / day-assigned items |

## 2. Address, English Copy & Map Links (`src/common/`)

| Module | Key Exports | Invariant |
| :--- | :--- | :--- |
| `src/common/place-address-service.ts` | `toCanonicalEnglishText`, `getEnglishPlaceName`, `getEnglishFullAddress`, `getDisplayPlaceName`, `getDisplayAddress`, `getCopyableEnglishAddress`, `getLocalPlaceName`, `getCopyableLocalAddress`, `isChinaDestination`, `buildGoogleMapsUrl`, `buildGoogleMapsHotelUrl`, `buildAmapUrl`, `buildAppleMapsUrl`, `buildGeoUri`, `buildPlaceMapLinks`, `buildCopyAddressToastMessage`, `buildCopyLocalAddressToastMessage`, `copyPlaceEnglishAddress`, `copyPlaceLocalAddress` | **Canonical Single Source of Truth.** Primary Copy Address in **VI or EN** always copies canonical English `<English Place Name>, <Full English Street Address, District, City, Country>`; secondary `copyPlaceLocalAddress()` copies native name + local address (`中文 / Amap`) for Amap/DiDi/Alipay, and `buildPlaceMapLinks()` passes native Chinese to `buildAmapUrl()` on China routes while keeping `buildGoogleMapsUrl()` / `buildGoogleMapsHotelUrl()` 100% canonical English (`target="_blank" rel="noopener noreferrer"`). |
| `src/common/place-address.data.ts` | Backing address/region normalization tables | Pure data consumed by `place-address-service.ts` |
| `src/common/formatters/deep-links.helper.ts` | `bytesToBase64Url`, `extractAirlineIataCode`, `resolveGoogleFlightsCabin`, `buildGoogleFlightsTfsToken`, `buildGoogleFlightsUrl`, `parseIsoDateUtcMs`, `computeUtcStayNights`, `resolveHotelStayParams`, `buildHotelStayContext`, `formatGoogleMapsHotelUrl` | Zero-dependency pure TypeScript Protobuf wire encoder (`tfs=` Base64URL for Google Flights with per-leg date, nonstop `max_stops=0`, 2-char IATA carrier, airport submessages, passengers, cabin & trip type) and UTC stay-aware Google Maps Hotel deep-link formatter |
| `src/common/formatters/address.helper.ts` | Address formatting delegation | Delegates to `place-address-service.ts` |
| `src/common/formatters/map-links.helper.ts` | `buildMapLinks`, `buildMultiMapLinks`, `buildGoogleMapsHotelUrl`, `buildGoogleMapsUrl` delegation | Delegates to `place-address-service.ts` (supports optional `HotelStayContext`) |
| `src/common/formatters/currency.helper.ts` | Currency formatting helpers | Consistent `tabular-nums` currency display |
| `src/common/formatters/datetime.helper.ts` | `formatDateDdMmYyyy`, `formatDateRangeDdMmYyyy`, `formatGmtOffset`, `parseTimeToMinutes`, `formatMinutesToHHmm`, `resolveStayNights`, `formatHotelStars` | Locale-aware date/duration strings, UTC `returnDate - departDate` stay nights (`days - 1` fallback), and `1★..5★` hotel star normalization |

## 3. Shared UI Helpers (`src/common/ui/`)

| Module | Key Exports | Responsibility |
| :--- | :--- | :--- |
| `src/common/ui/dom-morph.helper.ts` | `morphElementFromHtml`, `morphChildren` | Fine-grained Light-DOM patching (preserves focus, `<textarea>`, and hydrated `.tp-map-tile` `src`/visibility by `data-tile-key`) |
| `src/common/ui/popover-menu.ts` | `computeClampedPopoverPosition`, `positionAnchoredElement`, `positionAnchoredPopover`, `clearAnchoredPopoverPosition`, `renderPopoverMenu`, `bindPopoverDismiss` | Clamps anchored popovers, selects, city comboboxes & desktop filter popovers within `[12px, viewport - 12px]`, auto-flips top/bottom, tracks `scroll`/`resize` (skips mobile `< 768px` fullscreen filter/select sheets) |
| `src/common/ui/image-progressive-loader.ts` | `DEFAULT_IMAGE_LOAD_TIMEOUT_MS`, `CDN_PRELOAD_CONCURRENCY`, `enhanceImageElement`, `initProgressiveImageLoader`, `preloadImageUrls`, `preloadImageUrlsBatch`, `preloadSingleImageUrl`, `reapplyImagePreferences`, `setImageQualityMode`, `setImageLoadTimeoutMs`, `isFailedImageUrl`, `markFailedImageUrl`, `isTimedOutImageUrl`, `markTimedOutImageUrl` | Progressive loading (`skeleton -> verified image -> topic fallback`) with timeout, failure cache, and chunked `Promise.allSettled` CDN preload (`6` concurrent) |
| `src/common/ui/image-lifecycle.helper.ts` | `ImageResolutionState`, `getItemImageState`, `setItemImageState`, `resetItemImageStates`, `resolveCardImageLifecycle`, `preloadSingleImageUrl`, `preloadImageUrlsBatch` | Skeleton-first image state machine (`'pending' | 'loading' | 'loaded' | 'exhausted'`); never renders *"Chưa có ảnh thực tế"* before resolution finishes |
| `src/common/ui/image-fallback.helper.ts` | `normalizeMediaTopic`, `getTopicPlaceholderDataUri`, `getFallbackImageDataUri`, `isFallbackDataUri`, `resolveFallbackKind`, `shouldSkipProgressiveImage`, `isAboveTheFoldLcpImage`, `getDestinationCoverDataUri`, `PLACEHOLDER_SVG_SPRITE` | Topic-matched inline SVG fallbacks & LQIP helpers |
| `src/common/ui/image-url-optimizer.helper.ts` | Image URL normalization & sizing helpers | Lightweight `.webp` / thumbnail URL selection |
| `src/common/ui/place-image-relevance.helper.ts` | Geo-fenced relevance scoring (`<= 1.2 km` / `<= 300m` geosearch), strict no-GPS (city + Identity Token) gate, Hotel Brand/Identity vs Street/District split + retail/mall blacklist, Food Street vs single-restaurant skyline guard, Compound POI splitter & Cross-Card Deduplication Pool (paired with `src/common/ui/place-image-query.helper.ts`, `src/common/ui/place-image-entity.helper.ts` & `src/common/ui/place-image-relevance.data.ts`) | Rejects truncated prefixes, street/mall/retail signage, single-restaurant skyline noise, wrong-country/VI-noise, scanned books, paintings/portraits & cross-card duplicates |
| `src/common/ui/safe-image.ts` | Safe image markup & fallback binding (`data-topic`, `data-place-name`, optional `fetchPriority`) | Locked `aspect-ratio` (`CLS = 0.00`), eager timeline priority, & entity-aware progressive relevance checks |
| `src/common/ui/map-viewport.helper.ts` | `TILE_SIZE`, `latLngToWorld`, `worldToLatLng`, `bindMapPanGesture` | Map projection & pan gesture (prevents stacked listeners); hover popups stay click-only (`tp-trip-map`, `tp-hotel-map`) |
| `src/common/ui/drag-scroll.helper.ts` | Horizontal drag-scroll helper (`.tp-map-area-pills`, chip rows, tabs) | Smooth chip/pill strip dragging |
| `src/common/ui/modal-scroll-lock.helper.ts` | `acquireModalScrollLock`, `releaseModalScrollLock`, `openModalDialogWithScrollLock`, `shouldPreventModalScrollEvent`, `getModalScrollLockCount`, `resetModalScrollLock` | Stack/refCount background scroll lock (`0` CLS, toggles `.tp-has-open-modal { contain: none }` on Keep-Alive page ancestor, never mutates `html`/`body` overflow/position; CSS `overscroll-behavior: contain` + `dialog::backdrop { overflow: hidden }` + `wheel`/`touchmove` boundary guard) |
| `src/common/ui/split-map-shell.helper.ts` | `extractQuickAreaPills`, `matchesSelectedAreaKey`, `renderMapPreviewSidebarCard`, `renderSplitMapOverlayChrome` (supports `hideCollapseBtn`, `hideCloseBtn`), `renderMobileMapChip`, `renderMobileMapSheetDialog` | Unified 3-tier List Mode sidebar preview, Split Map overlay controls (`<` collapse, SVG `Close map`, Quick Area Pills), and `< 768px` fullscreen `<dialog>` map sheet; Steps 3/4/5 share `src/features/itinerary/ui/renderers/place-filter-bar.helper.ts` (`renderPlaceFilterBar`) |
| `src/common/ui/desktop-workspace-shell.helper.ts` | `DESKTOP_WORKSPACE_CONSTANTS`, `renderDesktopMapToggleBtn`, `renderDesktopWorkspaceTopBar`, `renderDesktopFilterStrip`, `renderDesktopWorkspaceToolbarShell` | Single Source of Truth for Desktop (`>= 1200px`) Zone A 1-row Top Bar (`nowrap` controls + flush-left search + far-right map toggle) & Zone B Filter Strip across Hotels (`src/features/hotel/ui/hotel-desktop-toolbar.renderer.ts`), Food, Play, Step 5, and `#timeline` |
| `src/common/ui/action-cluster.ts` | Shared action button cluster | Consistent spacing & tap targets |
| `src/common/ui/day-selector-pills.ts` | Shared day selector strip (`N1..Nn`) | Reusable across planner & itinerary |
| `src/common/ui/filter-chip-group.ts` | Shared filter chip row | Keeps default filter `<= 1` horizontal row |

## 4. Shared Custom Elements (Light-DOM)

| Tag | Source | Scope |
| :--- | :--- | :--- |
| `<trip-place-actions>` | `src/common/ui/trip-place-actions.ts` | Unified Copy English Address, optional secondary native copy (`中文 / Amap` via `[data-copy-local-addr]`), Map dropdown (`Google Maps`/Amap/Apple/Geo with optional `hotelStay` check-in/nights/guests pinning), Focus & Edit/Delete actions |
| `<trip-place-card>` | `src/common/ui/trip-place-card.ts` | Unified place card layout (`rich` list with inline `<` `>` 4–5 photo carousel & `compact` split with `96×84px` thumbnail + photo count badge) across Hotels, Food, Play, Step 5 Map, Timeline |
| `<trip-place-detail-drawer>` | `src/common/ui/trip-place-detail-drawer.ts`, `.renderer.ts`, `trip-place-detail-body.renderer.ts` & `trip-place-detail-meta.helper.ts` | Single Source of Truth detail view: renders as `<dialog>` slide-over drawer in List Mode (`min(920px, 78vw)` desktop, `100dvh` mobile) and as In-Place List Detail (`.tp-inline-detail-panel` via `renderInPlaceListDetailMarkup()`) inside the left Split-View column on Desktop/Tablet (`>= 768px`), with inline adaptive Bento gallery (`1..5+` images, zero lightbox modal), Operational Meta (`Last Entry`, `Booking Rule`, `Crowd Tip`), Haversine nearby list, Sticky Action Card, and Modal Scroll Lock |
| `<trip-media-gallery>` | `src/common/ui/trip-media-gallery.ts` | Progressive inline media gallery (`>= 44×44px` `.tp-mg-nav` + touch swipe + topic fallback, no lightbox trigger) & optional `hideThumbs` / `data-hide-thumbs="1"` for Bento mode |
| `<trip-item-card>` | `src/common/ui/trip-item-card.ts` | Generic selectable list card primitive |
| `<trip-filter-bar>` | `src/common/ui/trip-filter-bar.ts` | Compact filter toolbar + collapsible secondary drawer |
| `<trip-fullscreen-view>` | `src/common/ui/trip-fullscreen-view.ts` | Mobile (`< 768px`) `100dvh` sheet with `← Back` (`>= 44×44px`) |
| `<trip-skeleton-player>` | `src/common/ui/trip-skeleton-player.ts` | Local offline LottieFiles shimmer skeleton (`src/assets/skeleton/skeleton-loading.lottie.json`, `<= 3 KB`, GPU diagonal sheen + centered mountain-sun photo frame, Light/Dark tokens, `prefers-reduced-motion` cleanup, variants `stage`/`image`/`thumb`/`media-thumb`) |
| `<app-shell>` | `src/core/ui/app-shell.ts` | Top-level app shell |
| `<app-router>` | `src/app/pages/app-router.element.ts` | 4-page Keep-Alive router |
| `<app-bottom-nav>`, `<app-bottom-sheet>`, `<app-intent-panel>`, `<app-loading-stage>`, `<app-offline-banner>`, `<app-scraper-stage>` | `src/components/` | App-wide shell primitives |
| `<tp-toast>` | `src/features/notifications/toast.element.ts` | Toast notification stack (`#toast-stack`, max 3, `popover="manual"` + `showPopover?.()` Top-Layer promotion above `showModal()` `<dialog>`) |
| `<tp-import-progress>` | `src/features/notebook-bridge/ui/import-progress.element.ts` | Non-blocking background import/hydration progress pill |
| `<trip-header-bar>`, `<trip-plan-tabs>`, `<selection-summary-strip>`, `<budget-summary>`, `<live-clock>`, `<map-panel>` | `src/features/itinerary/ui/elements/` | Itinerary/planner chrome primitives |

## 5. Core i18n, Motion, Platform & Localization (`src/core/`)

- `src/core/platform/device-profile.ts` — `UiPlatform`, `detectUiPlatform()`, `getActiveUiPlatform()`, `isPhoneHardware()`, `isTabletHardware()`, `shouldWatchPlatformResize()`, `watchUiPlatformChanges()` (paired with `src/app/platform/platform-shell.loader.ts` & isolated `ui-desktop/`, `ui-tablet/`, `ui-mobile/` shells).
- `src/core/ui/glider.helper.ts` — `syncGliders()` sliding pill indicator for nav, price-mode toggle, and tabs.
- `src/core/i18n/index.ts` — `t()`, `currentLang()`, `vi`/`en` dictionaries (`src/core/i18n/locales/vi.ts`, `src/core/i18n/locales/en.ts`).
- `src/core/i18n/place-title.helper.ts` — Protected brand names & country rules.
- `src/core/i18n/place-localization.helper.ts` — CJK transliteration & bilingual place name formatting.
- `src/core/i18n/bilingual.helper.ts` & `src/core/i18n/address.helper.ts` — Bilingual label & address helpers.

## 6. Shared Infrastructure Services (`src/services/`)

| Module | Responsibility |
| :--- | :--- |
| `src/services/db.service.ts` | Trips `IndexedDB` persistence + cross-tab sync |
| `src/services/cloud-db.service.ts` | Cloud sync (`pushTripsToCloud`, `pullTripsFromCloud`) |
| `src/services/cloud-payload.helper.ts` & `src/services/cloud-payload-entities.helper.ts` | Cloud URL sanitization, heavy-field stripping & entity preservation (`addressEn`, `addressVi`, `addressLocal`, `googlePlaceId`, `bilingual`) |
| `src/services/cloud-payload-budget.helper.ts` | Payload size accounting, batching & compaction (including `trains`/`returnTrains`) |
| `src/services/firebase-env.ts` | `prod` / `test` environment isolation |
| `src/services/offline-package.service.ts` & `src/services/offline-package-storage.helper.ts` | Offline bundle download/hydrate/cleanup, IndexedDB storage & blob-to-https restoration |
| `src/services/place-image.helper.ts` | Real image resolution orchestrator (`resolvePlaceRealImage`, `enrichPlacesWithRealImages`, `batchPreResolveWikipediaImages`, `TARGET_GALLERY_PHOTOS = 5`, Cross-Card Deduplication Pool, paired with `src/services/place-image-runner.helper.ts` & `src/services/place-image-compound.helper.ts`) |
| `src/services/wikimedia-rate-limiter.helper.ts` | Shared Wikimedia/Wikidata/Wikipedia rate-limiter (`maxConcurrent <= 3`, spacing `220ms`, rolling 60s window guard, in-flight GET deduplication, `Retry-After` & exponential backoff retry on HTTP `429`) |
| `src/services/wikimedia-batch-images.helper.ts` | Geo-fenced MediaWiki `formatversion=2` `titles=A|B|C` batching (`30` titles/request across `en`/`zh` Wikipedia with `coordinates|categories|pageprops`), NFC normalization, single-brand/truncated-prefix skip, and missing-coords entity+destination gate |
| `src/services/place-image-providers.helper.ts` | Provider facade re-exporting `src/services/place-image-commons.helper.ts` (`formatversion=2`, CirrusSearch exclusions, `iiprop=url|size|mime|extmetadata`, `ggsprimary=all&ggsnamespace=6` Geosearch, Mapillary `is_pano` filter) & `src/services/place-image-wiki-providers.helper.ts` (`formatversion=2`, Wikidata `P18`/`P373`/`P625` Geo-Fence, Wikipedia `en`/`zh`/`vi` `prop=images`) |
| `src/services/place-image-cache.helper.ts` | Image cache (`CACHE_VERSION = 13`, `tp_place_image_cache_v13`, `travel-planner-image-cache-v13`, NFC `buildPlaceImageCacheKey`, `findCachedPlaceImageUrlSync`) & offline blob storage |
| `src/services/place-reconcile.service.ts` & `src/services/place-reconcile.merge.helper.ts` | Spatial/name deduplication & place record merge |
| `src/services/bilingual-catalog.service.ts` & `src/services/bilingual-record-mappers.helper.ts` & `src/services/bilingual-store.service.ts` | Dynamic bilingual catalog cache, record mappers & collection store |
| `src/services/test-telemetry.service.ts` | `[TEST-TELEMETRY]` structured logger (disabled in Production) |
| `src/services/ux.service.ts` | `prefersReducedMotion`, `runViewTransition`, `hapticTap`, wake lock, intent state |

> Barrel re-export: `src/common/index.ts` exposes the public `src/common/` API.
