# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-27 17:56 +07:00`
- **Trạng thái hiện tại:** `IDLE — Phiên 8 hoàn tất: Đồng bộ giá lộ trình theo ngày (0 ₫ delta), hậu kiểm /project-engineering & sẵn sàng push`
- **Workspace:** `e:\project\travel-planner` (branch `main`, đã kiểm toán đầy đủ).

---

## 1. Active Request / In Progress

- Không có yêu cầu đang mở (`IDLE`).

---

## 2. Completed Work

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

### Phiên 7: Kiểm Toán & Chống Timeout / Treo Toàn Bộ Bộ Test UT, CFT, E2E & Runner (`2026-12-27`, DONE)
- **Xử lý triệt để lỗi treo `pw:webserver Terminating the WebServer` trên Windows:**
  - `server.js`: thiết lập `keepAliveTimeout = 2000`, `headersTimeout = 5000`, thêm `stopEsbuild()` + `shutdownServer()` (`SIGINT`/`SIGTERM` gọi `server.closeAllConnections()`, `server.close()`, `esbuild.stop()` kèm fallback force-exit `500ms.unref()`).
  - Tạo `tests/e2e/fixtures/e2e-server.setup.ts` (`globalSetup` + teardown in-process) và chuyển `playwright.config.ts` từ `webServer` (dùng `cmd.exe`/`taskkill` hay kẹt trên Windows) sang `globalSetup`, bổ sung `globalTimeout: 10–12m` và `navigationTimeout: 15s`. Kết quả: Playwright thoát tức thì trong `< 50ms` sau khi xong test (hết hoàn toàn treo teardown).
- **Khóa timeout & tăng tốc UT/CFT/check-all/E2E:**
  - `package.json`: bổ sung `--test-timeout=15000` cho `npm test`, `npm run test:coverage`, `npm run test:coverage:domain` (tương thích Node 24 & Node 25).
  - `scripts/check-all.js`: hạ timeout mặc định `120s → 90s`, `.unref()` timer và dọn process tree (`taskkill /T /F` trên Windows) khi timeout.
  - `tests/e2e/fixtures/trip-fixtures.ts`: bổ sung mock `https://api.open-meteo.com/**`, `https://mt*.google.com/**`, `https://photon.komoot.io/**`, và route cấp `page.context()` cho `**/api/map-tile/**` & `**/api/weather**` (chặn cả request đi qua `sw.js`, triệt tiêu lỗi 503 & upstream hang).
  - `tests/e2e/full-matrix-and-audit.spec.ts`: bỏ sleep cứng `5000ms` trong mock Nominatim (dùng deferred gate giải phóng ngay sau Cancel), giảm `imageTimeoutMs` test treo ảnh xuống `1500ms` + `finally` unroute/abort sạch.
  - `tests/e2e/offline-skeleton-placeholder.spec.ts`: gỡ `waitForLoadState('networkidle')` dễ kẹt.
  - Reverse-sync `docs/quality-gates.md`.

### Phiên 6: Fix Production CI Unit Test Error, 0 Unmocked Live Fetch, 100% V8 Coverage & Full `/test-logic` + `/audit` (`2026-12-27`, DONE)
- **Nguyên nhân gốc lỗi Unit Test trên Production CI (GitHub Actions `ubuntu-latest` / Node 24, runs `#56` & `#57`):**
  - `tests/ut/branch-batch-3b-controllers-train-map.test.js` và `tests/ut/branch-batch-6a-hotel-sync-weather.test.js` gọi `listeners.dl(...)` kích hoạt `startAreaPrecache()` mà không mock `globalThis.fetch` và không abort `_precacheAbort`. Khi chạy online (CI), ~80 request thật tới `a.basemaps.cartocdn.com` kéo dài > 3s sau khi test kết thúc và `afterEach()` đã đặt `globalThis.document = undefined`, gây `unhandledRejection` (`Cannot read properties of undefined (reading 'getElementById')`).
