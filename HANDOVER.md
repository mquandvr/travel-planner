# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-29 06:22 +07:00`
- **Trạng thái hiện tại:** `IDLE — Hoàn tất Phiên 22: Tối ưu lưới thẻ trang Home (<page-trips>) trên 3 Platform`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- *(Trống — sẵn sàng nhận nhiệm vụ mới.)*

---

## 2. Completed Work

### Phiên 22: Tối Ưu Lưới Thẻ & Tỷ Lệ Trang Home (`<page-trips>`) Trên 3 Platform (`2026-12-29`, DONE)
- **Khung chuẩn `1280px` & Lưới `auto-fill` 3–4 cột (`src/features/trip-history/ui/history-page.css`, `src/app/platform/ui-desktop/desktop-shell.css`, `src/app/platform/ui-tablet/tablet-shell.css`, `src/app/platform/ui-mobile/mobile-shell.css`):**
  - Bọc `.tp-hist-shell` trong `max-width: 1280px; width: 100%; margin-inline: auto; padding-inline: clamp(16px, 3vw, 32px)` để thanh tìm kiếm, nút Xuất/Nhập JSON, thẻ Đồng bộ đám mây và lưới thẻ thẳng mép trái-phải.
  - Chuyển `.tp-hist-grid` sang `repeat(auto-fill, minmax(290px, 1fr))` (`gap: 16px` Desktop, `14px` Tablet, `1` cột `12px` Mobile) để giữ form 1 cột (~`292px`) ngay cả khi lọc còn 1 chuyến đi duy nhất; thu gọn `history-page.css` từ `288` → **`237` dòng**.
- **Thu gọn Ảnh Bìa `104px` + Badge Ngày & Thân Thẻ Gọn (`src/features/trip-history/ui/history-page.markup.helper.ts`):**
  - Bọc ảnh bìa trong `.tp-hist-cover-wrap` (`height: 104px`, `width="320" height="104"`, `CLS = 0.00`) kèm badge ngày `.tp-hist-cover-badge` tương phản cao (WCAG AA Light/Dark) và `.tp-hist-cover-mode` cho chế độ thủ công.
  - Tinh gọn `.tp-hist-card-body` (`12px 14px`, `gap: 6px`), `h3` 1 dòng (`1.02rem`, `font-weight: 700`), mô tả 1 dòng (`0.82rem`), tổng tiền `tabular-nums`, hàng nút 1 dòng không rớt chữ (`44px` trên Tablet/Mobile).
- **Kiểm chứng Chrome DevTools, UT/E2E & Cổng Chất Lượng:**
  - **Chrome DevTools (`http://localhost:3730/#home`, Light/Dark, VI/EN):** Desktop `1440×900` **`4` cột**, thẻ **`292×266px`** (`<= 270px`), cover `104px`, **`8` thẻ hiển thị trọn vẹn** trên khung hình đầu tiên, lọc 1 chuyến giữ nguyên `292px`; Tablet `834×1194` `2` cột (`366px`, nút `44px`); Mobile `375×812` `1` cột (`355px`, nút `44px`); `0` console error/warn, `0px` overflow.
  - **Tests & Coverage:** Mở rộng `tests/ut/history-store.test.js` (đạt **`100.00% L | 100.00% B | 100.00% F`** cho `history-page.markup.helper.ts`; toàn repo **`99.84% L | 98.72% B | 99.33% F`**, domain **`100.00% L | 99.78% B | 99.65% F`**), bổ sung E2E 3 platform trong `tests/e2e/adaptive-three-platform-shell.spec.ts` và đồng bộ trigger bản đồ Tablet trong `tests/e2e/iphone-touch-and-full-flow.spec.ts` (`32/32` Playwright tests PASS across `adaptive-three-platform-shell`, `viewport-budget`, `no-full-rerender`, `iphone-touch-and-full-flow`).

### Phiên 21: `/test-logic` `/audit` `/audit-test` — Chuẩn Hóa Bộ Testcase & Kiểm Toán Sau Phân Tách (`2026-12-28`, DONE)
- **Chuẩn hóa bộ UT theo trần `<= 300` dòng & cô lập state (`scan-tests.js`: `0` err, `0` warn trên `149` UT/CFT + `11` E2E):**
  - Tách `device-profile-and-platform-shell.test.js` (`339` dòng) thành `tests/ut/device-profile.test.js` (phủ luôn `glider.helper.ts` `28% → 100%`) và `tests/ut/platform-shell-loader.test.js`.
  - Tách test bản địa hóa thời tiết VI/EN, khớp `aria-label` `#btn-open-weather-fs`, nhãn `Free`, `preloadSingleImageUrl` catch và `priceAsc` sang `tests/ut/weather-i18n-and-preload-edge.test.js`; đưa `dom-morph.test.js` & `split-drawer-element-and-bindings.test.js` xuống `<= 300` dòng; bọc `try/finally` khôi phục `globalThis.document` trong `split-drawer-branch-sweep.test.js`.
