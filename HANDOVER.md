# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-28 23:45 +07:00`
- **Trạng thái hiện tại:** `IDLE — Hoàn tất Phiên 18: Skeleton-first & batch ảnh Promise.allSettled, FIFO 100 mục & lọc vùng Map Mode, chuẩn hóa Sidebar Filter Món ăn / Vui chơi`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- *(Trống — sẵn sàng nhận nhiệm vụ mới.)*

---

## 2. Completed Work

### Phiên 18: Skeleton-First Batched Image Loading, FIFO `100` Mục, Lọc Vùng Map Mode & Đồng Bộ Sidebar Filter (`2026-12-28`, DONE)
- **Hạng mục 1 — Skeleton-First Image Lifecycle & Batch Fetching (`image-lifecycle.helper.ts`, `image-progressive-loader.ts`, `trip-place-card.ts`, `hotel-card.renderer.ts`, `wikimedia-batch-images.helper.ts`, `wikimedia-rate-limiter.helper.ts`, `place-image.helper.ts`, `place-image-sync.controller.ts`, `place-image-scroll-queue.helper.ts`, `map-area-progressive.helper.ts`):**
  - Tách bạch 4 trạng thái `'pending' | 'loading' | 'loaded' | 'exhausted'`: thẻ chưa có ảnh (hoặc vừa `+ Thêm quán / + Thêm điểm`) bắt buộc hiện `<trip-skeleton-player>` shimmer khóa `aspect-ratio`, chỉ hiện *"Chưa có ảnh thực tế"* sau khi resolver hoàn tất toàn bộ nguồn (`'exhausted'`).
  - Batch MediaWiki `titles=` nâng lên `30` mục/request, chunked `Promise.all` (`concurrency = 3`, `minSpacingMs = 220ms`, backoff `Retry-After`), CDN preloader `preloadImageUrlsBatch` chạy `Promise.allSettled` **`6` ảnh/lô** (1 ảnh lỗi không làm hỏng cả lô).
  - Guard `place-image-sync.controller.ts` & `place-image-scroll-queue.helper.ts` không re-render khi `Mobile Map Sheet` đang mở và tránh churn `exhausted`-only.
- **Hạng mục 2 — Map-Area Scoping & FIFO `100` Mục (`fifo-list.helper.ts`, `hotel-bounds-cache.helper.ts`, `async-data.controller.ts`, `bind-add-place.ts`, `bind-split-drawer.helper.ts`, `markup.controller.ts`, `render-maps.helper.ts`, `itinerary-map-tab.renderer.ts`):**
  - Giới hạn `MAX_CANDIDATE_ITEMS = 100` theo FIFO cho `hotels`, `food`, `play`, luôn bảo vệ các mục `selected` / đã gán ngày.
  - Ở `Split Map Mode`, danh sách bên trái chỉ hiển thị các địa điểm nằm trong khu vực pill `area` hoặc `activeBounds` hiện tại.
- **Hạng mục 3 — Chuẩn hóa Layout Sidebar 2 Cột cho Món ăn & Vui chơi (`place-picker-filters.helper.ts`, `surface-sidebar.renderer.ts`, `place-filter-bar.helper.ts`, `place-category-picker.renderer.ts`, `bind-notebook.ts`, `bind-shell-delegation.helper.ts`, `trip-place-card.css`, `split-map-shell.css`, `dom-morph.helper.ts`, `vi.ts`, `en.ts`):**
  - Đồng bộ `.tp-atlas-frame.tp-list-desktop-grid` (`260px minmax(0, 1fr)`, `min-height: 0`) giống hệt Step 2 Khách sạn; ẩn hoàn toàn thanh chip ngang khi hiện sidebar dọc; thêm `data-canonical-id="tp-place-sort"` chống trùng ID trên Keep-Alive panes; bỏ ghi đè `#text` dư thừa trên `.tp-cselect-label`.
- **Tests, Coverage & Live Chrome DevTools (`http://localhost:3730`):**
  - Thêm `tests/ut/image-lifecycle-and-batch-preload.test.js` & `tests/ut/fifo-cap-and-place-sidebar.test.js`; cập nhật 5 UT & 3 E2E spec.
  - `npm test`: **`454/454 PASS`**; `npm run test:coverage:domain`: **`99.98% L | 99.74% B | 99.65% F`**; `npm run check:all`: **`16/16 PASS`** (`0` err, startup **`202.3 KB raw / 41.9 KB gz`**); `oxlint src`: **`0/0`**.
  - Playwright E2E 3-platform: **`88/88 PASS`** (80 + 12 `no-full-rerender` sau fix) trên `desktop`/`tablet`/`mobile`.
  - Chrome DevTools thực tế: phát hiện & sửa lỗi specificity `.tp-atlas-frame`; xác nhận Desktop `260px` sidebar / `1106px` list / `1380/1382px` Split Map toolbar, Mobile ẩn sidebar, skeleton-first (`prematureEmpty: false`), **`0` HTTP `429`**, **`0` `4xx/5xx`**, **`0` console err/warn**, **`0px` overflow**.
- **Docs Reverse-Sync:** `docs/shared-catalog.md`, `docs/domain-flows.md`, `HANDOVER.md`.