- **Sửa triệt để toàn bộ unit test & Linux CI hygiene:**
  - Mock `globalThis.fetch` + abort/cleanup `_precacheAbort` sạch trong `tests/ut/branch-batch-3b-controllers-train-map.test.js`, `tests/ut/branch-batch-6a-hotel-sync-weather.test.js`, `tests/ut/app-router-guide-history-edge.test.js`, `tests/ut/final-lines-100-sweep.test.js`, `tests/ut/logic-state-flows.test.js`, `tests/ut/map-offline-ui-and-renderer.test.js`, `tests/ut/notebook-hydration.test.js`, `tests/ut/planner-backend.test.js`, `tests/ut/scrapers.test.js` → **`0` unmocked live `fetch`**, thời gian chạy online trên Node `24.24.0` giảm từ `15.2s (2 FAIL)` xuống **`7.1s (406/406 PASS)`**.
  - Chuẩn hóa git index casing `docs/ARCHITECTURE.md` → `docs/architecture.md` cho filesystem case-sensitive trên Linux CI.
- **Khôi phục 100% V8 Coverage & Fix bug phát hiện qua `/audit`:**
  - Thêm `tests/ut/eager-image-preload-coverage-edge.test.js`, mở rộng `tests/ut/services-bilingual-mappers-and-assert.test.js` & `tests/ut/dom-morph.test.js`; dọn nhánh chết trong `src/common/ui/image-progressive-loader.ts` & `src/features/itinerary/ui/controllers/place-image-sync.controller.ts`.
  - Xóa import thừa `buildVisaDocumentTitle` trong `src/features/itinerary/domain/visa-export.helper.ts` (`oxlint src` về `0` error / `0` warn) và sửa 4 lỗi Stylelint trong `src/features/itinerary/ui/styles/itinerary-menus.css`.
  - **Fix Safari/WebKit Light-DOM morph & E2E:** `src/common/ui/dom-morph.helper.ts` bảo toàn `src` đã tối ưu + `data-orig-src` / `data-prog-*` khi morph; `src/common/ui/image-progressive-loader.ts` bỏ qua self-mutation khi đang `is-loading`; `tests/e2e/offline-skeleton-placeholder.spec.ts` vô hiệu `sw.js` trong case online thumbnail để `page.route` chặn 100% request trên WebKit (`15/15 PASS` trên `desktop`/`tablet`/`mobile`).
  - Reverse-sync `docs/quality-gates.md`.

### Phiên 5: Xóa Tab `Ngân sách` Thừa Trên `<page-itinerary>` & Căn Full 100% Chiều Ngang Thanh Điều Khiển (`2026-12-27`, DONE)
- **Gỡ tab `Ngân sách` dư thừa & giữ 1 điểm mở duy nhất:**
  - `src/features/itinerary/ui/elements/trip-plan-tabs.ts`: `TIMELINE_TAB_KEYS = ['days', 'sources']`, tách `.tp-budget-pill-left` (icon ví + nhãn) và `.tp-budget-pill-right` (`tabular-nums` tổng tiền + `▾`), gọi `syncGliders(this)` khi render và `resize`; luôn hiển thị `<budget-summary>`.
  - `src/features/itinerary/ui/controllers/keep-alive.helper.ts`, `markup.controller.ts`, `render.controller.ts`, `plan-state.controller.ts`, `src/features/itinerary/ui/bindings/bind-core.ts`, `src/features/guide/ui/guide.steps.ts`: bỏ pane/tab `budget` khỏi Keep-Alive timeline và điều hướng mọi lời gọi `switchTab('budget')` về `#btn-toggle-budget-rail`.
  - `src/core/ui/glider.helper.ts`: bổ sung target `.tp-tabs.has-inline-wx .tp-tabs-group-main` (`is-tab`) để thanh trượt active khớp đúng `50%` trên mọi kích thước.
- **Full-width `100%` & vá lệch mép phải `5px`:**
  - `src/features/itinerary/ui/styles/itinerary-menus.css`, `itinerary-hours-chips.css`, `itinerary-minimal-timeline.css`, `itinerary-weather-cards.css`, `itinerary-timeline.css`: bố cục 2 cột `repeat(2, minmax(0, 1fr))` cho thanh 2 tab, `justify-content: space-between; width: 100%` cho `.tp-budget-pill-toggle` trên `#timeline`.
  - `src/features/itinerary/ui/styles/itinerary-summary-bar.css`: thêm `.tp-tabs-tools[hidden] { display: none !important; }` để triệt tiêu flex `gap: 5px` ẩn làm lệch mép phải thanh 2 tab trên desktop.