- **Kiểm toán V8 Coverage & Regression 3 Platform:**
  - `npm test`: **`464/464 PASS`** (`0` `/* node:coverage disable */`, `0` unmocked live `fetch`).
  - `npm run test:coverage`: **`99.83% Lines | 98.69% Branches | 99.33% Functions`** (tăng từ `99.66% L`, phủ `100%` Lines cho toàn bộ 7 module platform mới, `glider.helper.ts`, `itinerary-weather.renderer.ts`, `itinerary-map-tab.renderer.ts`, `image-lifecycle.helper.ts`, `place-picker-filters.helper.ts`); `npm run test:coverage:domain`: **`99.98% L | 99.74% B | 99.65% F`**.
  - Playwright 3-Platform Regression & User Journey (`viewport-budget`, `no-full-rerender`, `adaptive-three-platform-shell`, `split-map-drawer-scroll-lock`, `random-user-journey` 2 seeds): **`32/32 PASS`** (`10` platform-skipped, `0` fail).
  - `npm run build:web && npm run check && npm run lint && npm run check:ui-ux && npm run check:all`: **`16/16 PASS`**, `check-docs: 0/0`, startup **`204.4 KB raw / 42.8 KB gz <= 550 KB`**.

### Phiên 20: `/unslop-anything` Chrome DevTools UI/UX Audit, Sửa Lỗi VI/EN & Lighthouse 100% (`2026-12-28`, DONE)
- **Sửa lỗi Lighthouse Accessibility (`label-content-name-mismatch` trên `#btn-open-weather-fs`) & Bản địa hóa VI/EN (`itinerary-weather.renderer.ts`, `place-category-picker.renderer.ts`, `itinerary-map-tab.renderer.ts`):**
  - Thêm `localizeWeatherCondition()` ánh xạ 2 chiều `WEATHER_PATTERNS_VI ↔ WEATHER_PATTERNS_EN` + các nhãn Open-Meteo phổ biến (`Nắng nhẹ, trời quang` ↔ `Clear & bright skies`) và đưa chuỗi hiển thị vào đầu `aria-label` của `#btn-open-weather-fs`.
  - Chuẩn hóa nhãn `Miễn phí` ↔ `Free` qua `t('tl.freeLabel')` trên Bước 3/4/5.
- **Tối ưu Anti-Slop trên Tablet & Desktop (`tablet-shell.css`, `desktop-shell.css`):**
  - Ẩn `.tp-mobile-map-dock` trùng nút `View Map` trên Tablet; đưa dải tab và pill ngân sách tổng (`12.286.920 ₫ ▾`) lên chung 1 hàng ngang; kéo rộng ô tìm kiếm khách sạn full-width trên cả Tablet & Desktop; cho phép `.tp-hotel-addr-row` wrap thoáng không chạm cụm nút thao tác trên Tablet.
- **Kiểm chứng thực tế:**
  - **Lighthouse (`http://127.0.0.1:4173` `dist-web/` & `#planner` snapshot):** Desktop `100/100/100/100` (`51/51`, `0` fail), Mobile `100/100/100/100` (`52/52`, `0` fail), `#planner` snapshot `100/100/100/100` (`34/34`, **`0` fail**); Performance trace `LCP = 150 ms`, **`CLS = 0.00`**.
  - **Chrome DevTools VI & EN (`1440×900`, `834×1194`, `375×812`):** `0` console error/warn, `0px` tràn ngang, `wxAriaMatchesVisible: true`, `mobDockHidden: true`, `tabsBudgetSameRow: true`, `searchWidth: 601px`.
  - `npm run build:web && npm run check && npm run lint && npm run check:all`: **`16/16 PASS`**, `0` lỗi (`461/461` UT/CFT).

### Phiên 19: Headless Shared Logic + 3-Tier Isolated Adaptive UI (`desktop` | `tablet` | `mobile`) & Live Shell Swap (`2026-12-28`, DONE)
- **Bộ nhận diện thiết bị & Live Shell Swap (`src/core/platform/device-profile.ts`, `src/app/platform/platform-shell.loader.ts`, `src/app/boot.ts`, `scripts/build.js`):**
  - `detectUiPlatform()` ưu tiên `?platform=`/`?ui=` → phần cứng iPad/Tablet (`744×1133`, `834×1194`, `1194×834`, iPadOS giả dạng Mac `maxTouchPoints > 1`, Android Tablet) → khóa cứng Phone hardware (`iPhone`/Android Mobile kể cả xoay ngang `812×375`) & `< 744px` → chia PC/Mac (`744–1199px` `'tablet'`, `>= 1200px` `'desktop'`).
  - Dynamic `import()` + tách gói CSS độc lập theo từng platform (`ui-desktop/desktop.shell.ts` + `platform-desktop.min.css`, `ui-tablet/tablet.shell.ts` + `platform-tablet.min.css`, `ui-mobile/mobile.shell.ts` + `platform-mobile.min.css`), cache trong RAM (`disabled` toggle không tải lại).
  - `watchUiPlatformChanges()` (debounce `120ms`) kết nối `handlePlatformShellSwap()` trên `<tp-itinerary-view>` giữ nguyên 100% state RAM (`_plan`, tab, search, bộ lọc, mục đã chọn, tọa độ bản đồ), `0` reload & `0` API thừa.