### Phiên 17: Khắc Phục 5 Lỗi Layout & Tương Tác Bản Đồ Trên Steps 2–5 & `#timeline` (`2026-12-28`, DONE)
- **Bug 1 & 3 — Full-Width `List Mode` & Thanh Filter 2 Hàng Chuẩn Step 2 Trên Steps 3/4/5:**
  - Tạo `src/features/itinerary/ui/renderers/place-filter-bar.helper.ts` (`renderPlaceFilterBar`): Hàng 1 gồm input search (`flex: 1`) + đếm + `+ Thêm` + `Tìm kiếm` + **1 nút toggle `Hiện/Đóng bản đồ` duy nhất**; Hàng 2 gồm hàng chip lọc full-width (bỏ `renderMobileMapChip` trùng lặp, dùng `sr-only` chuẩn cho heading ẩn).
  - Cập nhật `place-category-picker.renderer.ts`, `itinerary-map-tab.renderer.ts`, `itinerary-flights.css`, `common-ui.css`, `split-map-shell.css`, `trip-filter-bar.css`: `.tp-atlas-frame` mặc định `minmax(0, 1fr)` (`.is-list-single-col` rộng `100%`), fix specificity tablet/desktop (`<= 107px`).
- **Bug 2 — `Split Map Mode` Click Thẻ Chỉ Focus Bản Đồ + Bento 1 Ảnh:**
  - `bind-hotels.ts` & `bind-shell-delegation.helper.ts`: ở `Split Map Mode` (`>= 768px`), click thẻ chỉ highlight + focus marker/popup bản đồ, **không** mở Detail Drawer; `trip-map.base.ts` allowlist `[data-open-detail-place]`.
  - `trip-place-detail-drawer.renderer.ts` & `trip-place-detail-drawer.ts`: khử trùng URL canonical và tự thu về `is-single is-count-1` khi ảnh phụ lỗi tải.
- **Bug 4 — `#timeline` (`<page-itinerary>`) Toggle 100% `Lịch trình` ↔ 100% Full-Height `Bản đồ`:**
  - `split-map-shell.helper.ts` (`hideCollapseBtn`), `itinerary-days.renderer.ts`, `itinerary-timeline.css`, `itinerary-mobile-responsive.css`, `bind-timeline.ts`, `bind-split-drawer.helper.ts`, `trip-map.base.ts` (`invalidateSize({ fitBounds })`): cả 2 tab chiếm `100%` bề rộng, bản đồ cao trọn khung nhìn (`650px` desktop `1440×900`, `>= 420px` mobile), ẩn nút `<`, `Đóng bản đồ` về `Lịch trình`, pin `📍` nhảy thẳng tab `Bản đồ` & focus marker.
- **Tests, Coverage & Live Chrome DevTools (`http://localhost:3730`):**
  - Tách bộ UT Wikimedia/scroll-queue (`351L`) thành `tests/ut/wikimedia-rate-limiter.test.js` & `tests/ut/place-image-scroll-queue.test.js`; thêm `tests/ut/async-data-and-address-enrichment.test.js` (V8 coverage đạt `99.84% L | 99.00% B | 99.42% F`, tăng từ `99.31% L`).
  - Playwright E2E `split-map-drawer-scroll-lock.spec.ts` + `long-list-scroll-and-layout.spec.ts`: **`9/9 PASS`** trên `desktop`, `tablet`, `mobile`.
  - Chrome DevTools thực tế trên trip Thượng Hải: Steps 3/4/5 `List Mode` `1382/1382px` (`100%`), `dupChip: 0`, `Split Map` click chỉ mở popup (`drawerOpen: false`), `#timeline` `Lịch trình` `1382/1382px` & `Bản đồ` `1382×650px` (`hasCollapseBtn: false`, `backToSched: true`, `pinJump` mở popup), **`0` console errors/warnings**, **`0px` overflow**.
- **Docs Reverse-Sync:** `docs/domain-flows.md`, `docs/shared-catalog.md`, `HANDOVER.md`.

### Phiên 16: Non-Blocking Progressive Map Area Search (`<tp-hotel-map>` & `<tp-trip-map>`) (`2026-12-28`, DONE)
- **Không chặn trang & không disable UI:** Bỏ `_isHotelsLoading = true` và `renderView('#btn-search-hotels')` trong `searchHotelsInMapBounds()`; thêm `getBounds()`, `setAreaSearching()`, pill `#btn-tmap-search-area` & event `tp:trip-map-search-bounds` trên `<tp-trip-map>` (`trip-map.base.ts`, `trip-map.element.ts`, `trip-map.renderer.ts`, `hotel-map.element.ts`, `render-maps.helper.ts`, `bind-places.ts`), luôn cho bấm tìm vùng mới khi `_isAreaDirty` (`AbortController` hủy request cũ).
- **Overpass area fetcher & Progressive Append:** Tạo `src/features/itinerary/infrastructure/osm-area-places.api.ts` (food/play `<= 35 km`, dedup, fallback cục bộ) và `src/features/itinerary/ui/controllers/map-area-progressive.helper.ts` (`appendItemsProgressively` `4` thẻ/`rAF`, `sortViewportFirst`, `patchCardImageInDom` qua `enhanceImageElement`, `enrichAreaItemsSequentially` qua `enrichPlacesWithRealImages` `onItemResolved`).
- **Tests & Live Chrome DevTools (`http://localhost:3730`):** Thêm `tests/ut/map-area-progressive-search.test.js` (`5/5 PASS`); `npm run check:all` **`16/16 PASS`** (`0` err). DevTools thực tế qua 3 surface Hotels/Food/Play: `0` `<app-scraper-stage>` hiển thị, `isSearchDisabled: false`, `isLockedMid1: false`, Food & Play tăng `30 → 52`, `6` Overpass requests, **`0` `HTTP 429`**, **`0` `4xx/5xx`**, **`0` console err/warn**.