- **Reverse-Sync Docs & Tests:**
  - Cập nhật `docs/architecture.md` và `docs/domain-flows.md`.
  - Cập nhật `tests/ut/base-element-and-morph.test.js`, `tests/ut/itinerary-keep-alive-and-stay-steps.test.js`, `tests/e2e/full-site-audit.spec.ts` (bổ sung assert hình học 50/50 + thẳng mép trái–phải `<= 2px`), `tests/e2e/random-user-journey.spec.ts`.
- **Hậu kiểm `/project-engineering`:** dọn `.tp-glider-track` / `.tp-glider-pill` khi rời `timeline` trong `trip-plan-tabs.ts`; tách `toggleBudgetRail(view)` dùng chung trong `bind-shell-delegation.helper.ts` & `render.controller.ts`; xóa dead CSS `.tp-workspace-layout.is-budget-tab`, key `tabLabels.budget`, hàm `renderBudgetTab()` không còn dùng; mở rộng tap target `::after` đạt `44px` cho 2 tab trên mobile; sửa điều kiện `vp.width <= 920` trong `tests/e2e/no-full-rerender.spec.ts:355`.
- **Kiểm chứng:** `npm run check:all` PASS (`15 PASS / 1 SKIP`, `0` err, `12` warn; startup `174.9 KB raw / 37.9 KB gz`); `npm run build:web` PASS (`prod-d503dc020e`); Playwright (`full-site-audit.spec.ts` + `no-full-rerender.spec.ts` + `viewport-budget.spec.ts`) **28/28 PASS** (`8` skipped desktop/tablet-only, `0` failed, `0` error/warn, `0px` overflow, mobile chrome `<= 42%`).

### Phiên 4: Eager Background Preload & Đồng Bộ Ảnh 100% Giữa Timeline ↔ Map ↔ List (`2026-12-27`, DONE)
- **Single Source of Truth (`resolveItemDisplayImage`):**
  - `src/features/itinerary/domain/place-media.helper.ts`: thêm `normalizeEntityNameKey()` và `resolveItemDisplayImage(item, plan, cacheLookup?)` tra cứu thống nhất theo thứ tự: trường ảnh của chính mục → `plan.places` → `plan.hotels` (theo `placeId` hoặc tên chuẩn hóa, khắc phục block check-in khách sạn như *15:00 The Peninsula Shanghai* bị trống ảnh) → `findCachedPlaceImageUrlSync()`.
  - `src/services/place-image-cache.helper.ts`: thêm `buildPlaceImageCacheKey()` và `findCachedPlaceImageUrlSync()`.
  - `src/services/place-image.helper.ts`: bổ sung tùy chọn `concurrency` (mặc định `5`, giới hạn `1..6`) và callback `onItemResolved` trong `enrichPlacesWithRealImages`.
- **Eager Loading & Background Preload:**
  - `src/common/ui/safe-image.ts`: hỗ trợ `fetchPriority` (`fetchpriority="high"` cho ảnh đầu tiên trên Timeline).
  - `src/common/ui/image-fallback.helper.ts`: thêm `.tp-vtl-thumb-frame` vào `MEDIA_CONTAINER_SELECTOR`; cho phép `fetchpriority="high"` vượt qua danh sách `NON_LCP_LIST_SELECTOR`.
  - `src/common/ui/image-progressive-loader.ts`: thêm `preloadImageUrls(urls)` preload nền bằng `new Image()` (bỏ qua URL trùng/lỗi/timeout/offline).
  - `src/common/ui/trip-place-card.css`: thêm khóa tỉ lệ `56×56px` cho `.tp-vtl-thumb-frame`.