- **Cách ly UI-UX 3 Platform (`hotel-tablet-toolbar.renderer.ts`, `place-tablet-filter-bar.helper.ts`, `hotel-list.renderer.ts`, `hotel-card.renderer.ts`, `place-category-picker.renderer.ts`, `trip-place-card.ts`, `popover-menu.ts`, `budget-summary.ts`):**
  - **Desktop (`>= 1200px`):** Sidebar `260px` sticky + thẻ 3 vùng đầy đủ + Split Map `minmax(360px, 34%) 1fr`.
  - **Tablet (`744–1199px`):** Bỏ hoàn toàn sidebar `260px` trái, dùng Compact Filter Bar (`<= 4` chip + Slide-Over Filter Drawer `Bộ lọc (N)` + pill `Bản đồ`), thu gọn cột chi phí phải xuống `128–144px` (`tabular-nums` + đơn vị + nút `Chọn >= 44×44px`), thu gọn pill ngân sách thành 1 con số tổng duy nhất (`12.286.920 ₫ ▾`), sửa stacking context `z-index: 1700` trên `<app-bottom-nav>`.
  - **Mobile (`< 744px` & Phone):** Khóa cứng `data-platform="mobile"` (kể cả xoay ngang `812×375`), `overflow-x: clip`, chrome `<= 42%`, fullscreen Map & Detail sheet `100vh`/`100dvh`.
- **Tests, Coverage & Live Chrome DevTools (`http://localhost:3730`):**
  - Thêm `tests/ut/device-profile.test.js`, `tests/ut/platform-shell-loader.test.js`, `tests/ut/platform-isolated-renderers.test.js`, `tests/ut/weather-i18n-and-preload-edge.test.js`, và `tests/e2e/adaptive-three-platform-shell.spec.ts`.
  - V8 Coverage 7 module mới: **`100.00% Lines | 92.72% Branches | 100.00% Functions`** (`desktop/tablet/mobile.shell.ts` đạt `100/100/100`); toàn bộ Playwright E2E 3-platform: **`92/92 PASS`** (`25` platform-skipped).
  - Chrome DevTools thực tế 4 kịch bản: Desktop `1440×900` (`sidebarW: 260`), iPad `744×1133` & `1194×834` (`sidebarCount: 0`, `asideW: 128/144`, `selectBtnH: 44`, `budgetLeftHidden: true`), Mobile `375×812` (`chromeRatio: 31.3%`) & `812×375` landscape (khóa cứng `mobile`), Live Resize `1440 → 960 → 500 → 1440` (giữ `searchVal: "Bao"` & `selectedCount: 1`, `0` HTTP `4xx/5xx/429`, `0` console err/warn, `0px` overflow).
- **Docs Reverse-Sync:** `docs/architecture.md`, `docs/shared-catalog.md`, `docs/domain-flows.md`, `HANDOVER.md`.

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

### Tóm Tắt Các Phiên Trước Đã Hoàn Tất (`2026-12-21` → `2026-12-28`)
- **Phiên 1–17 (`2026-12-21` → `2026-12-28`):** Hệ thống `docs/*.md` + `check:docs`, hợp nhất `src/common/`, đồng bộ giá `0 ₫` delta, Lighthouse `CLS = 0.00`, Google Flights Protobuf `tfs=` & Hotel Maps stay deep-links, NotebookLM responsive dialog + Top-Layer `<tp-toast>`, 3-Tier Display (`List ↔ Split Map + Slide-Over Detail Drawer`) + Modal Scroll Lock, CARTO tile fallback, Wikimedia rate-limiter, non-blocking map area search, full-width List Mode & `#timeline` `100%` Schedule↔Map toggle.

---

## 3. Latest Verification Snapshot (`2026-12-29 06:22 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run lint` & `npm run check:all` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` + `oxlint src` `0/0`; `check:all` **`16/16 PASS`**; `check:docs` `0/0`; startup **`205.6 KB raw / 42.9 KB gz <= 550 KB`** |
| `scan-tests.js`, `npm test` & V8 Coverage | **PASS (`466/466`)** | `scan-tests.js`: **`0` err, `0` warn** (`149` UT/CFT + `11` E2E); `history-page.markup.helper.ts`: **`100/100/100`**; repo: **`99.84% L \| 98.72% B \| 99.33% F`**; domain: **`100.00% L \| 99.78% B \| 99.65% F`** |
| Playwright E2E 3-Platform (`desktop`/`tablet`/`mobile`) | **PASS (`32/32`)** | `adaptive-three-platform-shell` (kèm Home grid 3–4/2–3/1 cột & single-card width), `viewport-budget`, `no-full-rerender`, `iphone-touch-and-full-flow` (`WWWW...` stress): `0` err/warn, `0px` overflow |
| Chrome DevTools Live QA (`#home`, Light/Dark, VI/EN) | **PASS (`100%`)** | Desktop `1440×900` (`4` cols, `292×266px`, `104px` cover, `8` cards above fold, single-filter `292px`), Tablet `834×1194` (`2` cols, `44px` btns), Mobile `375×812` (`1` col, `44px` btns); `0` console err/warn |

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