### Phiên 15: Khắc Phục List Mode Sidebar Scroll, Full-Width Split Map Top Filter Bar & Wikimedia HTTP 429 (`2026-12-28`, DONE)
- **Bug 1 — List Mode Left Sidebar Independent Scroll (`src/common/ui/split-map-shell.css`):** Đặt `.tp-atlas-frame.tp-list-desktop-grid { overflow: visible }`, `.tp-list-sidebar { position: sticky; top: var(--tp-sticky-top, 112px); max-height: calc(100dvh - var(--tp-sticky-top, 112px) - 16px); overflow: hidden auto; overscroll-behavior: contain; padding-bottom: 24px }` kèm scrollbar mảnh Light/Dark và `flex-shrink: 0` trên `.tp-map-preview-card`.
- **Bug 2 — Full-Width Split Map Top Filter Toolbar (`hotel-list.renderer.ts`, `hotel-toolbar.renderer.ts`, `place-category-picker.renderer.ts`, `itinerary-map-tab.renderer.ts`, `split-map-shell.css`):** Nhấc thanh filter ra khỏi cột trái hẹp làm `.tp-split-top-toolbar` (`grid-column: 1 / -1`, `width: 100%`) nằm sát trên cả List & Map (`45px` Food/Play, `86px` Hotels), sửa lỗi specificity `flex-direction: column` gây kéo cao `637px` trên Food/Play.
- **Bug 3 — Wikimedia HTTP 429 Rate-Limiter, Batching & Scroll Queue (`wikimedia-rate-limiter.helper.ts`, `wikimedia-batch-images.helper.ts`, `place-image.helper.ts`, `place-image-providers.helper.ts`, `hotel-wikimedia-image.helper.ts`, `place-image-scroll-queue.helper.ts`, `place-image-sync.controller.ts`):**
  - Hàng đợi dùng chung `<= 2` concurrent, spacing `240ms` (browser), rolling 60s window guard, in-flight GET dedup, `Retry-After` / exponential backoff retry không rớt item, `limiterEpoch` reset sạch timer.
  - Batching MediaWiki `titles=A|B|C` (`25` mục/request), làm sạch từ khóa + chặn query lặp tên thành phố, negative cache theo session, `IntersectionObserver` (`rootMargin: '400px 0px'`) cuộn tới đâu load tới đó (`AbortController` hủy khi disconnect).
- **Tests & Live Chrome DevTools (`http://localhost:3730`):** Thêm `tests/ut/wikimedia-rate-limiter.test.js` + `tests/ut/place-image-scroll-queue.test.js` (tách từ file cũ >300 dòng) & `tests/e2e/long-list-scroll-and-layout.spec.ts`. Kiểm định trực tiếp cache lạnh với **56 khách sạn + 30 quán ăn + 30 điểm vui chơi Thượng Hải**: `86` Wikimedia API requests, **`0` HTTP `429`**, **`0` `4xx/5xx`**, **`0` console errors/warnings**, `loadingImgs: 0`, sidebar cuộn độc lập (`942/772px`), Top Filter Toolbar `1380/1382px` (`86px` Hotels, `45px` Food/Play).
- **Docs Reverse-Sync:** `docs/shared-catalog.md`, `docs/domain-flows.md`, `HANDOVER.md`.

### Phiên 14: Khắc Phục 8 Lỗi Thực Tế (CARTO Tile Fallback, Mobile Filter/Budget/Header, Weather Inline, Flight Sync & Time-Slot Parity) (`2026-12-28`, DONE)
- **Bug 1 — CARTO Basemaps API Key & Cache v2:** `cloudflare-worker/worker.js` thêm route `GET /api/map-tile/:z/:x/:y.png` đọc `env.CARTO_API_KEY` phía server và fallback sang OpenStreetMap; `server/api-router.js` chỉ gọi CARTO khi có `process.env.CARTO_API_KEY`; `src/features/map/domain/map-tile-bounds.helper.ts` hỗ trợ `proxyBaseUrl` và đổi CORS fallback sang `tile.openstreetmap.org` (loại bỏ `cartocdn.com` không key); `src/common/data/storage.helper.ts` truyền `oldVersion`; `src/features/map/infrastructure/map-tile-indexeddb.store.ts` nâng `OFFLINE_MAPS_DB_VERSION = 2` / `tp-map-tiles-v2` xóa store/cache cũ khi upgrade; cập nhật bản quyền `© OpenStreetMap contributors, © CARTO`.
- **Bug 2 — Mobile `375×812` Overflow & Chống Cắt Filter Step 1:** `shell-layout.css`, `trip-filter-bar.css`, `itinerary-mobile-responsive.css`, `train-transport.css` khóa `overflow-x: clip` trên `html, body, app-shell`, mở `min-height: 44px` + `overflow: auto hidden` cho `.tp-flight-filter-row`, thanh `.tp-flight-search-bar` đạt `94px <= 96px` không bị cắt dọc.
- **Bug 3 — Weather Inline Sau Giờ Địa Phương Có Gạch Chân:** `trip-header-bar.ts`, `itinerary-weather.renderer.ts`, `itinerary-weather.css` chuyển `.tp-header-wx-slot` vào `.tp-trip-summary-meta` ngay sau `<live-clock>`, hiện tình trạng thời tiết ngắn, `text-decoration: underline`, tap mở `#tp-wx-fs-dialog` (`100vh`/`100dvh`).
- **Bug 4 — Full-Width `Ngân sách & Checklist` Mobile (`< 768px`):** `itinerary-hours-chips.css` đặt `width: 100%; justify-content: space-between; min-height: 40px` (`355px / 355px`) cho cả `<page-planner>` và `#timeline`.
- **Bug 5 — Giữ Danh Sách Chuyến Bay Khi Reload & API-First Refresh:** `data-transfer.ts` thêm `preserveFlightCandidatesOnMerge()` bảo toàn mảng `flights`/`returnFlights`/`trains`/`returnTrains` khi merge bản cloud bị rút gọn; `boot.ts` luôn merge `loadTripsFromDb()` và sync lại plan giàu hơn; `trip-edit.controller.ts`, `boot-trip-events.ts`, `planning-pipeline.ts` gọi `/api/flights?...&refresh=1` khi đổi ngày hoặc danh sách rỗng/thiếu.
- **Bug 6 & 7 — Hợp Nhất Logic Đếm/Lọc Khung Giờ & Sửa `Mọi khung giờ` Desktop:** Tạo module thuần `src/features/transport/domain/flight-time-filter.helper.ts`, dùng chung trong `flights.helper.ts`, `flights.renderer.ts` (`countFlightsByTimeWindow`), `plan-state.helper.ts`, `bind-flights.ts`; đồng bộ `innerSelect.value`/`.tp-cselect-opt` trong `dom-morph.helper.ts` và `app-select.ts`.
- **Bug 8 — Nút Hướng Dẫn `#btn-guide` Có Viền, Pill & SVG `?`:** `src/index.html` & `shell-actions.css` thêm `border: 1px`, nền pill Light/Dark, icon SVG `?`, nhãn `Hướng dẫn`/`Guide`, `44px` trên Tablet/Mobile (`<= 920px`).
- **Tests & Docs:** Thêm `tests/ut/flight-time-filter-and-persistence.test.js`, cập nhật `place-localization-and-bilingual-map.test.js`, `dom-morph.test.js`, `trip-edit-and-sync-regressions.test.js`, `full-site-audit.spec.ts`, `viewport-budget.spec.ts`; reverse-sync `docs/domain-flows.md`.