- **Đồng bộ 2 chiều Timeline ↔ Map Popup ↔ Planner:**
  - `src/features/itinerary/ui/controllers/place-image-sync.controller.ts` (128 dòng) + `src/features/itinerary/ui/controllers/place-image-sync.helper.ts` (142 dòng): hợp nhất hàng đợi enrich cho 100% `hotels`, `places`, và unlinked `itinerary[].blocks` với `concurrency = 5`, ưu tiên hạng mục trên Timeline (`priority: 0`), gọi `preloadImageUrls()`, flush tức thì khi resolve xong từng mục ưu tiên và match cả `hotelPhotosById` / `placePhotosByName` / `hotelPhotosByName` / `blockPhotosByName`.
  - `src/features/itinerary/ui/renderers/itinerary-days.renderer.ts`: dùng `resolveItemDisplayImage`, render `.tp-vtl-thumb-frame` kèm `<trip-skeleton-player>`, `loading="eager"`, `fetchpriority="high"` cho ảnh đầu tiên (không giam trong `data-src`), fallback SVG chỉ khi không có ảnh thật hoặc lỗi/timeout.
  - `src/features/itinerary/ui/controllers/render-maps.helper.ts`: dùng chung `resolveItemDisplayImage` khi nạp dữ liệu `#el-timeline-map`.
- **Tests & Reverse-Sync Docs:**
  - Thêm `tests/ut/eager-image-preload-sync.test.js` (`12/12` targeted UT pass) và E2E test trong `tests/e2e/offline-skeleton-placeholder.spec.ts` (`timeline eagerly loads hotel & place thumbnails and matches map popup image URL 100%` — `desktop` PASS `845ms`).
  - `npm run check:all`: PASS (`15 PASS / 1 SKIP`, `0` error, **`12` warnings** — không phát sinh cảnh báo mới; startup `174.9 KB raw / 37.9 KB gz <= 550 KB`).
  - `npm run build:web`: PASS (`prod-284e09c0cd`).
  - **Hậu kiểm `/project-engineering`:** đã bỏ `recomputeRoutes()` thừa + debounce flush `120ms` trong `place-image-sync.controller.ts`, thêm fallback `localStorage` + chuẩn hóa khoảng trắng trong `findCachedPlaceImageUrlSync()`, chuyển `PRELOADED_IMAGE_URLS` sang `image-progressive-state.helper.ts` để clear khi đổi chất lượng/reset cache, và mở rộng UT tương ứng (`tests/ut/eager-image-preload-sync.test.js`).
  - Cập nhật `docs/shared-catalog.md` và `docs/domain-flows.md`.

### Phiên 3: Nâng Node V8 Coverage Lên 100% (186 Instrumented `src/**` Files), Chuẩn Hóa Test `<= 300` Dòng & Dọn Dead Branches (`2026-12-27`, DONE)
- **Kiểm toán điểm mù & chuẩn hóa bộ test (`128` UT/CFT files):**
  - Xác nhận **`0`** test dùng `esbuild` + `new Function(...)`, **`0`** `/* node:coverage disable|ignore */`, **`0`** test file `> 300` dòng, **`0`** file thiếu `assert` (`noAssert: 0`), **`0`** mock `fetch` thiếu khôi phục (`fetchNoRestore: 0`).
  - Trong `265` file `src/**/*.ts` (không tính `.d.ts`), chỉ `src/core/i18n/locales/en.ts` và `vi.ts` (930 dòng, dữ liệu từ điển miễn trừ) vượt 300 dòng.
- **Đạt `100.00% Lines | 100.00% Branches | 100.00% Functions` trên toàn bộ `186/186` module `src/**` được Node V8 instrument (exit code `0`, `398/398` tests PASS / `49` suites):**
  - Bao phủ trọn vẹn 13 module mục tiêu: `cloud-payload.helper.ts`, `cloud-payload-budget.helper.ts`, `cloud-payload-entities.helper.ts`, `chunk-recovery.helper.ts`, `place-address-service.ts`, `trip-place-actions.ts`, `popover-menu.ts`, `place-image-relevance.helper.ts`, `weather.api.ts`, `city-combobox.ts`, `city-combobox.renderer.ts`, `budget-detail.helper.ts`, `notebook-itinerary.helper.ts`.
  - Ghi nhận minh bạch: trong `265` file `src/**/*.ts` (không tính `.d.ts`), `186` file được Node V8 instrument; `79` file còn lại không xuất hiện trong bảng V8 (file type-only `*.types.ts`/barrel, browser-entry, `src/app/*`, `src/components/*`, UI bindings/controllers, `src/themes/*/manifest.ts`, `src/services/test-telemetry.service.ts`), được kiểm chứng qua Playwright E2E.
- **Sửa lỗi thật & xóa dead branches trong `src/`:**
  - `src/features/trip-form/ui/city-combobox.ts`: chặn sự kiện `input` tự bắn lại khi `selectEntry()` chọn mục làm dropdown tự mở lại (`isSyncingSelection`) + bỏ fallback chết `|| currentItems[0]`.
  - Xóa nhánh chết không thể chạm tới trong `notebook-itinerary.helper.ts`, `trip-filter-bar.ts`, `action-cluster.ts`, `map-viewport.helper.ts`, `toast.element.ts`.
- **Reverse-Sync Docs:** Cập nhật bảng điểm baseline V8 Coverage 100% vào `docs/quality-gates.md`.

### Phiên 2: Tinh Chỉnh Đồng Bộ UI/UX 4 Trang, Popover, Thời Tiết, Địa Chỉ Tiếng Anh & Hình Ảnh (`2026-12-27`, DONE)
- **Header, `<page-tools>` & Thẻ hành trình:**
  - Chuyển điểm mở duy nhất **NotebookLM** (`#tools-btn-notebook`) vào nhóm đầu tiên của `<page-tools>` (`src/app/pages/page-tools.markup.ts`, `page-tools.element.ts`, `page-tools.css`, `page-nav.ts`, `boot-shell.ts`), gỡ khỏi `<trip-header-bar>` (`trip-header-bar.ts`, `markup.controller.ts`, `keep-alive.helper.ts`, `notebook-bridge.css`) nhưng vẫn đồng bộ `notebookScope` qua `ActiveTripToolsContext`.
  - Giữ nút `?` trên Header hoàn toàn không viền/không nền tròn (`shell-actions.css`, hit area `>= 44×44px` qua `::after`), không đè `[TEST ENV]`.
  - Xóa `border-bottom` bị đúp dưới thanh tab `1..4` (`itinerary-summary-bar.css`, `itinerary-menus.css`).
  - Đổi cụm `Cả nhóm / 1 người` sang token xanh rêu / trung tính đồng nhất Light/Dark (`itinerary-summary-bar.css`).
  - Chuyển `<live-clock>` thành text thuần `tabular-nums` nối tiếp dòng `N ngày · M khách` (`trip-header-bar.ts`, `itinerary-weather-cards.css`, `itinerary-menus.css`).
- **Popover Clamping, Filter Isolation & `<page-itinerary>`:**
  - Tách `positionAnchoredElement()` trong `src/common/ui/popover-menu.ts` (dựa trên `computeClampedPopoverPosition`, margin `>= 12px`, giữ nguyên mobile `< 768px` fullscreen CSS); áp dụng đồng bộ cho `app-select.ts`, `city-combobox.ts`, `boot-shell.ts`, và filter popover desktop (`>= 768px`).
  - Cô lập filter `2. Khách sạn` khỏi `contain: layout` (`itinerary-shell.css`, `page-tools.css`) để không xô lệch/mất Header; giữ mobile chrome `<= 42%` & auto-collapse `<= 96px`.
  - `<page-itinerary>`: gỡ nút **Lưu kế hoạch** ở đáy trang (`itinerary-days.renderer.ts`, `bind-shell-delegation.helper.ts`, `itinerary-minimal-timeline.css`); bỏ click thân thẻ/tiêu đề nhảy sang Bản đồ (`bind-timeline.ts`, đổi title sang `<strong class="tp-slot-title-static">`), chỉ định vị khi bấm nút ghim `📍` (`[data-tl-focus-id]`) trong `<trip-place-actions>`.