### Phiên 13: Khắc phục 4 Lỗi UI/Layout Thực Tế (Detail Drawer Bento, Single Filter Surface, On-Demand Budget Drawer, Compact `#timeline` Sub-Bar) (`2026-12-28`, DONE)
- **Bug 1 — Detail Drawer & Adaptive Bento Gallery (`modal-scroll-lock.helper.ts`, `modal-scroll-lock.css`, `trip-media-gallery.renderer.ts`, `trip-media-gallery.ts`, `trip-place-detail-drawer.renderer.ts`, `trip-place-detail-drawer.css`):**
  - Thêm `.tp-has-open-modal { contain: none !important; }` quản lý theo stack/refCount trên Keep-Alive page cha, khóa chiều cao `100vh`/`100dvh` (`max-height: none`, `margin: 0`), giữ khóa cuộn nền `0` CLS và SVG close `>= 44×44px`.
  - Hỗ trợ `hideThumbs` / `data-hide-thumbs="1"` ẩn thumbnail strip trùng lặp trong chế độ Bento; lưới Bento tự thích ứng `1`, `2`, `3`, `4` (`is-span-wide`), `5+` (badge `+N ảnh` / `+N photos`) với chiều cao khóa cứng `296px` trên desktop (`CLS = 0.00`).
- **Bug 2 — Single Filter Surface (`hotel-list.renderer.ts`, `hotel-toolbar.renderer.ts`, `split-map-shell.css`):**
  - Desktop `>= 1024px` `List Mode`: ẩn `.tp-hotel-filters` (Bước 2) và `.tp-atlas-side-head .tp-single-chip-row` (Bước 3/4/5) khi sidebar lọc dọc đang hiển thị.
  - `Split Map Mode`: thêm `renderHotelSplitCompactHeader()` (gọn `<= 96px`, search + `Tìm` + popover `Bộ lọc` + 1 hàng chip cuộn ngang) bên trong `.tp-split-list-col`, không còn filter 3 tầng đè lên bản đồ; khóa chiều cao `Split Map` theo viewport `calc(100dvh - var(--tp-chrome-offset))`.
- **Bug 3 — On-Demand Budget Slide-Over Drawer (`itinerary-view.element.ts`, `bind-shell-delegation.helper.ts`, `keep-alive.helper.ts`, `markup.controller.ts`, `itinerary-sections.renderer.ts`, `trip-fullscreen-view.css`, `itinerary-timeline.css`):**
  - `loadBudgetRailCollapsed()` mặc định `true` (đóng sẵn trên mọi màn hình Step 2–5 và `#timeline`); bấm `#btn-toggle-budget-rail` mở `#tp-budget-fs-dialog` dạng slide-over full-height (`min(460px, 90vw)` desktop/tablet kèm `#btn-swap-budget-side` Trái/Phải; `100dvh` mobile).
- **Bug 4 — Compact Single-Row `#timeline` Sub-Bar (`itinerary-menus.css`, `itinerary-hours-chips.css`):**
  - Desktop & Tablet (`>= 768px`): `Lịch trình theo ngày` / `Cẩm nang & Nguồn` thu gọn vừa chữ (`inline-flex; width: fit-content`, giữ `.tp-glider-pill`) cùng hàng ngang với 1 pill `Ngân sách & Checklist` bên phải; Mobile (`< 768px`) xuống hàng gọn trong ngân sách `<= 42%` (`<= 340px`).