- **Tên khách sạn, Copy tiếng Anh & Ảnh khớp thực thể:**
  - Chuẩn hóa `getDisplayPlaceName` cho gallery & pinned out-of-bounds (`hotel-list.renderer.ts`).
  - Mở rộng `safe-image.ts` (`data-topic`, `data-place-name`), truyền từ `trip-place-card.ts` & `itinerary-days.renderer.ts`; bổ sung `.tp-place-thumb-frame` & selectors vào `image-fallback.helper.ts`; chặn ảnh mâu thuẫn món ăn ngay trong `getPlaceImages()` (`place-media.helper.ts`).
- **Tests & Reverse-Sync Docs:**
  - Cập nhật `docs/domain-flows.md`, `docs/shared-catalog.md`.
  - Cập nhật `tests/ut/map-pan-and-notebook-entry.test.js`, `tests/ut/popover-viewport-clamping.test.js`, `tests/ut/trip-place-actions-and-card.test.js`, `tests/e2e/full-site-audit.spec.ts`, `tests/e2e/no-full-rerender.spec.ts`, `tests/e2e/viewport-budget.spec.ts`, `tests/e2e/full-matrix-and-audit.spec.ts`.

### Phiên 1: Vá Hạ Tầng Lõi & Tách Gọn 23 File TS `290–301` Dòng (`2026-12-27`, DONE)
- **Strict Scope Lock:** **`0` chỉnh sửa `*.css`**, `0` dependency mới, `0` `api_renames`, `0` `config_edits`.
- **CloudDB Sanitizer & Nén Tàu Hỏa:**
  - `src/core/types/itinerary.types.ts`: bổ sung `bilingual?: PlaceBilingualFields` vào `ItineraryBlock`.
  - Tạo `src/services/cloud-payload-entities.helper.ts`, tinh gọn `src/services/cloud-payload.helper.ts`: giữ đầy đủ `addressEn`, `addressVi`, `addressLocal`, `googlePlaceId` và `bilingual` (vẫn lọc sạch `data:`, `blob:`, base64, chuỗi nặng) trong `sanitizePlaceForCloud()`, `sanitizeBlockForCloud()`, `sanitizeHotelForCloud()`.
  - `src/services/cloud-payload-budget.helper.ts`: bổ sung nén `trains` / `returnTrains` tương tự `flights` / `returnFlights` và giữ `addressEn` / `googlePlaceId` trên block khi nén.
- **Global Dynamic Chunk Recovery:**
  - Tạo `src/common/data/chunk-recovery.helper.ts` (`importWithChunkRecovery()`, `recoverChunkFromManifest()`), re-export qua `src/common/index.ts`.
  - Áp dụng đồng bộ cho `src/app/guide-hint.ts`, `src/app/lazy-itinerary.ts`, `src/app/boot-trip-events.ts`, `src/app/boot-trip-history-events.ts`, `src/features/map/index.ts`, `src/features/itinerary/ui/bindings/trip-tool-actions.helper.ts`, `src/features/itinerary/ui/controllers/async-data.controller.ts` (đã khớp 100% key trong `dist-web/chunk-manifest.json`).
- **Siết `scripts/checks/check-rules.js` & Tách 23 File TS `290–301` Dòng về `<= 250` dòng:**
  - Đặt `SRP_WARN_LINES = 270`, chặn cứng `SRP_MAX_LINES = 300` (`srp-file-size-max`).
  - Tách 23 file (từ `plan-state.controller.ts` 301 dòng xuống `offline-package.service.ts` 290 dòng) theo đúng DDD boundaries & giữ nguyên các test contracts.
- **Unit Tests mới / mở rộng:** `tests/ut/chunk-recovery.test.js`, `tests/ut/cloud-sync-payload.test.js`, `tests/ut/cloud-sync-chunk-diff.test.js`, `tests/ut/check-scripts.test.js`.
- **Reverse-Sync Docs:** Cập nhật `docs/architecture.md`, `docs/shared-catalog.md`, `docs/quality-gates.md`.

### Thiết Lập Hệ Thống Tài Liệu Sống (`docs/`), Giao Thức Docs-First & Cổng `check:docs` (`2026-12-27`, DONE)
- Thiết lập bộ 5 tài liệu `docs/` (`index.md`, `architecture.md`, `shared-catalog.md`, `domain-flows.md`, `quality-gates.md`), tinh gọn `AGENTS.md`, đồng bộ 4 skills và thêm `scripts/checks/check-docs.js`.

### Tóm Tắt Các Phiên Trước Đã Hoàn Tất (`2026-12-21` → `2026-12-27`)
- **Hợp nhất `src/common/` & Địa chỉ tiếng Anh (`2026-12-27`):** `place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>`, rule #10 trong `scripts/checks/check-patterns.js`, chuẩn hóa dữ liệu Thượng Hải & Đà Nẵng, Tablet split-grid fix, `100%` V8 coverage trên 6 module mới.
- **Popover clamping, Weather fullscreen, CJK localization & Bilingual map (`2026-12-27`):** `computeClampedPopoverPosition()`, `<dialog id="tp-wx-fs-dialog">` `100dvh`, `place-localization.helper.ts`, tile proxy song ngữ.
- **Audit Hardening & Viewport Budget (`2026-12-26`):** keep-alive zero-churn, image relevance, Open-Meteo + seasonal fallback, chrome mobile `<= 42%`.

---

## 3. Latest Verification Snapshot (`2026-12-27 17:56 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm test` (`--test-timeout=15000`) & `scan-tests.js` | **PASS (`408/408`)** | `49` suites, `131` files, `0` fail, `0` scan errors/warnings |
| `npm run test:coverage` | **PASS (`100%`)** | **`100.00% Lines \| 100.00% Branches \| 100.00% Functions`** (`187/187` instrumented `src/**`) |
| `npm run check` + `check:docs` + `check:all` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` `0/0`; `15 PASS / 1 SKIP` (`10` warn `check-rules`), startup **`174.9 KB raw / 37.9 KB gz <= 550 KB`** |
| `npm run build:web` | **PASS** | `dist-web/` built (`prod-ed6c0b75ab`) |
| Playwright (`full-site-audit.spec.ts` + `random-user-journey.spec.ts` × 3 platforms) | **PASS (`15/15`)** | `0` failed, `0` console error/warn, `0` `HTTP >= 400`, `0px` overflow, **`0 ₫` delta** trên `group` & `perPerson` (gồm `adults=1, 2, 3, 4`) |

---

## 4. Key Gotchas & Notes for Next Session

- **Windows case-insensitive filesystem:** Khi đổi tên file chỉ khác chữ hoa/thường trên Windows (vd `ARCHITECTURE.md` → `architecture.md`), kiểm tra case trong git khi commit để tránh lệch trên Linux CI.
- **Doc-Drift Gate (`npm run check:docs`):** Mọi lần đổi tên/tách/xóa file được trích dẫn trong `AGENTS.md`, `HANDOVER.md`, `docs/*.md`, hoặc `.agents/skills/*/SKILL.md` phải reverse-sync ngay trong cùng phiên.
- **Single Source of Truth:** Tái sử dụng `src/common/place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>` (chặn trùng lặp bởi `scripts/checks/check-patterns.js`).

---

## 5. Next Steps — Phase Next (Backlog)

1. **Xử lý 10 cảnh báo `srp-file-size` (`271–289` dòng)** từ `scripts/checks/check-rules.js` (vd `dom-morph.helper.ts`, `trip-media-gallery.ts`, `app-bottom-sheet.styles.ts`, `user-guide.dialog.ts`, `osm-places.api.ts`, `bind-add-place.ts`, `map-offline-ui.helper.ts`, `notebook-json-coerce.helper.ts`, `notebook-schema.types.ts`, `place-image-providers.helper.ts`).
2. **Tách các file CSS sát trần 300 dòng:** `src/common/ui/common-ui.css`, `src/features/hotel/ui/styles/hotel-split-map.css`, `src/features/itinerary/ui/styles/itinerary-shell.css`, `src/common/ui/action-cluster.css`, `src/features/hotel/ui/styles/hotel-pinned.css`.
3. **(Tùy chọn) Mở rộng UT cho `72` module browser-entry / UI binding / controller / theme manifest** hiện chưa được nạp trong Node UT/CFT (đang kiểm chứng qua Playwright E2E).
4. **Commit theo nhóm phạm vi** (chỉ khi người dùng yêu cầu; không tự `git push`).