- **Tests, Browser QA & Reverse-Sync Docs:**
  - Cập nhật `tests/ut/modal-scroll-lock.test.js`, `tests/ut/split-map-and-detail-drawer.test.js`, `tests/ut/split-drawer-element-and-bindings.test.js`, `tests/ut/branch-batch-1a-toolbar-docx-weather.test.js`, `tests/e2e/full-site-audit.spec.ts`, `tests/e2e/random-user-journey.spec.ts`, `tests/e2e/no-full-rerender.spec.ts`, `tests/e2e/split-map-drawer-scroll-lock.spec.ts` (khóa `getBoundingClientRect()` cho cả 4 lỗi).
  - Reverse-sync `docs/architecture.md`, `docs/domain-flows.md`, `docs/shared-catalog.md`.

### Phiên 12: 3 Tầng Hiển Thị (Rich List ↔ Split Map + Slide-Over Detail Drawer) Trên 5 Bề Mặt & Khóa Cuộn Nền Popup (`2026-12-28`, DONE)
- **Modal Background Scroll Lock (`0` CLS — `modal-scroll-lock.helper.ts`, `modal-scroll-lock.css`):**
  - Khóa cuộn nền theo stack/`refCount` cho toàn bộ 8 `<dialog>` modal (`Detail Drawer`, `Mobile Map Sheet`, `NotebookLM`, `Weather`, `Budget`, `Add Place`, `Gallery`, `Duplicate Trip` trong `render.controller.ts` & `duplicate-trip-dialog.ts`), KHÔNG dùng `overflow: hidden`/`position: fixed` trên `html`/`body`; CSS `overscroll-behavior: contain` + `dialog::backdrop { overflow: hidden; overscroll-behavior: contain }` + JS chặn `wheel`/`touchmove` ngoài backdrop và tại biên trên/dưới.
- **3 Tầng Giao Diện Trên 5 Bề Mặt (`split-map-shell.helper.ts`, `split-map-shell.css`, `hotel-sidebar.renderer.ts`, `surface-sidebar.renderer.ts`, `bind-split-drawer.helper.ts`):**
  - Desktop `List Mode`: sidebar trái `260px` có Map Preview CTA `Hiển thị trên bản đồ` + nhóm lọc dọc + thẻ ngang giàu thông tin; Mobile `< 768px` ẩn sidebar (`<= 42%` chrome, chip map gọn mở fullscreen `<dialog id="tp-mobile-map-sheet-dialog">` `100dvh` với nút `← Quay lại >= 44×44px`).
  - `Split Map Mode`: `minmax(360px, 35%) 1fr` (Desktop) / `minmax(300px, 40%) 1fr` (Tablet), nút `<` thu/mở danh sách, nút SVG `Đóng bản đồ`, Quick Area Pills kéo ngang (`drag-scroll.helper.ts`), pill giá (Steps 2/3/4) & pill ngày/thứ tự (Step 5 & `#timeline`).
- **Slide-Over Detail Drawer (`<trip-place-detail-drawer>`, `trip-place-detail-drawer.renderer.ts`, `nearby-places.helper.ts`, `place-detail.helper.ts`):**
  - Native `<dialog>.showModal()` (`min(920px, 78vw)` Desktop, `100dvh` Mobile), Bento Gallery `<trip-media-gallery>`, khối `Xem xung quanh đây` thuần Haversine (`0` fetch ngoài), Sticky Action Card khớp `0 ₫` delta + badge bao gồm cho `hotel`/`airport`/`station`, bảo toàn Click-Only Map Invariant (`Xem trên bản đồ` đóng Drawer -> mở Split Map / Mobile Sheet -> focus marker).
- **Tests, Visual Browser QA Bug-Fix Loop & Reverse-Sync Docs:**
  - Thêm 4 bộ UT (`modal-scroll-lock.test.js`, `split-map-and-detail-drawer.test.js`, `split-drawer-element-and-bindings.test.js`, `split-drawer-branch-sweep.test.js`) và `tests/e2e/split-map-drawer-scroll-lock.spec.ts` (bổ sung vào `eslint.config.mjs`).
  - Tự phát hiện & sửa dứt điểm 4 lỗi thật qua E2E + Browser QA (`hotel-toolbar.css` grid 40/60 làm co bản đồ khách sạn 400px, `.is-list-collapsed` grid `0 1fr` -> `minmax(0, 1fr)`, `.tp-split-collapse-btn` đè `.tp-map-offline-bar` & `.tp-map-popup`, `.tp-cat-btn.tp-mobile-map-chip` hiện trên Desktop).
  - Reverse-sync `docs/shared-catalog.md` & `docs/domain-flows.md`.

### Phiên 11: Tối Ưu Kích Thước Popup NotebookLM Đa Thiết Bị, Phản Hồi Sao Chép & Top-Layer `<tp-toast>` (`2026-12-27`, DONE)
- **Responsive Dialog & Flex Layout (`notebook-bridge-dialog.renderer.ts` 154 dòng, `notebook-bridge.css` 256 dòng, `page-tools.css` 233 dòng):**
  - Desktop (`>= 1200px`): `width: min(1040px, 90vw)`, `height: min(86vh, 860px)` + `min(86dvh, 860px)`; Tablet (`768–1199px`): `width: min(92vw, 860px)`, `max-height: 88vh`/`88dvh`; Mobile (`< 768px`): fullscreen `100vh`/`100dvh`, `width: 100%`, `border-radius: 0`, nút đóng SVG `>= 44×44px` (không ký tự `×`), áp `contain: none` cho cả `page-trips`/`page-tools`/`page-planner`/`page-itinerary` khi mở `<dialog>`.
  - Đổi `.tp-nb-body` / `.tp-nb-pane` sang `display: flex; flex-direction: column` để `<textarea>` tự co giãn `flex: 1 1 auto` (`min-height: clamp(260px, 44vh, 520px)` trên desktop) và đổi `.tp-nb-scope-pills` sang `flex-wrap: wrap` để không cắt chữ `Món ăn`.
- **Phản hồi "Đã sao chép" & Top-Layer Toast (`clipboard.helper.ts` 134 dòng, `bind-notebook.ts` 253 dòng, `toast.element.ts` 136 dòng, `toast.css` 59 dòng, `vi.ts` / `en.ts`):**
  - Tái sử dụng 100% `copyButtonWithFeedback()` (bổ sung `onCopied`/`onReset` để dọn `#tp-nb-copy-status` sau `2200ms`, truy vấn trực tiếp từ `dialogElement`) cho Copy Prompt 1 (`#btn-nb-copy-p1`), Copy Prompt 2 (`#btn-nb-copy-p2`) và Copy Schema (`#btn-nb-copy-schema`), style `.is-copied` rõ nét Light/Dark và đồng bộ 5 cặp key i18n `nb.btnCopiedP1/P2/Schema`, `nb.btnCopySchema`, `nb.copiedSchema`.
  - Bổ sung `popover="manual"` + `showPopover?.()` / `hidePopover?.()` (có feature-detection & `try/catch` an toàn cho Node UT/CFT) trên `#toast-stack` và reset UA `[popover]` CSS để toast luôn nổi trên native `<dialog>` mở bằng `showModal()`.
- **Tests, Browser QA 3 Khung Hình, Scope Audit & Reverse-Sync Docs:**
  - Thêm `tests/ut/notebook-dialog-copy-toast.test.js` (`273` dòng), nâng V8 Coverage lên `100.00% Lines | 100.00% Branches | 100.00% Functions` (`414/414 PASS`, `exit code 0`, `189/189` instrumented `src/**`).
  - Xác minh trực tiếp trên `1440×900`, `834×1194`, `375×812` (Light & Dark) qua Browser QA (`http://localhost:3735`) và Playwright `full-site-audit.spec.ts` (`12/12 PASS`, `0` lỗi/cảnh báo, `0px` overflow); `@scope-creep-detector`: `0` `new_deps`, `0` `api_renames`, `0` `config_edits`, `0` `oversized_hunks`; reverse-sync `docs/shared-catalog.md` & `docs/domain-flows.md`.

### Phiên 10: Sửa Deep-Link Google Flights (Protobuf `tfs=`) & Google Maps Hotel (Check-in / Nights / Guests) (`2026-12-27`, DONE)
- **Zero-dependency Protobuf `tfs=` & Hotel Maps Formatter (`src/common/`):**
  - Tạo `src/common/formatters/deep-links.helper.ts` (`268` dòng, zero runtime deps): bộ mã hóa wire-format Protobuf + Base64URL (`buildGoogleFlightsTfsToken`, `buildGoogleFlightsUrl`, `extractAirlineIataCode`, `resolveGoogleFlightsCabin`) và bộ định dạng Hotel Maps UTC (`parseIsoDateUtcMs`, `computeUtcStayNights`, `resolveHotelStayParams`, `buildHotelStayContext`, `formatGoogleMapsHotelUrl`).
  - Mở rộng `src/common/place-address-service.ts` (`255` dòng, thêm `buildGoogleMapsHotelUrl`, `PlaceAddressInput.hotelStay`, giữ nguyên `buildGoogleMapsUrl()` `?api=1&query=` cho địa điểm thường), `src/common/formatters/map-links.helper.ts`, `src/common/index.ts`, và `src/common/ui/trip-place-actions.ts`.
- **Nối luồng Google Flights & Khách sạn:**
  - `src/features/transport/ui/flights.helper.ts`, `flights.renderer.ts`, `src/features/transport/domain/flight-transport.strategy.ts`: thay `?q=Flights from...` bằng `https://www.google.com/travel/flights?tfs=<base64url>&tfu=EgYIABAAGAA&curr=VND&hl=<vi|en>` (ghim ngày từng chặng, `field 5 = 0` tường minh khi bay thẳng, mã hãng IATA 2 ký tự tách từ `flightNumber`/`airlineCode`/`airline` theo từng chặng mà không khóa sai chặng còn lại, hành khách `1..9`, hạng ghế `1..4`, `field 16` `uint64_max`, loại hành trình `1|2`).
  - `src/features/hotel/ui/hotel-card-details.renderer.ts`, `hotel-card.renderer.ts`, `hotel-map-viewport.helper.ts`, `hotel-map.base.ts`, `hotel-map.element.ts`, `hotel-map-popup.renderer.ts`, `src/features/itinerary/ui/controllers/render-maps.helper.ts`, `src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts`: truyền `buildHotelStayContext(plan.request)` xuống thẻ khách sạn, popup `#el-hotel-map`, và dòng khách sạn ở Bước 5 Bản đồ; giữ nguyên `?api=1&query=` cho Ăn uống, Vui chơi, Ga/Sân bay và `#timeline`.
- **Tests, Live Chrome DevTools QA, Scope Audit & Reverse-Sync Docs:**
  - Thêm `tests/ut/deep-links-flights-hotel.test.js` (`252` dòng, giải mã trực tiếp wire-format Protobuf); cập nhật `tests/ut/transport-ui-renderers.test.js`, `tests/e2e/fixtures/place-actions-audit.helper.ts`, `tests/e2e/full-site-audit.spec.ts`.
  - Xác minh trực tiếp trên `http://localhost:3730` qua Chrome DevTools cho `TP. Hồ Chí Minh (SGN) -> Thượng Hải (PVG)`, `03/01/2027 - 06/01/2027`, `2 khách`, `MU 282` & `JI Hotel (Shanghai People's Square)` (`0` console err/warn, `0px` overflow, VI/EN & Light/Dark).
  - Reverse-sync `docs/shared-catalog.md` và `docs/domain-flows.md`; `@scope-creep-detector`: `0` `new_deps`, `0` `api_renames`, `0` `config_edits`, `0` `oversized_hunks`.

### Phiên 9 (Phiên 4 theo yêu cầu): Tổng Kiểm Toán Toàn Trang 3-Platform, Hành Trình Ngẫu Nhiên 2 Seed, Lighthouse `CLS = 0.00` & Khóa Bàn Giao (`2026-12-27`, DONE)
- **Sửa lỗi thật trên WebKit (`#btn-guide`):** `src/core/ui/styles/shell/shell-actions.css` thêm `appearance: none` và thu gọn `transition` (chỉ `color` + `transform`) cho `.tp-guide-trigger`, triệt tiêu flash nền xám `rgba(192, 192, 192, ...)` của WebKit khi reload/đổi theme.
- **Đồng bộ & siết chặt Playwright E2E:**
  - `tests/e2e/fixtures/place-actions-audit.helper.ts`: siết biên popover `[12, vp-12]` (`+0.5px` WebKit subpixel).
  - `tests/e2e/full-site-audit.spec.ts`: assert Desktop click `.tp-slot-title-static` không mở `.tp-map-popup` và `tpTestTelemetry.warnings` + `errors` rỗng.
  - `tests/e2e/fixtures/random-journey.helper.ts` + `tests/e2e/random-user-journey.spec.ts`: mặc định chạy `2` seed (`road-rail seed=20261227` `TP. Hồ Chí Minh → Hội An`, `hasAirport: false`, `7` ngày, `3` khách & `intl seed=20261228` `Hà Nội → Hồng Kông`, `4` ngày, `2` khách), khóa `[data-tl-save-plan]=0`, pin-only map focus, map pins `> 0`, và reopen vào thẳng `#timeline`.
  - `tests/e2e/city-combobox.spec.ts` & `tests/e2e/no-full-rerender.spec.ts`: thu & assert `console.warn === []`, route `**/sw-register.js` sau `**/*` (LIFO).
- **Lighthouse, Core Web Vitals & Visual QA (`http://127.0.0.1:4173`):** Desktop & Mobile `100` Accessibility / `100` Best Practices / `100` SEO / `100` Agentic Browsing (`52/52`); `LCP = 225 ms`, **`CLS = 0.00`**; Visual QA PASS (`#btn-guide`, `#tools-btn-notebook`, `#home`, `#timeline` `2` tab + budget bar + fullscreen weather).
- **Scope & Reverse-Sync Docs:** `@scope-creep-detector`: `8` file (`+76/-16`), `0` `new_deps`, `0` `api_renames`, `0` `config_edits`, `0` `oversized_hunks`. Reverse-sync `docs/quality-gates.md`.

### Phiên 8: Đồng Bộ Tuyệt Đối Giá Tiền Trên Lộ Trình Theo Ngày — `0 ₫` Delta & Đồng Bộ `Cả nhóm` / `1 người` (`2026-12-27`, DONE)
- **Single Source of Truth (`buildDetailedBudgetBreakdown` + `buildDayScheduleCosts`):**
  - Tạo `src/features/itinerary/domain/day-budget.helper.ts` (`scaleBudgetVnd`, `buildDayScheduleCosts`) và tích hợp vào `src/features/itinerary/domain/budget-detail.helper.ts` (`dayTotals` & `daySchedules` nhân/chia thống nhất theo `guests` & `priceMode`, cộng chặng nội đô theo từng `scale(leg)` để triệt tiêu sai số làm tròn kể cả khi `guests = 3`).
  - `src/features/itinerary/domain/route.helper.ts`: đặt `estimatedCostVnd = 0` và nhãn `costNote` sạch (*Đã tính trong tiền phòng / Included in hotel*, *Đã tính trong vé chặng / Included in ticket*) cho block `hotel`/`airport`/`station`, nhân `guests` vào `estimatedDayCostVnd`.
  - `src/features/itinerary/ui/renderers/itinerary-days.renderer.ts` + `src/features/itinerary/ui/styles/itinerary-timeline.css` + `src/core/i18n/locales/{vi,en}.ts`: không còn fallback sang `b.costNote` in đè giá đêm khách sạn (`1.640.000 ₫`) lên block check-in `30 phút` hay `d.estimatedDayCostVnd` cũ; hiển thị rõ nhãn đã hạch toán ở Khách sạn/Phương tiện, giá từng hoạt động & chi phí chặng di chuyển nội đô (`Di chuyển: 105.000 ₫`) khớp **`0 ₫` delta** với tiêu đề ngày (`Lộ trình tối ưu · Ngày k`) và dải pill `Ngày 1..N`.
  - `src/features/itinerary/ui/controllers/keep-alive.helper.ts` & `markup.controller.ts`: dẫn xuất `budget-amount` của `<budget-summary>` trực tiếp từ `buildDetailedBudgetBreakdown()` để thanh `Ngân sách & Checklist`, dải pill ngày, tiêu đề ngày và từng block cập nhật đồng bộ 100% khi chuyển `Cả nhóm` ↔ `1 người`.
- **Tests, Scope Audit & Reverse-Sync Docs:**
  - Thêm `tests/ut/itinerary-day-budget-sync.test.js` (khóa bất biến `sum(visibleBlockCostsInDay[k]) === displayedDayHeaderTotal[k] === displayedDayPillTotal[k] === dayTotals[k]` trên `group`/`perPerson`, `VI/EN`, `guests = 2, 3`).
  - Thêm `tests/e2e/fixtures/itinerary-price-audit.helper.ts` và tích hợp vào `tests/e2e/full-site-audit.spec.ts` + `tests/e2e/random-user-journey.spec.ts` (`15/15 PASS` trên `desktop`/`tablet`/`mobile`).
  - Reverse-sync `docs/domain-flows.md` (Mục 2 & Mục 3); `@scope-creep-detector` xác nhận `0` dependency mới, `0` API rename, `0` config edit, `0` oversized hunk.
- **Hậu kiểm `/project-engineering`:** bổ sung `tests/e2e/fixtures/itinerary-price-audit.helper.ts` vào `eslint.config.mjs` (`npx eslint .` đạt `0` lỗi), chặn `leg.toId` rỗng trong `day-budget.helper.ts`, và đưa cả `budget-detail.helper.ts` lẫn `itinerary-days.renderer.ts` xuống `<= 270` dòng (giảm cảnh báo `check-rules` từ `12 → 10`).

### Tóm Tắt Các Phiên Trước Đã Hoàn Tất (`2026-12-21` → `2026-12-27`)
- **Phiên 1–7 (`2026-12-21` → `2026-12-27`):** Hệ thống `docs/*.md` + `check:docs`, hợp nhất `src/common/` (`place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>`), popover clamping, eager timeline image preload & sync, gọn `#timeline` còn 2 tab 50/50 + budget bar, 100% Node V8 Coverage (`0` unmocked live `fetch`), chống treo teardown Playwright trên Windows (`e2e-server.setup.ts`).

---

## 3. Latest Verification Snapshot (`2026-12-28 23:45 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run lint` & `npm run check:all` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` + `oxlint src` `0/0`; `check:all` **`16/16 PASS`**; startup **`202.3 KB raw / 41.9 KB gz <= 550 KB`** |
| `npm test` & `npm run test:coverage:domain` | **PASS (`454/454`)** | **`99.98% Lines \| 99.74% Branches \| 99.65% Functions`** (`0` `/* node:coverage disable */`) |
| Playwright E2E 3-Platform (`npm run test:e2e:all`) | **PASS (`88/88`)** | Toàn bộ `desktop` (`1440×900`), `tablet` (`834×1194`), `mobile` (`375×812`, `23` platform-skipped): `0` err/warn, `0px` overflow |
| Live Chrome DevTools (`http://localhost:3730`) | **PASS** | Hotels/Food/Play `260px` sidebar + `1106px` list, Split Map `1380/1382px`, skeleton-first, **`0` HTTP `429`**, `0` console err/warn |

---

## 4. Key Gotchas & Notes for Next Session

- **Windows case-insensitive filesystem:** Khi đổi tên file chỉ khác chữ hoa/thường trên Windows (vd `ARCHITECTURE.md` → `architecture.md`), kiểm tra case trong git khi commit để tránh lệch trên Linux CI.
- **Doc-Drift Gate (`npm run check:docs`):** Mọi lần đổi tên/tách/xóa file được trích dẫn trong `AGENTS.md`, `HANDOVER.md`, `docs/*.md`, hoặc `.agents/skills/*/SKILL.md` phải reverse-sync ngay trong cùng phiên.
- **Single Source of Truth:** Tái sử dụng `src/common/place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>` (chặn trùng lặp bởi `scripts/checks/check-patterns.js`).

---

## 5. Next Steps — Phase Next (Backlog)

1. **Tinh chỉnh 4 điểm UI nhỏ ghi nhận từ Visual QA (không chặn deploy):** nút `›` thu hẹp thanh 2 tab `#timeline` trên mobile `375×812` sau khi đóng modal thời tiết; chuyển cảnh pill nav Light Mode; watermark `API KEY REQUIRED` của Carto tile Dark Mode (khi không qua proxy/API key); cắt chữ tiêu đề modal thời tiết trên `375×812`.
2. **Xử lý 10 cảnh báo `srp-file-size` (`271–289` dòng)** từ `scripts/checks/check-rules.js` (vd `dom-morph.helper.ts`, `trip-media-gallery.ts`, `app-bottom-sheet.styles.ts`, `user-guide.dialog.ts`, `osm-places.api.ts`, `bind-add-place.ts`, `map-offline-ui.helper.ts`, `notebook-json-coerce.helper.ts`, `notebook-schema.types.ts`, `place-image-providers.helper.ts`).
3. **Tách các file CSS sát trần 300 dòng:** `src/common/ui/common-ui.css`, `src/features/hotel/ui/styles/hotel-split-map.css`, `src/features/itinerary/ui/styles/itinerary-shell.css`, `src/common/ui/action-cluster.css`, `src/features/hotel/ui/styles/hotel-pinned.css`.
4. **Commit theo nhóm phạm vi** (chỉ khi người dùng yêu cầu; không tự `git push`).
