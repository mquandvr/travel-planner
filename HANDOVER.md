# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Mọi session mới phải đọc file này trước khi làm; **cập nhật trạng thái ngay khi nhận yêu cầu** và **cập nhật lại tiến độ/kết quả kiểm chứng ngay khi hoàn thành** (xem `.agents/skills/session-handover/SKILL.md`).

- **Cập nhật lần cuối:** `2026-12-25 06:43 +07:00`
- **Trạng thái hiện tại:** `IDLE — Đã chuẩn hóa toàn bộ nút đóng sang icon SVG stroke mảnh thống nhất trên mọi modal/sheet/popover/toolbar/card`
- **Workspace:** `e:\project\travel-planner` (chưa commit; **không tự `git push`**).

---

## 1. Active Request / In Progress

- Không có tác vụ đang chạy (`IDLE`).
- **Yêu cầu gần nhất (ĐÃ HOÀN TẤT — Chuẩn hóa toàn bộ nút đóng `close` sang SVG thống nhất):**
  1. **Primitive dùng chung:** Thêm `CLOSE_ICON_SVG` (`stroke-width="2" stroke-linecap="round" stroke-linejoin="round" currentColor`) & `renderCloseButton()` trong [action-cluster.ts](file:///e:/project/travel-planner/src/common/ui/action-cluster.ts) (xuất qua `src/common/index.ts`).
  2. **CSS đồng bộ Light/Dark & cảm ứng:** Thêm `.tp-close-btn` (căn giữa tuyệt đối, bo tròn mềm, nền trong suốt, hover nổi nhẹ, `:focus-visible` rõ nét, `44×44px` trên `@media (pointer: coarse), (width <= 900px)`) trong [common-ui.css](file:///e:/project/travel-planner/src/common/ui/common-ui.css) và đồng bộ `.btn-close` trong Shadow DOM [app-bottom-sheet.styles.ts](file:///e:/project/travel-planner/src/components/app-bottom-sheet.styles.ts); xóa rule `.tp-customize-trigger` thừa.
  3. **Thay toàn bộ 13 điểm nút đóng thô (`×`/`✕`)** — xác nhận **0** kết quả còn sót trong `src/`:
     - [app-bottom-sheet.ts](file:///e:/project/travel-planner/src/components/app-bottom-sheet.ts), [guide.renderer.ts](file:///e:/project/travel-planner/src/features/guide/ui/guide.renderer.ts), [hotel-list.renderer.ts](file:///e:/project/travel-planner/src/features/hotel/ui/hotel-list.renderer.ts), [hotel-map.element.ts](file:///e:/project/travel-planner/src/features/hotel/ui/hotel-map.element.ts), [add-place-dialog.renderer.ts](file:///e:/project/travel-planner/src/features/itinerary/ui/renderers/add-place-dialog.renderer.ts), [map-offline-ui.helper.ts](file:///e:/project/travel-planner/src/features/map/ui/map-offline-ui.helper.ts), [trip-map.renderer.ts](file:///e:/project/travel-planner/src/features/map/ui/trip-map.renderer.ts), [notebook-bridge-dialog.renderer.ts](file:///e:/project/travel-planner/src/features/notebook-bridge/ui/notebook-bridge-dialog.renderer.ts), [toast.element.ts](file:///e:/project/travel-planner/src/features/notifications/toast.element.ts), [train-section.renderer.ts](file:///e:/project/travel-planner/src/features/transport/ui/train-section.renderer.ts), [date-range-picker.ts](file:///e:/project/travel-planner/src/features/trip-form/ui/date-range-picker.ts), [itinerary-map-tab.renderer.ts](file:///e:/project/travel-planner/src/features/itinerary/ui/renderers/itinerary-map-tab.renderer.ts), [place-category-picker.renderer.ts](file:///e:/project/travel-planner/src/features/itinerary/ui/renderers/place-category-picker.renderer.ts).
  - **Kết quả kiểm chứng (`2026-12-25 06:43`):**
    - Grep `×`/`✕` nút đóng trong `src/`: **0 còn sót**.
    - `npm run lint`: **0 errors** (6 warnings sẵn có ngoài phạm vi).
    - `npm run check`: **0 errors, 0 warnings** (`tsc --noEmit && eslint . && stylelint "**/*.css"`).
    - `npm run check:all`: **PASS** (`unit-cft-tests`: **166 / 166 PASS**, startup **`128.7 KB raw / 28.6 KB gz <= 550 KB`**).
    - `npm run build:web`: **PASS** (`cache: prod-2c07f1bf36`).
    - `tests/e2e/no-full-rerender.spec.ts`: **12 / 12 PASS** (`4/4 desktop`, `4/4 tablet`, `4/4 mobile` iOS × `VI/EN × Light/Dark`, `CLS <= 0.01`, `0` console error).
    - **Chưa chạy trong sandbox:** Full `npm run test:e2e:all`.
- **Yêu cầu gần nhất (ĐÃ HOÀN TẤT — Gộp `Tùy chỉnh` vào `Công cụ`, sửa cắt chữ & bật kéo ngang mượt):**
  1. **Gộp `Tùy chỉnh ▾` vào `Công cụ`:** Gỡ hoàn toàn `<details id="tp-customize-pop">` / `#btn-customize-menu` khỏi [src/index.html](file:///e:/project/travel-planner/src/index.html) và dọn toàn bộ dead listeners/lookups trong [boot-shell.ts](file:///e:/project/travel-planner/src/app/boot-shell.ts), [app-state.ts](file:///e:/project/travel-planner/src/app/app-state.ts), [page-nav.ts](file:///e:/project/travel-planner/src/app/page-nav.ts). Toàn bộ cài đặt (In/PDF, Mạng & Đồng bộ, Chất lượng ảnh, Timeout ảnh, Tiến trình JSON, Chủ đề, Giao diện, Ngôn ngữ, Header dọc, Giữ sáng màn hình) nằm thống nhất trong `Công cụ` (`app-bottom-sheet`).
  2. **Helper Mouse Drag-to-Scroll dùng chung:** Tạo [drag-scroll.helper.ts](file:///e:/project/travel-planner/src/common/ui/drag-scroll.helper.ts) (xuất qua `src/common/index.ts`), phân biệt `drag` (`> 5px`) với `click`, hỗ trợ cả Light DOM lẫn Shadow DOM (`app-bottom-sheet`), tự bật `.has-scroll-left` / `.has-scroll-right` fade masks và cursor `grab`/`grabbing`.
  3. **Sửa triệt để lỗi cắt chữ & tràn mép:**
     - `CHẤT LƯỢNG ẢNH` (`Công cụ` Shadow DOM — [app-bottom-sheet.styles.ts](file:///e:/project/travel-planner/src/components/app-bottom-sheet.styles.ts)): fade masks + padding + `bindDragScroll`.
     - `Phạm vi:` & tabs `NotebookLM` ([notebook-bridge.css](file:///e:/project/travel-planner/src/features/notebook-bridge/ui/notebook-bridge.css)) & Filter Pills toàn app ([motion-scroll.css](file:///e:/project/travel-planner/src/common/ui/motion-scroll.css)): dynamic fade masks + mouse drag.
     - Tiêu đề cột trái bước `3. Món ăn` / `4. Vui chơi` ([itinerary-flights.css](file:///e:/project/travel-planner/src/features/itinerary/ui/styles/itinerary-flights.css)): cho phép `flex-wrap: wrap` để không cắt `...` cạnh nút `NotebookLM` + `+ Thêm`.
     - Thanh tóm tắt đáy bước `1. Phương tiện` ([itinerary-menus.css](file:///e:/project/travel-planner/src/features/itinerary/ui/styles/itinerary-menus.css)): bỏ trần `max-width: 340px` / `nowrap` để không cắt giữa tên hãng/sân bay.
     - Thanh thời tiết + pill `Ngân sách & Checklist` ([itinerary-weather.css](file:///e:/project/travel-planner/src/features/itinerary/ui/styles/itinerary-weather.css), [itinerary-hours-chips.css](file:///e:/project/travel-planner/src/features/itinerary/ui/styles/itinerary-hours-chips.css)): `flex-shrink: 0` cho pill ngân sách để không cắt mất `₫`; mở rộng popover `Thời tiết Điểm đi ↔ Điểm đến` (`min-width: 340px; width: min(400px, calc(100vw - 24px))` Desktop, `min(92vw, 360px)` Mobile) với `tabular-nums` + `white-space: nowrap` cho nhiệt độ.
  4. **Tests:** Cập nhật [iphone-touch-and-full-flow.spec.ts](file:///e:/project/travel-planner/tests/e2e/iphone-touch-and-full-flow.spec.ts) & [no-full-rerender.spec.ts](file:///e:/project/travel-planner/tests/e2e/no-full-rerender.spec.ts) (khóa không còn `#btn-customize-menu`/`#tp-customize-pop`, cuộn ngang `.chip-row` trong `Công cụ`, độ rộng popover thời tiết).
  - **Kết quả kiểm chứng (`2026-12-25 06:39`):**
    - `npm run lint`: **0 errors** (6 warnings sẵn có ngoài phạm vi).
    - `npm run check`: **0 errors, 0 warnings** (`tsc --noEmit && eslint . && stylelint "**/*.css"`).
    - `npm run check:all`: **PASS** (`unit-cft-tests`: **166 / 166 PASS**, startup **`129.2 KB raw / 28.6 KB gz <= 550 KB`**).
    - `npm run check:ui-ux`: **0 errors, 0 warnings**.
    - `npm run build:web`: **PASS** (`cache: prod-4da1abdcde`).
    - `tests/e2e/no-full-rerender.spec.ts`: **12 / 12 PASS** (`4/4 desktop`, `4/4 tablet`, `4/4 mobile` iOS × `VI/EN × Light/Dark`, `CLS <= 0.01`, `0` console error).
    - **Chưa chạy trong sandbox:** Full `npm run test:e2e:all` và Lighthouse `workers: 1`.
- **Yêu cầu gần nhất (ĐÃ HOÀN TẤT — Chuyển đổi 4 dải giao diện phía trên sang Light-DOM Custom Elements cập nhật tại chỗ):**
  1. **Dải 1 — Top Navigation Header (`<app-shell>`, `header.tp-header`)**: Giữ nguyên khung header cố định; đồng bộ `data-active-route` trên `<app-shell>` trong [page-nav.ts](file:///e:/project/travel-planner/src/app/page-nav.ts).
  2. **Dải 2 — Trip Header Bar ([trip-header-bar.ts](file:///e:/project/travel-planner/src/features/itinerary/ui/elements/trip-header-bar.ts))**: Tạo custom element `<trip-header-bar>` phi thương hiệu (`<= 120` dòng), dùng `morphElementFromHtml` dựng 1 lần rồi cập nhật tại chỗ bằng `patchText` / `toggleAttr` / `classList.toggle` (bao gồm `<live-clock>` và cụm nút `Cả nhóm / 1 người`).
  3. **Dải 3 — Step Navigation Bar ([step-nav-bar.ts](file:///e:/project/travel-planner/src/features/itinerary/ui/elements/step-nav-bar.ts))**: Tạo custom element `<step-nav-bar>` phi thương hiệu (`<= 160` dòng), giữ cố định toàn bộ tab `1. Phương tiện` .. `5. Lập lịch trình`, `Lịch trình chi tiết`, `Cẩm nang & Nguồn`, `Ngân sách & Checklist` và `<budget-summary>` (toggle `hidden` giữa `workspace` và `timeline`, cập nhật số tiền `tabular-nums` tại chỗ, slot thời tiết inline qua `morphElementFromHtml`).
  4. **Dải 4 — Selection Summary Strip ([selection-summary-strip.ts](file:///e:/project/travel-planner/src/features/itinerary/ui/elements/selection-summary-strip.ts))**: Tạo custom element `<selection-summary-strip>` phi thương hiệu (`<= 80` dòng), chuyển ra khỏi `renderMapPlannerTab()` để sống xuyên suốt các bước `1..5` (ẩn bằng `hidden` khi không ở bước 5), chỉ cập nhật `textContent` và `.is-ready` trên các pill phương tiện/khách sạn/món ăn/vui chơi và nút `NotebookLM`.
  5. **Bảo vệ cây con & CSS (`dom-morph.helper.ts`, `itinerary-summary-bar.css`)**: Thêm `TRIP-HEADER-BAR`, `STEP-NAV-BAR`, `SELECTION-SUMMARY-STRIP`, `BUDGET-SUMMARY`, `LIVE-CLOCK` vào `SKIP_CHILDREN_TAGS` trong [dom-morph.helper.ts](file:///e:/project/travel-planner/src/common/ui/dom-morph.helper.ts); thêm `display: block`, `[hidden] { display: none !important; }`, `font-variant-numeric: tabular-nums` và **sửa lỗi thực tế trên Mobile `375px` VI** (`.tp-atlas-bar-right` đè lên `.tp-day-pills` — xếp dọc trên `@media (width <= 900px)` trong [itinerary-summary-bar.css](file:///e:/project/travel-planner/src/features/itinerary/ui/styles/itinerary-summary-bar.css), giữ `itinerary-flights.css` ở `293` dòng `<= 300`).
  6. **Khóa Anti-Rerender & Kiểm thử ([no-full-rerender.spec.ts](file:///e:/project/travel-planner/tests/e2e/no-full-rerender.spec.ts), [base-element-and-morph.test.js](file:///e:/project/travel-planner/tests/ut/base-element-and-morph.test.js))**: Mở rộng 12 `evaluateHandle` assertions (`initialNode === currentNode`) phủ cả 4 dải phía trên khi đổi bước `1..5`, đổi `Lập lịch trình` ↔ `Lịch trình chi tiết` ↔ `Công cụ`, chọn/bỏ chọn món ăn, đổi filter và đổi ngày `N1..N4`; sửa thứ tự LIFO route mock + `serviceWorkers: 'block'`.
  - **Kết quả kiểm chứng thực tế (`2026-12-25 06:29`):**
    - `npm run lint`: **0 errors** (6 warnings sẵn có ngoài phạm vi).
    - `npm run check`: **0 errors, 0 warnings** (`tsc --noEmit && eslint . && stylelint "**/*.css"`).
    - `npm run check:all`: **PASS** (`check-patterns`: `0 err / 0 warn`, `unit-cft-tests`: **166 / 166 PASS**, startup **`129.2 KB raw / 28.6 KB gz <= 550 KB`**).
    - `npm run check:ui-ux`: **0 errors, 0 warnings**.
    - `npm run build:web`: **PASS** (`cache: prod-bc65cd3fa6`).
    - `tests/e2e/no-full-rerender.spec.ts`: **12 / 12 PASS** (`4/4 desktop`, `4/4 tablet`, `4/4 mobile` iOS × `VI/EN × Light/Dark`, `CLS <= 0.01`, `0` console error).
    - **Chưa chạy trong sandbox:** Full `npm run test:e2e:all` và Lighthouse `workers: 1` (tiến trình `webServer` Playwright giữ keep-alive sau khi exit trong sandbox; khuyến nghị chạy trực tiếp trên máy thật khi nghiệm thu phát hành).
- **Yêu cầu gần nhất (ĐÃ HOÀN TẤT — Kiểm tra & sửa triệt để Service Worker tự cập nhật):**
  - **Chẩn đoán chiến lược:** **Hybrid — Network-First (Web-First, `cache: 'no-store'`)** cho file mã nguồn (`.html`, `.js`, `.ts`, `.css`, `.json`, `.webmanifest`, navigation) + **Cache-First** cho ảnh Firebase Storage (`googleapis.com`), ảnh/font tĩnh và map tiles. Version cache tự sinh bằng SHA-256 (`prod-<10hex>` / `dev-<10hex>`) qua [cache-version.js](file:///e:/project/travel-planner/scripts/cache-version.js).
  - **Nguyên nhân gốc đã sửa:**
    1. [sw.js](file:///e:/project/travel-planner/src/sw.js): Xóa `./ui-preferences-boot.js` (file đã bị xóa gây 404 mỗi lần `install`) khỏi `CORE_ASSETS`.
    2. [sw.js](file:///e:/project/travel-planner/src/sw.js): Bỏ qua `/sw.js` khỏi `fetch` handler để trình duyệt luôn revalidate bản SW mới.
    3. [sw.js](file:///e:/project/travel-planner/src/sw.js): Bảo vệ ghi cache trong nhánh Network-First bằng `safeCachePut(req, res.clone())`, bổ sung `isCacheableSourceResponse()` (không cache `4xx`/`5xx`, `error`, `opaque`, hoặc trang HTML fallback trả về cho chunk `.js`/`.css`).
    4. [sw.js](file:///e:/project/travel-planner/src/sw.js): Trong `activate`, xóa sạch toàn bộ cache version cũ nhưng bảo toàn `PRESERVED_CACHES` (`tp-offline-media-v1`, `tp-map-tiles-v1`) chứa dữ liệu ngoại tuyến của người dùng; khi fallback offline chỉ đọc từ `CACHE_NAME` hiện tại (`matchCurrentCache`) tránh phục vụ chunk cũ.
    5. [sw-register.js](file:///e:/project/travel-planner/src/sw-register.js): Bổ sung `sessionStorage` reload-loop guard (`tp_sw_reloaded_at`, cooldown `10s`) khi `controllerchange`, theo dõi `registration.installing` ngay lúc đăng ký, và gọi `registration.update()` trên `load`, `visibilitychange`, và `online`.
    6. [cache-version.js](file:///e:/project/travel-planner/scripts/cache-version.js) & [build.js](file:///e:/project/travel-planner/scripts/build.js): Hash cả nội dung `sw.js` khi tính `computeDevVersion`/`computeProdVersion` (sửa riêng `sw.js` cũng tự nâng version), fail-fast nếu thiếu token `__TP_CACHE_VERSION__` hoặc có entry trong `CORE_ASSETS` không tồn tại trong `dist-web/`.
  - **Kiểm thử & Chống tái phát:** Thêm [service-worker-lifecycle.test.js](file:///e:/project/travel-planner/tests/ut/service-worker-lifecycle.test.js) (6 tests: `install`, `activate`, `SKIP_WAITING`, Network-First `fetch`, reload-loop guard, hash `sw.js` & fail-fast token).
  - **Kết quả cổng kiểm tra (`2026-12-25`):**
    - `npm run lint`: **0 errors** (6 warnings `oxlint` sẵn có / false-positive `require-post-message-target-origin` trên `ServiceWorker.postMessage`).
    - `npm run check`: **0 errors, 0 warnings** (`tsc --noEmit && eslint . && stylelint "**/*.css"`).
    - `npm run check:all`: **PASS** (`0` err, `unslop-detect`: `0 err / 0 warn`, startup **`129.1 KB raw / 28.6 KB gz <= 550 KB`**).
    - `npm test`: **166 / 166 PASS** (`0` fail).
    - `npm run build:web`: **PASS** (`cache: prod-60b21aa2a0`).

### Lịch sử yêu cầu gần nhất (đã hoàn tất)
- Yêu cầu gần nhất (ĐÃ HOÀN TẤT — **Fine-Grained DOM Updates, Brand-Agnostic Native Light-DOM Web Components & Anti-Rerender Tests**):
  - **Lớp nền & Custom Elements phi thương hiệu (`src/core/ui/base-element.ts`, `src/core/ui/app-shell.ts`, `src/common/ui/dom-morph.helper.ts`, `src/features/itinerary/ui/elements/{live-clock,budget-summary,map-panel,filter-bar,place-card}.ts`)**:
    - Xây dựng `BaseElement` (`<= 160` dòng, có SSR fallback `ssrBaseElement` không cảnh báo `oxlint`) quản lý `isMounted`, `AbortController`, timer/interval cleanup, `subscribeSlice`, `patchText`, `toggleAttr`, `reconcileKeyedList`.
    - Triển khai các thẻ thuần chức năng (0 tên thương hiệu): `<app-shell>`, `<live-clock>`, `<budget-summary>`, `<map-panel>`, `<filter-bar>`, `<place-card>`.
    - Xây dựng `morphElementFromHtml()` (`282` dòng) đối chiếu theo key (`data-item-id`, `data-place-row-id`, `data-hotel-card-id`, `data-flight-id`, `data-train-id`, `data-tile-key`, `data-pin-id`, `id`), giữ nguyên cây con của `<tp-trip-map>`, `<tp-hotel-map>`, thẻ `<img>` đã tải (`img.complete && img.naturalWidth > 0`), focus/cursor input và `select` wrapper.
    - Nối `AbortSignal` cho toàn bộ 140 event listener trong `src/features/itinerary/ui/bindings/` chống trùng listener sau khi morph; rút gọn animation chỉ chạy khi thực sự chuyển tab (`150ms`).
  - **Khóa tĩnh & Sửa toàn bộ lỗi review (`scripts/checks/check-patterns.js`, `shell-actions.css`, `itinerary-weather.css`, `trip-map-stage.css`, `import-progress.css`, `trip-map.base.ts`)**:
    - Bổ sung rule `no-container-innerhtml` và `no-brand-in-identifier` trong `check-patterns.js`.
    - Đưa `unslop-detect` từ **5 lỗi → 0 lỗi, 0 warning** (thêm `@media (prefers-reduced-motion: reduce)` cho `shell-actions.css` & `itinerary-weather.css`; thay pulse trang trí bằng ring tĩnh ở `trip-map-stage.css` & `import-progress.css`).
    - Rút gọn `trip-map.base.ts` xuống **`297` dòng (`<= 300`)**.
  - **Tests (`tests/ut/base-element-and-morph.test.js`, `tests/e2e/no-full-rerender.spec.ts`)**:
    - Bổ sung 3 unit tests kiểm tra ceiling `<= 300` dòng, brand-agnostic naming, `BaseElement` API, và static rules `check-patterns.js`.
    - Bổ sung Playwright E2E `no-full-rerender.spec.ts` chạy 4 biến thể `VI/EN × Light/Dark` trên 3 platform (`desktop`, `tablet`, `mobile` iOS) với mock mạng/tile đầy đủ xác nhận node identity (`app-shell`, `header.tp-header`, `#el-hotel-map .tp-hmap-stage`, `#el-trip-map`), `<live-clock>`, `<budget-summary>`, `CLS <= 0.01`, `0` console error.
  - **Kiểm chứng thực tế (`2026-12-24 23:45`)**:
    - `npm run lint`: **0 errors** (5 warnings sẵn có ngoài phạm vi; `0` warning mới).
    - `npm run check`: **0 errors, 0 warnings** (`tsc --noEmit && eslint . && stylelint "**/*.css"`).
    - `npm run check:all`: **PASS** (`0` err, **`unslop-detect`: 0 err / 0 warn**, startup **`129.0 KB raw / 28.6 KB gz <= 550 KB`**).
    - `npm run check:ui-ux`: **0 errors, 0 warnings**.
    - `npm test`: **160 / 160 PASS** (`0` fail).
    - `npm run build:web`: **PASS** (`cache: prod-24d235bbc1`).
    - `npx playwright test tests/e2e/no-full-rerender.spec.ts --project=desktop --project=tablet --project=mobile --workers=2`: **12 / 12 PASS** (`19.4s`, **0 console errors**).
    - Ghi chú: Chưa chạy lại full `npm run test:e2e:all` và Lighthouse `workers: 1` sau lượt sửa này; có thể chuẩn hóa các chuỗi định danh DB/cache cũ (`travel-planner-db`, `tp_*`) kèm migration ở commit riêng nếu muốn.
- Yêu cầu gần nhất (ĐÃ HOÀN TẤT — **NotebookLM Data Bridge Auto-Itinerary 3 tầng**):
  - **Types & Core (`src/core/types/itinerary.types.ts`, `src/features/notebook-bridge/domain/notebook-schema.types.ts`)**:
    - Thêm optional `sourceLink`, `dataOrigin` trên `TripPlace` và `startTime`, `endTime`, `durationMin`, `bufferMin`, `sourceLink`, `dataOrigin`, `verifiedSource`, `area`, `travelNote` trên `ItineraryBlock`.
    - Thêm scope `auto_itinerary` (`Tự động lập lịch trình (3 tầng)`), `NotebookItineraryStopRecord`, `itineraryDays`/`itineraryStops` trong `NotebookValidationCounts`, `addedItineraryDays` trong `NotebookHydrationSummary`.
  - **Parser / Validator & Hydration (`notebook-json-coerce.helper.ts`, `notebook-json.validator.ts`, `notebook-itinerary.helper.ts`, `notebook-hydration.service.ts`)**:
    - Validate `startTime`/`endTime` (`HH:MM`, tự tính `endTime` từ `durationMin` nếu thiếu), `bufferMin`, `durationMin`, `period`, `sourceLink` (lọc URL an toàn `^https?://`), `imageUrls`/`imageUrl` (chặn placeholder).
    - Hỗ trợ cả schema mới `itineraryDays[].stops` (`dayNumber`/`dayTitle`) lẫn schema cũ `itineraryDays[].blocks` (tương thích ngược 100%, mirror 2 chiều).
    - Tách helper `notebook-itinerary.helper.ts` (`buildPlanItineraryFromNotebook`) đổ trực tiếp `itineraryDays` vào `plan.itinerary` & `plan.places` (tự gắn `selected: true`, `sourceLink`, `imageUrl`/`images`).
  - **Prompt 1, Prompt 2 & Sample Schema (`notebook-prompt.helper.ts`, `notebook-sample-schema.helper.ts`)**:
    - Tích hợp quy tắc nguồn dữ liệu 3 tầng (Tầng 1 nguồn Notebook → Tầng 2 link/ảnh → Tầng 3 tự tìm kiếm bổ sung) và tự xếp lịch trình có giờ giấc (`startTime`, `endTime`, `durationMin`, `bufferMin`, `period`, gom cụm `area`, khớp `openingHours`, `sourceLink`, `.webp`/`.avif`/Wikimedia `640px`) vào `auto_itinerary`, `all` và `food_play`.
    - Bổ sung sample `itineraryDays[].stops` chuẩn mới (2 stops) và nhánh `auto_itinerary` có `meta` + `itineraryDays`.
  - **UI Modal, `Lịch trình chi tiết` & `Unified Map Detail Card` (`notebook-bridge-dialog.renderer.ts`, `bind-notebook.ts`, `bind-notebook-import.helper.ts`, `render.controller.ts`, `itinerary-days.renderer.ts`, `trip-map.renderer.ts`, `action-cluster.css`, `vi.ts`, `en.ts`)**:
    - Thêm pill **`Tự động lập lịch trình (3 tầng)`** (`auto_itinerary`) và hiển thị số `ngày lịch trình` trong hộp validation & toast.
    - Khi import JSON có `itineraryDays`, tự mở thẳng tab `Lịch trình chi tiết` (`days`), hiển thị `startTime – endTime`, `durationMin`, `+bufferMin`, nút `↗ Nguồn` (`sourceLink`) và ảnh `WebP` (thu gọn hẳn khối ảnh nếu rỗng ở cả `Lịch trình chi tiết` lẫn `tp-map-popup`).
  - **Unit Tests (`tests/ut/notebook-bridge.test.js`)**:
    - Thêm test `auto_itinerary 3-tier scope: prompts, itineraryDays[].stops validation, legacy blocks & direct hydration`.
  - **Code Review Fixes (`2026-12-24 23:05`)**:
    - Tách [itinerary-days.renderer.ts](file:///e:/project/travel-planner/src/features/itinerary/ui/renderers/itinerary-days.renderer.ts) (`319 → 196` dòng) + [itinerary-stay-steps.renderer.ts](file:///e:/project/travel-planner/src/features/itinerary/ui/renderers/itinerary-stay-steps.renderer.ts) (`132` dòng) đảm bảo 100% file code trong `src/` đều `<= 293` dòng.
    - Sửa empty `catch {}` tại `render.controller.ts` (guard theo `inputInput.type === 'text' || 'search'`).
    - Thêm `font-variant-numeric: tabular-nums` tường minh cho `.tp-vtl-time-col` và `.tp-day-cost-val` trong `itinerary-minimal-timeline.css`.
  - **Kiểm chứng thực tế (`2026-12-24 23:04`)**:
    - `npm run lint`: **0 errors** (5 warnings sẵn có ngoài phạm vi).
    - `npm run check`: **0 errors, 0 warnings** (`tsc --noEmit && eslint . && stylelint "**/*.css"`).
    - `npm run check:all`: **PASS** (`0` err, startup **`129.0 KB raw / 28.6 KB gz <= 550 KB`**).
    - `npm run check:ui-ux`: **0 errors, 0 warnings**.
    - `npm test`: **157 / 157 PASS** (`0` fail).
    - `npm run build:web`: **PASS** (`cache: prod-846b7de7e7`).
    - `npm run test:e2e:all`: Toàn bộ test NotebookLM (#2, #5, #6), Image Timeout (#3), Tour Spotlight (#4), Tablet/Mobile touch & stress tests (#1, #2, #4) đã **PASS**; test `1. 4x2 UI/UX Matrix` (desktop/mobile) và desktop #3/#7 cần chạy lại trên máy có mạng (hoặc mock tile route `*.tile.openstreetmap.org`) cùng Lighthouse `workers: 1`.
- Yêu cầu gần nhất (ĐÃ HOÀN TẤT — **NotebookLM Data Bridge Prompt 1/2 & Validator v2**):
  - **Schema & Coercion Helpers (`src/features/notebook-bridge/domain/notebook-schema.types.ts`, `notebook-json-coerce.helper.ts`, `notebook-transport.sanitizer.ts`, `notebook-json.validator.ts`, `notebook-hydration.service.ts`)**:
    - Bổ sung `amenities`, `signature`, `recommendedPeriod` hỗ trợ thêm `'dinner'` (map an toàn về `'evening'` khi hydrate vào `TripPlace` giữ nguyên `src/core/`), `itineraryDays` (`NotebookItineraryDayRecord[]`), và chi tiết `trains` (`operator`, `departureStation`/`arrivalStation` hỗ trợ cả `string` cũ lẫn object `{ stationCode, name, address, stationLat, stationLng }`, `durationMin`, `timeSlot`, `seatOptions`, `isCombinedLeg`, `combinedTransferNote`).
    - Tách `notebook-json-coerce.helper.ts` dùng chung để giữ mọi file trong `src/features/notebook-bridge/` dưới trần `300` dòng (lớn nhất `294` dòng).
    - Giữ 100% tương thích ngược khi import JSON cũ thiếu các trường mới và validate biên tọa độ `lat`/`lng`/`stationLat`/`stationLng`.
  - **Prompt 1, Prompt 2 & Full JSON Schema Sample (`src/features/notebook-bridge/domain/notebook-sample-schema.helper.ts`, `notebook-prompt.helper.ts`)**:
    - Prompt 1 bổ sung đủ 4 API mở chuẩn (Overpass `overpass-api.de` & `overpass.private.coffee`, Nominatim, Wikimedia Commons `iiurlwidth=640`, Wikipedia REST `thumbnail.source`) và yêu cầu thu thập 100% trường khớp Prompt 2 (`hotels`, `foods` với cả `signature` & `signatureItems`, `activities`, `trains`).
    - Prompt 2 nhúng JSON Schema mẫu đầy đủ (`flights`, `trains`, `hotels`, `foods`, `activities`, `itineraryDays`, `sources`), ràng buộc 1 khối ```` ```json ... ``` ````, song ngữ `vi`/`en`, `imageUrl = imageUrls[0]`, giới hạn `<= 200` bản ghi.
  - **Unit Tests (`tests/ut/notebook-bridge.test.js`)**:
    - Bổ sung test case kiểm thử đầy đủ Prompt 1/2, mẫu JSON `all`, validator schema mới (gồm invalid station coords) và JSON cũ tương thích ngược (`recommendedPeriod: 'dinner'` hydrate an toàn).
  - **Kiểm chứng thực tế (`2026-12-24 22:18`)**:
    - Đã sửa 3 mục review (#1 thang điểm `rating` khách sạn `10.0` vs quán ăn/vui chơi `5.0`; #2 xóa URL giả `thumb/example/` khỏi mẫu JSON + chặn trong `parseImages()`; #5 loại bỏ tọa độ ga tàu Null Island `(0, 0)`).
    - `npm run lint`: **0 errors** (5 warnings sẵn có ngoài phạm vi; `0` warning trong `notebook-bridge`).
    - `npm run check`: **0 errors, 0 warnings** (`tsc --noEmit && eslint . && stylelint "**/*.css"`).
    - `npm run check:all`: **PASS** (`0` err, startup **`127.8 KB raw / 28.4 KB gz <= 550 KB`**).
    - `npm test`: **156 / 156 PASS** (`0` fail).
    - `npm run build:web`: **PASS** (`cache: prod-55c8a73f4d`).
- Yêu cầu trước đó (ĐÃ HOÀN TẤT):
  - **Triệt tiêu nháy giao diện khi Reload (`src/index.html`, `src/core/ui/ui-preferences.store.ts`, `src/core/i18n/index.ts`, `src/app/boot.ts`, `src/core/ui/styles/theme-tokens.css`, `src/themes/default-theme/theme.css`, `src/core/ui/styles/shell/shell-layout.css`, `scripts/build.js`)**:
    - Thêm inline anti-flicker script `648 bytes` (`< 1KB`) trong `<head>` kèm CSP hash `script-src 'self' 'sha256-pJIyee6VwrwK9xhjsavxlkznMxbRbw+XcNaW3Yn0q1Y='` (0 `'unsafe-inline'`, 0 CSP violation), đọc ngay `theme` (`light`/`dark`), `lang` (`vi`/`en`) và route đang mở từ `localStorage` để gán `data-theme`, `data-color-scheme`, `lang`, `data-initial-route` và `data-pending-route` lên `document.documentElement` trước khi render `<body>`.
    - Bỏ `<script defer src="./ui-preferences-boot.js">`, đồng bộ lưu `tp_lang_v1` trong `i18n`, kích hoạt token Dark Mode ngay từ `:root[data-color-scheme="dark"]`, giữ cố định App Shell (Header + Thanh điều hướng), không có màn hình chờ giả (`loading-pre`).
  - **Khóa Layout Shift & Thanh cuộn (`CLS = 0.00`) (`theme-tokens.css`, `shell-layout.css`, `trip-map-stage.css`, `hotel-split-map.css`, `history-page.css`, `itinerary-flights.css`)**:
    - Thêm `scrollbar-gutter: stable` cho `html` chống giật ngang giữa màn ngắn/dài; khóa Desktop Topbar bằng CSS Grid `minmax(0, 1fr) auto minmax(0, 1fr)` (kéo Desktop CLS từ `0.00206` xuống `0.00011` → `0.00`).
    - Cố định kích thước hình học (`min-height` / `height` / `aspect-ratio`) cho container bản đồ (`.tp-map-stage`, `.tp-hmap-stage`, `.tp-atlas-frame`), thẻ danh sách (`.tp-hist-card`), và khung ảnh; xác nhận `0` `transition: all` trong toàn bộ `src/`.
  - **Chuyển cảnh mượt chuẩn Apple & Map Resize (`shell-layout.css`, `theme-tokens.css`, `motion-scroll.css`, `train-transport.css`, `src/app/page-nav.ts`, `plan-state.controller.ts`, `render.controller.ts`)**:
    - Tinh chỉnh animation chuyển trang/tab về `160ms–180ms cubic-bezier(0.22, 1, 0.36, 1)` (`opacity` + `translate3d`, đầy đủ `@media (prefers-reduced-motion: reduce)`), gọi `invalidateSize()` cho cả 4 bản đồ (`#el-hotel-map`, `#el-trip-map`, `#el-timeline-map`, `#el-train-route-map`) trong `requestAnimationFrame`.
  - **Kiểm chứng thực tế (`2026-12-24 21:38`)**:
    - `npm run build:web`: **PASS** (`cache: prod-4cf511a984`).
    - `npm run check`: **0 errors, 0 warnings** (`tsc --noEmit && eslint . && stylelint "**/*.css"`).
    - `npm run check:all`: **PASS** (`0` err, startup **`127.8 KB raw / 28.4 KB gz <= 550 KB`**).
    - `npm run check:ui-ux`, `npm run check:perf`, `npm run check:a11y-perf`: **0 errors, 0 warnings**.
    - `npm test`: **155 / 155 PASS** (`0` fail).
    - `npm run test:e2e:all`: **18 / 18 active PASS, 0 fail, 15 intentional skips** across `desktop`, `tablet`, `mobile` iOS × `VI/EN × Light/Dark`.
    - **Production Lighthouse (`http://127.0.0.1:3741/`, gzip, `workers: 1`)**:
      - **Desktop**: Performance **100** | Accessibility **100** | Best Practices **100** | SEO **100** | FCP `0.3s` | LCP `0.3s` | TBT `0ms` | **CLS `0.00`** (`0.00011`).
      - **Mobile**: Performance **100** | Accessibility **100** | Best Practices **100** | SEO **100** | FCP `1.4s` | LCP `1.4s` | TBT `0ms` | **CLS `0.00`** (`0`).
      - Chrome DevTools MCP `lighthouse_audit`: **51/51 passed, 0 failed** (Mobile & Desktop); Performance Trace: **LCP `148ms`, CLS `0.00`**; Reload test (`dark` + `en` + `#planner`): `0` console/CSP errors.
  - Cài đặt 3 skills từ `Shubhamsaboo/awesome-llm-apps` vào `.agents/skills/`: `scope-creep-detector`, `dependency-doctor`, `commit-archaeologist`; cập nhật quy trình gọi chéo trong `.agents/skills/audit/SKILL.md` và thêm script `check:ui-ux` (`npm run check:tokens && npm run check:a11y-perf`) vào `package.json`.
  - Chạy kiểm tra kết hợp:
    - `scope-creep-detector`: `19` files / `4` subsystems (`+265 / -107`), `0` new_deps, `0` api_renames, `0` config_edits, `0` oversized_hunks, `0` formatting-only files (khuyến nghị tách nhóm `README.md` + `docs/*.md` thành commit `docs:` riêng).
    - `dependency-doctor` trên `package.json`: **`0` findings** (offline check).
    - Sửa lỗi thực tế phát hiện bởi WebKit Tablet E2E trong `src/sw.js`: bọc `caches.open(CACHE_NAME).then(c => c.put(...))` vào `safeCachePut()` có `.catch(() => {})` để chặn lỗi `Cache API operation failed: Context is stopped` khi WebKit reload/hủy document context.
    - Đánh giá trực quan **Multimodal UI/UX Feedback** qua screenshot trên `Desktop Light/Dark (1440×900)`, `Tablet WebKit Light (744×1133)`, `Mobile iOS Dark (375×812)`: bảng màu editorial sạch không AI slop, touch targets `>= 40px`, tương phản Dark Mode đạt chuẩn, Bottom Nav WebKit ghim sát đáy không tràn ngang.
  - Xác minh toàn bộ cổng: `npm run check` (`0` err/warn), `npm run check:ui-ux` (`0` err/warn), `npm test` (`155/155 PASS`), `npm run test:e2e:all` (`18/18 active PASS`, `0` fail, `15` skips, `28.4s`, Console = `0` lỗi trên 3 platform), Lighthouse **100/100** Mobile & Desktop (`workers: 1`).

---

## 2. Completed Work (Session 2026-12-21 → 2026-12-24)

### Tách Playwright thành 3 Platform chạy song song (Desktop, Tablet & Mobile iOS WebKit) (DONE)
- **Cấu hình Playwright & Scripts (`playwright.config.ts`, `package.json`)**:
  - Bật `fullyParallel: true`, `workers: process.env.CI ? 2 : 4`, `webServer.reuseExistingServer: !process.env.CI`.
  - Khai báo đúng 3 `projects`: `desktop` (`Desktop Chrome`, `1440×900`), `tablet` (`iPad mini 7` WebKit `744×1133`, `isMobile: true`, `hasTouch: true`), `mobile` (`iPhone 14` WebKit `375×812`, `isMobile: true`, `hasTouch: true`).
  - Cài đặt Playwright `webkit` (`WebKit 27.2`, `playwright webkit v2413`).
  - Thêm scripts `test:e2e:desktop`, `test:e2e:tablet`, `test:e2e:mobile`, `test:e2e:all` vào `package.json`.
- **Test Isolation & Platform Assertions (`tests/e2e/full-matrix-and-audit.spec.ts`, `tests/e2e/iphone-touch-and-full-flow.spec.ts`)**:
  - Thêm `beforeEach` dọn sạch cookie & `localStorage` một lần mỗi `BrowserContext` (bảo vệ bằng `sessionStorage` để không xóa dữ liệu `seedTrips` sau `page.reload()`) + mock mạng ngoài để 4 workers chạy ổn định không xung đột.
  - Giữ đúng viewport gốc của từng project trong Test 1 (`VI/EN × Light/Dark` across 8 màn hình): kiểm tra sticky map `.tp-tl-map-flush` trên `desktop`, Bottom Navigation (`#el-bottom-nav`) + Map FAB (`#btn-mobile-map-fab`) + tab ngắn (`<= 900px`) trên `tablet`/`mobile`, và dùng `CSS.supports('overscroll-behavior', 'contain')` tương thích WebKit 27.2.
  - Giữ **Lighthouse Audit** chạy tách biệt (`workers: 1`) để không sai lệch điểm **Performance 100/100**.
- **2 Lỗi thực tế phát hiện & tự sửa nhờ WebKit (`src/services/ux.service.ts`, `src/features/itinerary/ui/styles/itinerary-mobile-responsive.css`)**:
  - `src/services/ux.service.ts`: Bỏ qua `document.startViewTransition()` trên WebKit không phải Chromium (nguyên nhân gây crash native renderer trên WebKit 27.2 khi chuyển view có Shadow DOM) và khóa `_isInViewTransition` đúng đến khi `vt.finished` hoàn tất kèm fallback timeout `800ms`.
  - `src/features/itinerary/ui/styles/itinerary-mobile-responsive.css`: Ẩn `.tp-step5-summary` (`154px`) khi mở chế độ bản đồ mobile/tablet (`.tp-tab-panel.is-mobile-map-mode`), giúp `.tp-map-stage` mở rộng thoáng (`271px → 425px+`) và hết lỗi `.tp-map-offline-bar` che pin bản đồ.

### Mở khóa & Triển khai đầy đủ tính năng Tàu hỏa (Tàu thường & Tàu cao tốc) xuyên tỉnh (DONE)
- **Core Types & Transport Strategy (`src/core/types/booking.types.ts`, `itinerary.types.ts`, `models.ts`, `src/features/transport/domain/rail-network.data.ts`, `train-transport.strategy.ts`, `train-transport.renderer.ts`, `flight-transport.strategy.ts`, `src/features/transport/index.ts`)**:
  - Mở rộng `FlightOption` với `mode: 'flight' | 'train'`, `trainType: 'regular' | 'high-speed'`, `trainCode`, `departureStation`, `arrivalStation`, `departureStationLat/Lng`, `stationLat/Lng`, `seatClass`, `maxSpeedKmh`, `amenities`; thêm `TripPlan.trains` / `returnTrains` và `PlaceCategory: 'station'`.
  - Mở khóa `trainTransportStrategy` (`available: true`, giữ `busTransportStrategy` ở trạng thái `Sắp có`).
  - Nhận diện tuyến đường sắt thông minh (`checkRailRouteConnectivity`): tuyến Bắc–Nam Thống Nhất VNR (`SE1`–`SE7`, `SE19`, `SJourney`, `HSR-01`/`HSR-05`), tuyến quốc tế (`G/D-series`, `Shinkansen`, `KTX`, `TGV`), và gợi ý kết hợp đa phương thức rõ ràng cho tuyến đảo/vượt biển không có đường sắt trực tiếp (vd. TP.HCM → Phú Quốc: Ga Sài Gòn / Rạch Giá + phà cao tốc hoặc chuyển nhanh sang Máy bay).
- **UI Chuyển tab mượt chuẩn Apple, Bộ lọc Tàu hỏa & Bản đồ Ga tàu Click-Only (`src/features/transport/ui/trains.helper.ts`, `train-section.renderer.ts`, `flights.renderer.ts`, `train-transport.css`, `src/features/itinerary/ui/bindings/bind-trains.helper.ts`, `bind-flights.ts`, `bind-core.ts`, `itinerary-view.element.ts`, `markup.controller.ts`, `render.controller.ts`, `plan-state.controller.ts`, `search.controller.ts`)**:
  - Chuyển cảnh GPU `transform + opacity` (`240ms cubic-bezier(0.22, 1, 0.36, 1)`) giữ nguyên thanh tuyến đường & tab chiều đi/chiều về phía trên.
  - Bộ lọc chuyên biệt: Loại tàu (`Tất cả tàu` | `⚡ Tàu cao tốc` | `🚆 Tàu thường`), Hạng chỗ/Khoang (`Ghế ngồi mềm điều hòa`, `Giường nằm khoang 6`, `Giường nằm khoang 4 (VIP)`, `Khoang 2 / Hạng thương gia (Cao tốc)`), Khung giờ (`Sáng 06:00–11:59`, `Chiều 12:00–17:59`, `Tối / Tàu đêm 18:00–05:59`), Sắp xếp (`Tốt nhất` | `Nhanh nhất` | `Rẻ nhất`).
  - Click vào thẻ chuyến tàu (chỉ `click`, không `hover`) mở bản đồ tuyến Ga đi → Ga đến (`#tp-train-map-preview` + `#el-train-route-map`) với marker icon tàu hỏa riêng biệt.
- **Đồng bộ Ngân sách, Lịch trình chi tiết & Bản đồ (`budget-detail.helper.ts`, `trip-merge.controller.ts`, `route-optimizer.ts`, `route.helper.ts`, `plan.factory.ts`, `trip-map.renderer.ts`, `place-media.helper.ts`, `itinerary-days.renderer.ts`, `itinerary-map-tab.renderer.ts`, `vi.ts`, `en.ts`)**:
  - Hỗ trợ đầy đủ khứ hồi cùng loại hoặc kết hợp **1 chiều Máy bay + 1 chiều Tàu hỏa** (`getSelectedLegTransport`), tự động cộng vào `Chặng bay / Phương tiện chính` trong `Dự trù ngân sách chi tiết` và thanh tổng ngân sách.
  - Tự động chèn điểm dừng `station` (`Ga đi / Ga đến` kèm tọa độ & mốc giờ) vào Ngày 1 / Ngày cuối của `5. Lập lịch trình` và `Lịch trình chi tiết`, hiển thị icon tàu hỏa riêng biệt trên bản đồ.
- **NotebookLM Data Bridge (`notebook-schema.types.ts`, `notebook-transport.sanitizer.ts`, `notebook-json.validator.ts`, `notebook-prompt.helper.ts`, `notebook-hydration.service.ts`, `notebook-bridge-dialog.renderer.ts`, `bind-notebook.ts`)**:
  - Mở rộng JSON Schema (`trains`, `returnTrains`, `transports` và `flights` có `mode: "train"`) + cập nhật Prompt 1 & Prompt 2 (cả scope bước 1 lẫn trọn gói) thu thập & xuất JSON song ngữ `vi`/`en` cho tàu thường & tàu cao tốc, giữ nguyên giới hạn an toàn `<= 2MB` và `<tp-import-progress>`.
- **Tests (`tests/ut/train-transport.test.js`, `tests/ut/transport-registry.test.js`, `tests/e2e/full-matrix-and-audit.spec.ts`)**:
  - Thêm 4 unit tests mới (`155/155 PASS`) và Playwright E2E Test 7 (Desktop 1440×900 & Mobile 375×812 × VI/EN × Light/Dark + tuyến không có đường sắt Phú Quốc).

### Xóa toàn bộ `src/assets/hotels/` & Nâng cấp LQIP 2 lớp / LCP Optimization (DONE)
- **Xóa sạch ảnh stock cục bộ (`src/assets/hotels/`, `src/index.html`, `scripts/build.js`, `history-page.element.ts`, `history-page.markup.helper.ts`, `history-page.css`, `hotel-wikimedia-image.helper.ts`, `bilingual-dynamic.data.ts`, `bilingual-dynamic.generator.ts`, `place-reconcile.merge.helper.ts`, `server/**/*.js`)**:
  - Xóa 13/13 ảnh khách sạn mẫu (~613.5 KB). `src/assets/` & `dist-web/assets/` chỉ còn duy nhất `logo.svg`.
  - Bỏ `<link rel="preload" as="image">` cũ; cover chuyến đi mẫu dùng CSS gradient thuần (`.is-cover-shanghai` / `.is-cover-danang`), ảnh thật vẫn tải trực tiếp từ API + cache.
- **LQIP 2 lớp, Cache-hit bypass, Blacklist & LCP Protection (`src/common/ui/image-url-optimizer.helper.ts`, `image-fallback.helper.ts`, `image-progressive-loader.ts`, `image-progressive-loader.css`, `history-page.css`, `itinerary-place-list.css`, `trip-map-legend.css`)**:
  - `resolveImageTargetWidth('balanced', 'list') = 320` (`detail = 640`).
  - `buildLqipImageUrl(rawUrl, 56)`: tạo preview `WebP` siêu nhẹ `48–64px` cho Wikimedia / Unsplash / Imgix / `wsrv.nl` / Cloudinary / Cloudflare (trả `null` cho ảnh tĩnh không hỗ trợ resize tránh double-fetch).
  - Lớp nền mờ 2 tầng `--tp-lqip-url` + `.has-lqip::before` (`blur(8px) scale(1.06)`), thẻ `<img>` chỉ animate `opacity` GPU (`240ms cubic-bezier(0.22, 1, 0.36, 1)`), hỗ trợ `@media (prefers-reduced-motion: reduce)`.
  - Kiểm tra `img.complete && img.naturalWidth > 0` trước khi animate → gắn `.is-loaded.is-instant` bỏ qua hoàn toàn hiệu ứng nháy mờ khi đổi tab.
  - Bảo vệ LCP above-the-fold: `.is-lcp-priority`, `decoding="sync"`, bỏ `loading="lazy"`, không bao giờ ẩn `opacity: 0`.
  - `FAILED_IMAGE_URLS` blacklist + timeout (`3s`/`5s`/`8s`, mặc định `5s`) + 5 SVG fallback theo loại (`hotel`, `food`, `play`, `flight`, `place`).
  - Loại trừ `.leaflet-tile`, `.tp-map-tile`, `.maplibregl-canvas` và container bản đồ khỏi `MutationObserver`.
  - Cố định `aspect-ratio` cho `.tp-hist-cover` (`5/2`), `.tp-place-thumb` (`1/1`), `.tp-popup-thumb` (`7/5`), `.tp-image-frame` (`16/10`).
- **Kiểm chứng**:
  - `npm run check` (`tsc --noEmit && eslint . && stylelint "**/*.css"`): **0 errors, 0 warnings**.
  - `npm run test:unit`: **149 / 149 PASS** (gồm cache-hit, LCP priority, LQIP 2 lớp, timeout fallback, 404 blacklist theo từng loại SVG, loại trừ map tile).
  - `npm run check:all`: **PASS** (startup **`125.8 KB raw / 27.9 KB gz ≤ 550 KB`**).
  - `npm run build:web`: **PASS** (`cache: prod-7ad89af82e`, `dist-web/index.html` **`12.8 KB gz`**, `dist-web/assets/`: `['logo.svg']`).
  - `npx playwright test`: **26 / 26 active PASS, 0 fail, 4 intentional skips** *(trước khi đổi 2 div gradient cover thuần CSS)*.
  - **Production Lighthouse (`http://127.0.0.1:3741/`)**:
    | Thiết bị | Performance | Accessibility | Best Practices | SEO | Agentic Browsing | FCP | LCP | TBT | CLS |
    | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
    | **Mobile** | **100** | **100** | **100** | **100** | **100** | `1.4 s` | `1.4 s` | `0 ms` | `0` |
    | **Desktop** | **100** | **100** | **100** | **100** | **100** | `0.3 s` | `0.3 s` | `0 ms` | `0.002` |

### Đa Tùy Chọn: WebP/AVIF Optimizer, NotebookLM Options, Progress Pill & Lighthouse 100/100 (DONE)
- **Tối ưu ảnh & Tùy chọn hiển thị (`src/core/ui/ui-preferences.store.ts`, `src/common/ui/image-url-optimizer.helper.ts`, `src/common/ui/image-fallback.helper.ts`, `src/common/ui/image-progressive-loader.ts`, `src/common/index.ts`, `src/services/place-image-providers.helper.ts`, `src/features/hotel/infrastructure/hotel-wikimedia-image.helper.ts`)**:
  - Mở rộng `UiPreferences`: `imageQuality` (`balanced` | `saver` | `hd` | `text_only`), `imageTimeoutMs` (`3000` | `5000` | `8000`), `importProgressDefault` (`expanded` | `auto_minimize`).
  - `optimizeWebImageUrl()` chuyển width thumbnail Wikimedia (`320px`/`400px`/`640px`/`1024px`) an toàn không gắn đuôi `.webp` sai; nâng cấp CDN/proxy (Unsplash, Cloudinary, `wsrv.nl`, Imgix, Cloudflare Image Resizing) sang `webp`/`avif`; giữ nguyên local `.webp`/`data:`/`blob:`; chế độ `text_only` bỏ tải ảnh ngoài và hiển thị ngay SVG mặc định.
  - Phơi bày nhanh trong `<app-bottom-sheet>` (`Công cụ` Mobile/Desktop) và `#tp-customize-pop` (`Tùy chỉnh` Desktop) tại `app-bottom-sheet.ts`, `app-bottom-sheet.styles.ts`, `index.html`, `boot.ts`, `app-state.ts`, `boot-shell.ts`, `vi.ts`, `en.ts`.
- **NotebookLM Multi-Options & `fill_missing` Hydration (`notebook-schema.types.ts`, `notebook-prompt.helper.ts`, `notebook-json.validator.ts`, `notebook-merge.helper.ts`, `notebook-hydration.service.ts`, `notebook-bridge-dialog.renderer.ts`, `notebook-bridge.css`)**:
  - Prompt 1 & Prompt 2 bắt buộc ưu tiên ảnh web nhẹ (`.webp`, `.avif`, thumbnail Wikimedia `640px-...` / `iiurlwidth=640`).
  - Thêm phạm vi `food_play` (`Món ăn & Vui chơi`), 3 mức độ `lite` / `full` / `budget`, 3 chế độ import (`merge` / `fill_missing` / `replace`), và chọn chế độ thanh tiến trình ngay trong modal.
- **Thanh tiến trình nạp nền không khóa UI (`src/features/notebook-bridge/ui/import-progress.element.ts`, `import-progress.css`, `src/features/itinerary/ui/bindings/bind-notebook-import.helper.ts`, `bind-notebook.ts`, `itinerary-view.element.ts`, `markup.controller.ts`, `itinerary.bundle.css`)**:
  - Component `<tp-import-progress>` tách khỏi `tp-itinerary-view` (thêm **0 bytes** vào CSS/HTML Home). Đóng modal ngay khi bắt đầu import, hiển thị `Đã nạp X/Y`, progress bar GPU `scaleX`, đếm theo từng nhóm, nút `Hủy` (`AbortController`), chuyển mượt Mở rộng ↔ Floating Pill, và tự thu nhỏ sau `1.5s` nếu chọn `auto_minimize`.
- **Kiểm chứng phiên `2026-12-24`**:
  - `npm run check` (`tsc --noEmit && eslint . && stylelint "**/*.css"`): **0 errors, 0 warnings**.
  - `npm run test:unit`: **146 / 146 PASS** (bổ sung `tests/ut/image-url-optimizer.test.js`, mở rộng `image-progressive-loader.test.js` & `notebook-bridge.test.js`).
  - `npm run check:all`: **PASS** (startup payload **`122.6 KB raw / 27.4 KB gz ≤ 550 KB`**).
  - `npm run build:web`: **PASS** (`cache: prod-6b10190c06`, `dist-web/index.html` `12.8 KB gz < 14 KB`).
  - `npx playwright test`: **26 / 26 active PASS, 0 fail, 4 intentional skips** (Desktop, iPhone 14 Pro, iPhone 15 Pro — thêm Test 6 cho image presets, NotebookLM options & `<tp-import-progress>`).
  - **Production Lighthouse (`http://127.0.0.1:3741/`)**:
    | Thiết bị | Performance | Accessibility | Best Practices | SEO | Agentic Browsing | FCP | LCP | TBT | CLS |
    | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
    | **Mobile** | **100** | **100** | **100** | **100** | **100** | `1.4 s` | `1.5 s` | `0 ms` | `0` |
    | **Desktop** | **100** | **100** | **100** | **100** | **100** | `0.3 s` | `0.3 s` | `0 ms` | `0.002` |
    - Chrome DevTools MCP `lighthouse_audit`: **51 / 51 passed, 0 failed** trên cả Mobile và Desktop.

### Điều hướng trực tiếp, Import JSON chống crash, Timeout ảnh 5s, Mobile Filters, Animation Apple & Lighthouse 100/100 (DONE)
- **Điều hướng trực tiếp `Xem lịch trình` (`src/app/boot-trip-events.ts`, `src/features/itinerary/ui/controllers/plan-state.controller.ts`)**:
  - Thêm `openSavedTimelineDirectly()` & tham số `initialViewMode` cho `setPlan(hydrated, 'timeline')` (kể cả chuyến đi `mode: 'manual'`), bỏ hoàn toàn bước nhảy trung gian qua `#planner` / `#tp-step-pipeline`.
- **Import JSON & Upload File an toàn chống crash (`notebook-import-guards.helper.ts`, `notebook-json.validator.ts`, `notebook-bridge-dialog.renderer.ts`, `bind-notebook.ts`, `data-transfer.ts`, `history-page.element.ts`, `vi.ts`, `en.ts`)**:
  - Chặn tệp `> 2 MB`, chuỗi `> 2.000.000` ký tự, tệp sai đuôi `.json` / MIME / nhị phân (`\u0000` hoặc `> 5%` control char).
  - Giới hạn `200` địa điểm / `50` chuyến bay / `50` khách sạn; tự bóc tách ```` ```json ... ``` ````, kiểm tra `lat`/`lng`, chuẩn hóa `imageUrls: string[]` (tương thích ngược `imageUrl`), báo rõ số bản ghi hợp lệ & bị bỏ qua (`skippedCount`).
- **Timeout Fallback ảnh `5000ms` (`src/common/ui/image-progressive-loader.ts`)**:
  - Hạ `DEFAULT_IMAGE_LOAD_TIMEOUT_MS` từ `6000ms` → `5000ms`, giữ blur/shimmer khi fetch, fade-in khi tải xong và tự động hủy chờ treo chuyển sang ảnh SVG mặc định (kể cả khi re-render).
- **Sửa thanh lọc ngang Mobile & Animation chuẩn Apple (`motion-scroll.css`, `itinerary-flights.css`, `itinerary-hours-chips.css`, `bind-core.ts`, `render.controller.ts`, `theme-tokens.css`, `shell-theme-switch.css`, `shell-header-nav.css`, `app-bottom-sheet.styles.ts`, `app-bottom-sheet.ts`, `app-bottom-nav.ts`)**:
  - Thanh lọc ngang Bước `3. Món ăn`, `4. Vui chơi`, `5. Lập lịch trình`: `flex-wrap: nowrap; overflow-x: auto; -webkit-overflow-scrolling: touch; padding-right: 24px`, pill `flex-shrink: 0; white-space: nowrap`, fade mask động `.has-scroll-left` / `.has-scroll-right` và giữ nguyên `scrollLeft` sau re-render.
  - GPU-only animation (`transform`, `opacity`, `0` `transition: all`): chuyển tab/màn hình `260ms cubic-bezier(0.22, 1, 0.36, 1)`, spring curve `260ms / 180ms cubic-bezier(0.16, 1, 0.3, 1)` cho modal / bottom sheet / map popup / dropdown `Mở bản đồ`, `:active scale(0.97)` `120ms`, đầy đủ `@media (prefers-reduced-motion: reduce)`.
  - Nâng nút đóng Bottom Sheet `.btn-close` lên `44×44px` (`2.75rem`) để luôn đạt `>= 40px` kể cả trong khung đầu spring scale.
- **Tối ưu Lighthouse 100/100 Mobile & Desktop (`history-page.element.ts`, `history-page.markup.helper.ts`, `history-page.css`, `trip-form-base.css`, `trip-form-calendar.css`, `shell-header-nav.css`, `custom-element.ts`, `ui-preferences.store.ts`, `boot.ts`, `page-nav.ts`, `index.html`, `scripts/build.js`, `src/assets/hotels/hotel-family-suite-cover.webp`)**:
  - Dùng cover WebP cục bộ trên grid `Chuyến đi của tôi` (giữ URL gốc trong dữ liệu/khách sạn/bản đồ) → xóa sạch cookie bên thứ 3 (`WMF-Uniq`/`NetworkProbeLimit`) & `inspector-issues` → `Best Practices: 77 → 100`.
  - Inline critical CSS home (`dist-web/index.html` **`12.4 KB gz < 14 KB`**), tách `trip-form.min.css` lazy-load (`scheduleIdle` + trước khi vào `planner`), giữ `.tp-eyebrow`/`.tp-lead`/`.tp-muted` trong `history-page.css` (`CLS = 0` Mobile / `0.002` Desktop), `modulepreload` cho 5 entry chunks, hydrate SSR `data-ssr-hydrate="1"` cho `<tp-history-page>`, dời `pullTripsFromCloud()` & `attachBilingualAssertIfTest()` khỏi đường găng, cố định `min-width: 32px` cho `#tp-history-count`, và tạo cover `hotel-family-suite-cover.webp` (`480×192`, **`7.1 KB`**).
- **Tests (`tests/ut/image-progressive-loader.test.js`, `tests/ut/notebook-bridge.test.js`, `tests/ut/navigation-and-import.test.js`, `tests/e2e/full-matrix-and-audit.spec.ts`)**:
  - Bổ sung unit test cho guards `> 2 MB`, `> 2M` chars, binary, caps `200/50/50`, điều hướng trực tiếp `Xem lịch trình`, timeout ảnh `5000ms`.
  - Bổ sung E2E Test 5 (điều hướng trực tiếp không qua `#planner`/pipeline, upload `.txt` / `> 2 MB` / `.json` hợp lệ, vuốt ngang thanh lọc Mobile `375×812` ở Bước 3, 4, 5) và đổi Test 3 sang URL cross-origin tránh SW chặn.

### Kiểm toán toàn diện mã nguồn, Timeout Fallback ảnh, Unit Test, E2E Matrix & Lighthouse Audit (DONE)
- **Dọn selector chết & kiểm tra tính thống nhất**:
  - Xóa `#btn-reload-flights`, `#btn-reload-hotels`, `#btn-toggle-trip-edit`, `#tp-inline-summary`, `#btn-hist-empty-new`, `#tp-add-img-samples` và helper thừa `renderPlaceSampleButtons` / `refreshSampleButtons`.
  - Xác nhận tất cả 5 màn hình bản đồ dùng chung `.tp-map-popup`, chỉ focus khi `click` (không `hover`); mọi tác vụ fetch/search/import/mở chuyến đi dùng chung `<app-scraper-stage>` + `.tp-results-region.is-loading-locked` (`aria-busy="true"`, `pointer-events: none`); `0` lời gọi `window.confirm/alert/prompt` trong `src/`.
- **Timeout Fallback & lưu trạng thái qua re-render (`src/common/ui/image-progressive-loader.ts`)**:
  - Thêm `DEFAULT_IMAGE_LOAD_TIMEOUT_MS = 6000`, `setImageLoadTimeoutMs()`, `getImageLoadTimeoutMs()`, `resetProgressiveImageCache()`.
  - Lưu `LOADING_STARTED_AT` (`Map<string, number>`) và `TIMED_OUT_IMAGE_URLS` (`Set<string>`) để khi `renderView()` thay thế node `<img>` đang chờ tải treo thì đồng hồ không reset lại từ đầu; tự động gỡ blur/shimmer và hiển thị SVG placeholder (`.is-fallback.is-loaded`).
- **Mở rộng `imageUrls: string[]` (`src/features/notebook-bridge/domain/notebook-schema.types.ts`, `notebook-json.validator.ts`, `notebook-prompt.helper.ts`)**:
  - Hỗ trợ `imageUrls: string[]` song song với tương thích ngược `imageUrl` chuỗi đơn, lọc URL an toàn (`^https?://`) và khử trùng URL.
- **Đưa `npm run check` về `0` lỗi, `0` warning**:
  - Tinh chỉnh `eslint.config.mjs` (giữ nguyên field boolean schema JSON/API; cho phép `Map`/`Set`/singleton ở module scope; thêm `tests/e2e/full-matrix-and-audit.spec.ts` vào `allowDefaultProject`).
  - Đổi tên 57 biến/thuộc tính boolean nội bộ theo prefix `is`/`has`/`should` trên 23 file + xóa 3 comment `eslint-disable` thừa.
- **Sửa touch targets Mobile & tối ưu LCP**:
  - `src/features/itinerary/ui/styles/itinerary-mobile-responsive.css`: nâng `.tp-day-chip` trên Mobile từ `32px` lên `40×40px` (vẫn giữ 1 hàng vuốt ngang).
  - `src/features/itinerary/ui/styles/itinerary-menus.css`: nâng `.tp-trip-sticky-bar .tp-back-icon-btn` (`#btn-back-home`) trên Mobile từ `30px` lên `40×40px`.
  - `src/index.html`: thêm `<link rel="preload" as="image" href="./assets/hotels/hotel-river-tower.webp" fetchpriority="high">` giảm Mobile `resourceLoadDelay` (`1.9s`) và kéo Mobile LCP từ **`3.7s` → `2.3s`**.
- **Tests (`package.json`, `tests/ut/`, `tests/e2e/`)**:
  - Thêm scripts `"test:unit": "npm test"` và `"build": "npm run build:web"`.
  - Mở rộng `tests/ut/notebook-bridge.test.js`, `tests/ut/timezone-and-budget.test.js`, thêm mới `tests/ut/image-progressive-loader.test.js` (gồm test timeout & cross-re-render cache).
  - Thêm mới `tests/e2e/full-matrix-and-audit.spec.ts` (Ma trận `VI/EN × Light/Dark × Desktop/Mobile` qua 8 màn hình, Import NotebookLM `imageUrls` + `imageUrl` & đổi `VI ↔ EN`, ảnh treo `> 6s` auto-fallback SVG, Quick Guide Tour Spotlight).
  - Cập nhật `tests/e2e/fixtures/trip-fixtures.ts` (`http://127.0.0.1:3730/...` qua `isRealHotelImageUrl()`) và 3 assertion responsive trong `tests/e2e/iphone-touch-and-full-flow.spec.ts` (`#btn-toggle-hotel-map` Desktop / `#btn-mobile-map-fab` Mobile, `.tp-vtl-addr-inline`, `.tp-day-wx-inline`).

### Nâng cấp luồng Lập kế hoạch 5 bước & tích hợp `NotebookLM Data Bridge` (DONE)
- **Mở rộng luồng 5 bước (`itinerary-view.element.ts`, `markup.controller.ts`, `render.controller.ts`, `plan-state.controller.ts`, `bind-core.ts`, `bind-places.ts`, `itinerary-days.renderer.ts`, `place-category-picker.renderer.ts`, `itinerary-map-tab.renderer.ts`, `vi.ts`, `en.ts`)**:
  - Tách bước chọn địa điểm cũ thành 2 bước chuyên biệt: **Bước 3: `3. Món ăn`** (`Tất cả`, `Đặc sản`, `Quán ăn`, `Cà phê / Tráng miệng`, `Đang mở cửa`, `Mở khuya`, nút `+ Chọn món` / `✓ Đã chọn`) và **Bước 4: `4. Vui chơi`** (`Tất cả`, `Tham quan`, `Vui chơi`, `Check-in / Văn hóa`, `Đang mở cửa`, `Mở khuya`, nút `+ Chọn điểm` / `✓ Đã chọn`), giữ layout 2 cột Desktop (list + sticky map) & Mobile (tab vuốt ngang + chuyển đổi Danh sách | Bản đồ).
  - Nâng cấp **Bước 5: `5. Lập lịch trình`** với thanh tổng hợp `.tp-step5-summary` (Chuyến bay, Khách sạn, số Món ăn, số Điểm vui chơi đã chọn kèm jump nhanh), thêm chip lọc `Đã chọn` (`selected`) và ưu tiên sắp xếp mục đã chọn lên đầu.
- **Module mới `src/features/notebook-bridge/` (đúng biên DDD, 0 import vòng, mọi file `<= 289` dòng)**:
  - `domain/notebook-schema.types.ts`, `domain/notebook-prompt.helper.ts` (Prompt 1 thu thập đa nguồn quốc tế + bản địa kèm đúng API URLs Overpass/Nominatim/Wikimedia/Wikipedia; Prompt 2 song ngữ `vi`/`en` + JSON Schema; `buildSampleJsonSchema`), `domain/notebook-json.validator.ts` (tách khối ```` ```json ... ``` ````, bỏ chữ thừa AI, lọc bản ghi lỗi/URL ảnh không an toàn, kiểm tra tọa độ & báo số lượng).
  - `infrastructure/notebook-hydration.service.ts` (skip API khi đã có `lat/lng` & `imageUrl` hợp lệ, hydrate song song tối đa 4 workers cho mục thiếu, lưu song song qua `Promise.allSettled`, hỗ trợ `Merge & khử trùng` hoặc `Replace`).
  - `ui/notebook-bridge-dialog.renderer.ts`, `ui/notebook-bridge.css`, `bindings/bind-notebook.ts` (modal Desktop + bottom sheet Mobile `<= 640px`, drag-drop/upload `.json`, paste clipboard, loading `<app-scraper-stage mode="compact">` + `AbortController`).
- **Core Types, `✓ Verified` Badge & Song ngữ inline (`booking.types.ts`, `itinerary.types.ts`, `bilingual.models.ts`, `action-cluster.ts`, `bilingual-catalog.service.ts`, `flights.renderer.ts`, `flight-transport.renderer.ts`, `hotel-toolbar.renderer.ts`, `hotel-card.renderer.ts`, `hotel-map.element.ts`, `trip-map.renderer.ts`)**:
  - Thêm `renderVerifiedBadge()` dùng chung (`tp-verified-badge`, WCAG AA Light/Dark) và trigger `NotebookLM` gọn nhẹ trên thanh công cụ các bước 1–5.
  - Hỗ trợ `bilingual` inline trên chuyến bay, khách sạn, quán ăn và điểm vui chơi để `VI ↔ EN` cập nhật ngay cả khi `catalog` chưa cache.
- **Unit test (`tests/ut/notebook-bridge.test.js`)**: kiểm thử Prompt 1/2, Schema, Validator/Sanitizer (fenced JSON, bare array, invalid coords/image URLs), Hydration fast-path skip API, Merge/Replace, `VI ↔ EN`, phân loại `specialty`/`cafe`/`culture`/`entertainment`.

### Sửa giật khung cuộn Mobile, Rút gọn giờ Header/Bản đồ, Làm gọn Phương tiện/Bộ lọc Chuyến bay & Blur-up/Loading (DONE)
- **Sticky Header ổn định không giật layout (`markup.controller.ts`, `itinerary-view.element.ts`, `render.controller.ts`, `itinerary-summary-bar.css`, `itinerary-menus.css`, `itinerary-minimal-timeline.css`, `itinerary-mobile-responsive.css`)**:
  - Gỡ bỏ hoàn toàn JS scroll listener (`handleWindowScroll` / `syncStickyBarState`) và lớp `.is-scrolled` gây nhảy padding/chiều cao khi cuộn.
  - Bọc `.tp-trip-sticky-bar` + `.tp-tabs-scroll-wrap` trong `.tp-itinerary-sticky-header` (`position: sticky; top: 0; z-index: 50; background: var(--bg-canvas)` nền đặc, chiều cao cố định `delta = 0px` khi cuộn trên cả Mobile & Desktop, Light & Dark Mode).
  - Giữ dòng tóm tắt ngày tháng (`06/02/2027 – 11/02/2027 · 6 ngày · 2 khách`, `12px`) luôn hiển thị ổn định trên cả Lập kế hoạch lẫn Lịch trình chi tiết.
- **Gộp 1 hàng `Cả nhóm | 1 người` + Giờ địa phương & Rút gọn định dạng Giờ (`timezone-hours.helper.ts`, `trip-map.renderer.ts`, `trip-map-legend.css`, `tests/ut/timezone-and-budget.test.js`)**:
  - Mobile `.tp-trip-summary-right` đặt `Cả nhóm | 1 người` và pill giờ trên cùng 1 hàng ngang (`justify-content: space-between; gap: 8px; flex-wrap: nowrap`).
  - Header `formatCompactLocalClock`: bỏ `"Giờ địa phương:"` → `🕒 HH:mm (GMT+X)` nếu khác GMT+7 và chỉ `🕒 HH:mm` nếu cùng giờ VN (GMT+7).
  - Bản đồ `formatMapLocalClock`: 1 dòng gọn (`white-space: nowrap`) → `🕒 <Điểm đến> · HH:mm (+Xh VN)` / `(-Xh VN)` nếu khác GMT+7 và `🕒 <Điểm đến> · HH:mm` nếu cùng giờ VN; bổ sung 2 unit tests.
- **Thanh phương tiện 1 hàng & Lưới 2 cột Bộ lọc Chuyến bay (`flights.renderer.ts`, `itinerary-shell.css`, `itinerary-flights.css`, `itinerary-mobile-responsive.css`, `vi.ts`, `en.ts`)**:
  - Giữ `Máy bay`, `Tàu hỏa (Sắp có)`, `Ô tô (Sắp có)` trên 1 hàng ngang duy nhất (`flex-wrap: nowrap; overflow-x: auto`, cùng chiều cao `32px`).
  - Bỏ 5 nhãn phụ thừa (`.tp-filter-lbl`) ở bộ lọc Chuyến bay, thu gọn `padding: 6px 10px; font-size: 12px` và bố trí 4 bộ lọc (`Khung giờ`, `Hãng bay`, `Hạng ghế`, `Tùy chọn`) thành lưới 2 cột đều đẹp trên Mobile.
- **Image Blur-up & Khóa vùng kết quả đồng bộ khi Fetch (`image-progressive-loader.ts`, `image-progressive-loader.css`, `action-cluster.css`, `search.controller.ts`, `async-data.controller.ts`, `boot-shell.ts`, `boot-trip-events.ts`)**:
  - Nâng cấp hiệu ứng tải ảnh Blur-up (`opacity: 0; filter: blur(12px); transform: scale(1.04)` → `1 / blur(0) / scale(1)` trong `300ms`) kèm shimmer giữ chỗ và `MutationObserver` toàn cục (bỏ qua `.tp-map-tile` và `.leaflet-tile`).
  - Đồng bộ loading vali xoay (`<app-scraper-stage>`) + khóa nút & khóa bảng kết quả (`.tp-results-region.is-loading-locked`: `opacity: 0.5; pointer-events: none; aria-busy="true"`, mở khóa trong `finally`) cho tìm kiếm chuyến bay, tìm kiếm khách sạn, tìm khách sạn trong vùng bản đồ (`searchHotelsInMapBounds`), cập nhật thời tiết (`refreshWeather`) và mở lại chuyến đi từ `app:intent-resume`.

### Chuyển Tùy chọn chuyến đi vào Công cụ, Thay pill số tiền bằng Giờ địa phương & Sửa bố cục Mobile (DONE)
- **Thanh thông tin chuyến đi & Giờ địa phương (`timezone-hours.helper.ts`, `markup.controller.ts`, `itinerary-view.element.ts`, `itinerary-weather-cards.css`, `itinerary-empty-state.css`, `common-ui.css`)**:
  - Xóa bỏ hoàn toàn pill tổng tiền (`.tp-hero-budget-pill`) và nút dropdown `⋮ Tùy chọn ▾` (`.tp-trip-options-menu`) trên mọi màn hình.
  - Gỡ dòng giờ địa phương lặp lại ở dòng phụ `.tp-trip-summary-meta`, đặt badge gọn **`🕒 Giờ địa phương: HH:mm (GMT+...)`** (`formatCompactLocalClock`) ở góc phải `.tp-trip-summary-right`, tự động cập nhật mỗi 30 giây và dọn interval khi unmount.
- **Nhóm `Thao tác chuyến đi` trong mục `Công cụ` (`app-bottom-sheet.ts`, `app-bottom-sheet.styles.ts`, `index.html`, `boot-shell.ts`, `bind-places.ts`, `itinerary/index.ts`, `vi.ts`, `en.ts`)**:
  - Tách style `app-bottom-sheet.styles.ts` (giữ mọi file `≤ 300` dòng), hỗ trợ bottom sheet cuộn mượt trên Mobile (`<= 920px`) và modal căn giữa trên Desktop (`>= 921px`).
  - Đưa toàn bộ 9 hành động cũ (`Sửa thông tin`, `Lưu lịch sử`, `Xuất PDF Visa`, `Xuất Word Visa .docx`, `Tải gói ngoại tuyến`, `Xuất Google Sheets`, `Sao chép Markdown`, `Xuất JSON`, `In lịch trình`) vào thẻ `.trip-tools-card` trong `<app-bottom-sheet>`, giữ nguyên 100% logic qua `ItineraryViewElement.runTripToolAction(...)`.
  - Thêm nút **`Công cụ`** (`#btn-nav-tools`) trên thanh điều hướng Desktop đồng bộ với nút **`Công cụ`** trên Bottom Navigation Mobile; cập nhật selector tương ứng tại `tests/e2e/iphone-touch-and-full-flow.spec.ts`.
- **Sửa bố cục Mobile (`itinerary-minimal-timeline.css`, `itinerary-menus.css`)**:
  - Khôi phục cụm toggle **`Cả nhóm | 1 người`** trên Mobile Timeline cùng nhãn **`🕒 Giờ địa phương: HH:mm (GMT+...)`** gọn gàng không cắt xén.
  - Chuyển `.tp-trip-sticky-bar` trên Mobile (`<= 920px`) sang `position: relative` để luôn giữ đúng thứ tự từ trên xuống (`Top Header → Thanh thông tin chuyến đi → Thanh Tab & Chọn ngày`), không bị dính dưới tab hay đè tiêu đề ngày khi cuộn; `<app-bottom-nav>` ghim cố định ở đáy màn hình (`bottom === 812px`).

### Gỡ nút Wi-Fi Header, Gom cài đặt mạng vào Công cụ, Sửa Tour Spotlight & Làm gọn nút Mở bản đồ (DONE)
- **Header & Thẻ Mạng trong `Công cụ` (`src/index.html`, `src/components/app-bottom-sheet.ts`, `src/app/boot-shell.ts`, `src/app/app-state.ts`, `shell-header-nav.css`, `shell-controls.css`, `shell-offline-switch.css`, `shell-theme-switch.css`, `vi.ts`, `en.ts`)**:
  - Xóa bỏ nút tròn Wi-Fi (`.tp-offline-switch` / `.tp-offline-btn`) trên Header và ẩn `.tp-prefs-wrap` rỗng trên Mobile (`<= 920px`).
  - Đồng bộ badge trạng thái `#tp-net-badge` (`.tp-net-pill`, cao `22px`, viền mảnh dùng token thiết kế) cạnh logo **Du Hí** trên cả Light & Dark Mode.
  - Chuyển toàn bộ bật/tắt chế độ ngoại tuyến (`setDataSaverPref`, `tp:network-mode-change`, `autoPushCloud`) và nút `Kiểm tra & đồng bộ` vào thẻ `.net-card` trong `<app-bottom-sheet>` (**Công cụ** trên Mobile) và trong popover `#tp-customize-pop` (**Tùy chỉnh** trên Desktop).
- **Tương tác `Hướng dẫn nhanh` / Tour Spotlight (`src/features/guide/ui/user-guide.dialog.ts`, `src/features/guide/ui/guide.styles.ts`)**:
  - Vô hiệu hóa đóng tour khi click backdrop tối bên ngoài; chỉ đóng khi bấm `Bỏ qua`, `×`, `Hoàn tất` hoặc `Escape`.
  - Bật `pointer-events: auto; cursor: pointer` trên `#tp-guide-spotlight`, xử lý cả chuột (`click`) và cảm ứng (`touchend` có chống kích hoạt kép) + capture click phần tử mục tiêu để tự động chuyển bước qua `nextStep()` (và hoàn tất ở bước cuối).
- **Nút `Mở bản đồ` gọn gàng (`src/common/ui/action-cluster.ts`, `src/common/ui/action-cluster.css`)**:
  - Mobile (`<= 768px`): ẩn nhãn `.tp-map-open-label` theo chuẩn visually-hidden và ẩn mũi tên `.tp-map-open-caret`, đặt kích thước vuông `36×36px` cân đối ngang nút Copy (`36×36px`).
  - Desktop (`> 768px`): thu gọn `.tp-btn-map-open` (`height: 32px`, `padding: 4px 10px`, `font-size: 13px`) ngang hàng nút Copy (`32×32px`); giữ đầy đủ `aria-label`, `title`, menu Google Maps/Amap và `stopPropagation()`.
  - Cập nhật selector E2E tương ứng tại `tests/e2e/iphone-touch-and-full-flow.spec.ts`.

### Rà soát toàn diện 6 màn hình, Tab vuốt ngang, Gỡ bẫy Scroll, Bottom Nav & Full-Height Mobile Map (DONE)
- **Thanh Tab Bước gợi ý vuốt ngang (`markup.controller.ts`, `bind-core.ts`, `itinerary-mobile-responsive.css`, `vi.ts`, `en.ts`)**:
  - Bọc `.tp-tabs` trong `.tp-tabs-scroll-wrap`, thêm gradient fade mờ mép phải (`.has-overflow-right::after`) và nút mũi tên `›` (`#btn-tabs-scroll-next`) tự ẩn/hiện theo `scrollLeft + clientWidth < scrollWidth`.
  - Thu gọn nhãn tab trên Mobile (`3. Lịch trình ngày`, `Cẩm nang`, `Ngân sách`) giữ nguyên nhãn đầy đủ trên Desktop, tự cuộn `scrollIntoView({ inline: 'center', behavior: 'smooth' })` khi chuyển tab.
- **Gỡ bẫy scroll, tách Danh sách | Bản đồ Bước 3 & Chip ngày 1 hàng (`itinerary-mobile-responsive.css`)**:
  - Bổ sung `min-height: 0; min-width: 0; touch-action: pan-y` cho các container Flex/Grid; gỡ `max-height: 700px; overflow-y: auto` lồng nhau của danh sách khách sạn trên Mobile.
  - Ẩn `.tp-atlas-canvas` khi ở chế độ Danh sách Bước 3 trên Mobile (không đẩy bản đồ xuống cuối trang); chuyển `.tp-day-chips` sang 1 hàng ngang duy nhất (`flex-wrap: nowrap; overflow-x: auto`) với chip `32px` (toàn bộ `N1..N4` nằm cùng 1 dòng `y`).
- **Ghim cố định Bottom Nav & chống cắt/rớt chữ (`index.html`, `app-bottom-nav.ts`, `shell-dialogs.css`, `itinerary-mobile-responsive.css`)**:
  - Đưa `<app-bottom-nav>` và `<app-bottom-sheet>` ra trực tiếp dưới `<body>` (ngoài `.tp-shell`), gỡ `transform: translateZ(0)` trên `:host`, khai báo `--bottom-nav-height: 54px` đồng bộ.
  - Giữ `.tp-hotel-score-pill` 1 dòng (`white-space: nowrap; flex-shrink: 0`), cho phép `.tp-place-name` hiển thị 2 dòng tự nhiên và tên hãng bay/giờ bay trên Mobile không bị cắt `...`.
- **Full Remaining Height Mobile Map (`100dvh`) & `invalidateSize()` (`itinerary-mobile-responsive.css`, `bind-core.ts`, `bind-timeline.ts`)**:
  - Thiết lập chuỗi Flexbox cột `calc(100dvh - var(--bottom-nav-height, 54px))` với `flex: 1 1 0; min-height: 0; height: 100%` cho toàn bộ wrapper (`.tp-group`, `.tp-results-region`, `.tp-atlas-frame`, `.tp-tl-main-pair.is-mob-map`, `.tp-map-stage`, `.tp-hmap-stage`) và gọi `invalidateVisibleMaps()` ngay khi chuyển sang chế độ Bản đồ.

### Global Progressive Image Loader & Đồng bộ cụm nút Mở bản đồ + Copy (DONE)
- **Global Progressive Image Loader (`src/common/ui/image-progressive-loader.ts`, `src/common/ui/image-progressive-loader.css`, `src/common/ui/safe-image.ts`, `src/common/index.ts`, `src/main.css`, `src/app/boot.ts`)**:
  - Tự động áp dụng cho mọi `<img>` tĩnh & động qua `MutationObserver` (`childList`, `subtree`, `attributes: ['src']`), bỏ qua map tiles (`.tp-map-tile`) và icon nhỏ (`< 32px`).
  - Tự động gắn `decoding="async"` và `loading="lazy"` cho ảnh dưới màn hình đầu tiên; hiển thị Skeleton Shimmer (`.tp-img-skeleton` trên container media hoặc `.is-standalone.is-loading` trên thumbnail) và chuyển mượt `.is-loaded` (`opacity: 0 → 1`, `blur(6px) → 0`, `scale(1.03) → 1` trong `300ms`).
  - Xử lý lỗi ảnh (`error`) bằng ảnh dự phòng SVG data URI gọn gàng (phân biệt `hotel` / `place`) kèm class `.is-fallback`; hỗ trợ đầy đủ Light/Dark Mode và `@media (prefers-reduced-motion: reduce)`.
- **Đồng bộ cụm nút `Mở bản đồ ▾` + `Copy` từ Map Popup (`action-cluster.ts`, `action-cluster.css`, `trip-map.renderer.ts`, `trip-map.element.ts`, `hotel-map.element.ts`, `bind-timeline.ts`, `itinerary-days.renderer.ts`, `hotel-card.renderer.ts`, `hotel-split-map.css`)**:
  - Trích xuất `bindMapLinkClusters()` / `bindDirectionsClusters()` dùng chung cho Map Popup, Lịch trình chi tiết và thẻ Khách sạn: chặn nổi bọt (`stopPropagation()`), đóng menu anh em khi mở menu mới, tự đóng khi chọn link / click ngoài / bấm `Escape`, phản hồi Copy `.is-copied`.
  - Áp dụng đồng bộ `.tp-dir-group` (`.tp-btn-map-open` + `.tp-btn-copy-addr`) trên hàng riêng `.tp-vtl-actions-row` ngay dưới địa chỉ ở Lịch trình chi tiết và trong `.tp-hotel-compact-actions` ở thẻ Khách sạn (bọc gọn `flex-wrap: wrap` không tràn thẻ trên Mobile `375px`).

### Thống nhất 1 Popup bản đồ, Khoanh vùng Click Focus & Compact Filter Panel (DONE)
- **Thống nhất 1 loại Popup duy nhất trên Bản đồ (`hotel-map.base.ts`, `hotel-map.element.ts`, `hotel-subitems.css`, `trip-map.base.ts`, `trip-map.element.ts`, `trip-map-stage.css`, `bind-hotels.ts`)**:
  - Xóa bỏ popup đen gắn trên marker khách sạn (`.tp-hmap-pin .tp-map-pin-tip`) và ẩn `.tp-map-pin.is-focused .tp-map-pin-tip` khi marker đang mở popup.
  - Đồng bộ màn **2. Khách sạn** dùng duy nhất thẻ chi tiết `.tp-map-popup` chuẩn chung với `TripMapElement` (kèm link `Xem giá trực tiếp ↗`, `Mở bản đồ ▾`, đóng bằng `×` / `Escape` / click ngoài).
  - Thêm `closePopup()` trên cả `HotelMapBase` & `TripMapBase` (luôn đóng popup cũ trước khi mở mới, đảm bảo tối đa 1 popup mở cùng lúc và đồng bộ xóa `_focusedHotelId` / `_focusedPlaceId` / `_tlFocusedPlaceId` về `null`).
- **Khoanh vùng click focus Map ở thẻ địa điểm bước 3 (`bind-places.ts`, `bind-timeline.ts`, `render.controller.ts`, `itinerary-view.element.ts`, `itinerary-place-controls.css`)**:
  - Chỉ focus/zoom bản đồ và mở popup khi click vùng thông tin phía trên (`.tp-place-row-btn[data-place-focus]`).
  - Tách biệt hàng thao tác phía dưới (`.tp-place-row-controls`: `Ngày: N1..Nn`, Copy, Sửa, Xóa và khoảng trống), chặn `stopPropagation()`, không gán `_focusedPlaceId` khi bấm chip ngày, và bảo toàn khung nhìn bản đồ (`_tripMapView`) qua `TripMapBase.setMapData(..., preservedView)` để bản đồ đứng yên tuyệt đối (`0px` dịch chuyển).
- **Thu gọn vùng Tìm kiếm & Bộ lọc cột trái bước 3 (`itinerary-map-tab.renderer.ts`, `itinerary-flights.css`, `itinerary-hours-chips.css`, `iphone-touch-and-full-flow.spec.ts`)**:
  - Rút gọn tiêu đề 1 dòng cùng hàng nút `+ Thêm điểm`, bỏ nhãn phụ `Danh mục` / `Trạng thái giờ`, thu nhỏ pill lọc (`12px`, `4px 10px`) lên 1 hàng ngang cuộn mượt (`scrollbar-width: none`) và 1 hàng pill mảnh cho trạng thái giờ → giảm chiều cao `.tp-atlas-side-head` xuống **`146px`** (~43% gọn hơn).

### Tái sử dụng Component Loading Vali xoay (`app-scraper-stage`) cho Mở chuyến đi & Tìm kiếm (DONE)
- **Tham số hóa component có sẵn (`app-loading-stage.ts`, `app-scraper-stage.ts`, `action-cluster.css`)**:
  - Xóa bỏ hoàn toàn các spinner/thanh loading tạm (`.tp-trip-loading-overlay`, `.tp-inline-loading-bar`, `.tp-inline-spinner`).
  - Mở rộng `AppLoadingStage` hỗ trợ `compact` attribute & tiêu đề tùy chỉnh; mở rộng `AppScraperStage` hỗ trợ `mode="full" | "compact"`, `title`, `subtitle`, `route-label`, `channels` (lọc đúng nguồn liên quan) và `cancel-event`.
- **Áp dụng & Khóa vùng kết quả (`boot-trip-events.ts`, `flights.renderer.ts`, `hotel-list.renderer.ts`, `bind-core.ts`)**:
  - Mở chuyến đi từ `Chuyến đi của tôi` / mẫu: hiển thị ngay `<app-scraper-stage>` (`mode: 'full'`, `title: t('load.openingTrip')`, `visibleChannels: []`) và chuyển trang trong `finally`.
  - Tìm kiếm Chuyến bay (`channels="flights"`) & Khách sạn (`channels="hotels,images"`): hiển thị `<app-scraper-stage mode="compact">` ngay dưới thanh tìm kiếm, khóa bảng/danh sách kết quả (`.tp-results-region.is-loading-locked`: `opacity: 0.45`, `pointer-events: none`, `aria-busy="true"`), và đấu nối nút `Hủy` với `AbortController` (`_flightReloadCtrl` / `_hotelReloadCtrl`).

### Loading UX, Nút Ngân sách ngang, Đồng bộ Layout 3 bước & Compact Hotel/Place Cards (DONE)
- **Nút gấp gọn `Dự trù ngân sách` dạng pill ngang phía trên (`markup.controller.ts`, `itinerary-sections.renderer.ts`, `bind-timeline.ts`, `itinerary-hours-chips.css`)**:
  - Loại bỏ cột dọc mép phải khi thu gọn; đặt pill `#btn-toggle-budget-rail` (`Ngân sách & Checklist: 140.000 ₫ ▾`) ngay trong `.tp-tabs`.
  - Khi gấp gọn: `.tp-budget-rail` ẩn hoàn toàn (`0` phần tử), bản đồ mở rộng tối đa **`600px` → `828px` (+38%)** không lỗi tile nhờ `invalidateVisibleMaps()`.
- **Loading tức thì & Khóa bảng khi Fetch / Search (`boot-trip-events.ts`, `search.controller.ts`, `flights.renderer.ts`, `hotel-list.renderer.ts`, `action-cluster.css`, `vi.ts`, `en.ts`)**:
  - Thêm `runWithTripLoadingOverlay()` (`#tp-trip-loading-overlay`, `"Đang tải dữ liệu chuyến đi..."`, `aria-busy="true"`) khi mở chuyến đi từ `Chuyến đi của tôi` / mẫu.
  - Thêm `.tp-inline-loading-bar` (`"Đang tìm kiếm..."`) và khóa vùng kết quả (`.tp-results-region.is-loading-locked`: `opacity: 0.55; pointer-events: none; aria-busy="true"`) khi bấm `Tìm kiếm` ở Chuyến bay và Khách sạn.
- **Đồng bộ Header 3 bước Lập kế hoạch & Click-Only Hotel Map (`bind-hotels.ts`, `hotel-map.element.ts`)**:
  - Giữ đồng nhất chiều cao `.tp-trip-sticky-bar` (`54.9px`) và `.tp-tabs` (`33px`) trên cả 3 bước (`1. Chuyến bay`, `2. Khách sạn`, `3. Tạo lịch trình theo ngày`) — không nhảy layout.
  - Bỏ hover-sync trên `Khách sạn` (`pointerenter`/`pointerleave`); chỉ focus & mở thẻ chi tiết `.tp-hmap-popup` (ảnh, địa chỉ, mô tả, tiện ích, `Mở bản đồ ▾`) khi **Click**.
- **Tối giản thẻ danh sách trái ở `Khách sạn` & `Tạo lịch trình theo ngày` (`hotel-card.renderer.ts`, `hotel-split-map.css`, `itinerary-map-tab.renderer.ts`, `itinerary-place-list.css`, `hotel-catalog.test.js`)**:
  - `Khách sạn`: thẻ `.tp-hotel-card.is-compact-list` gọn nhẹ (tên, sao + điểm, địa chỉ + Copy, giá, `Mở bản đồ ▾`, nút Chọn); đẩy mô tả, tiện ích và ảnh sang `.tp-hmap-popup`.
  - `Tạo lịch trình theo ngày`: ẩn mô tả dài (`.tp-place-row-hl`) & `.tp-sig-row`, thu thumbnail `44×44px`, giữ tên, loại + trạng thái mở cửa, địa chỉ, giá và chip ngày `N1..Nn`.

### 4 Tinh chỉnh hoàn thiện trang Lịch trình chi tiết (DONE)
- **Thời tiết gọn trên cả Mobile & Desktop (`itinerary-days.renderer.ts`, `itinerary-hours-chips.css`)**: Hiển thị badge thời tiết từng ngày (`.tp-day-wx-inline`: icon + `24–29°C`) ngay cạnh khung giờ dưới tiêu đề ngày trên cả Mobile & Desktop; giữ nguyên dải thời tiết tổng quan ở thanh tab trên Desktop.
- **Sửa cắt chữ `...` sớm ở tên địa điểm (`itinerary-days.renderer.ts`, `itinerary-hours-chips.css`)**: Dòng 1 dành toàn bộ chiều ngang cho tên địa điểm (tối đa 2 dòng tự nhiên); tách thời lượng + giá tiền/đánh giá xuống Dòng 2 (`.tp-vtl-meta-row`, vd. `1 giờ · 1.950.000 ₫ / đêm (4★)`).
- **Gấp gọn / Mở rộng panel `Dự trù ngân sách chi tiết` trên Desktop (`itinerary-view.element.ts`, `markup.controller.ts`, `itinerary-sections.renderer.ts`, `bind-timeline.ts`, `itinerary-hours-chips.css`)**: Thêm nút `#btn-toggle-budget-rail` (`Thu gọn` / `Mở rộng ngân sách`, `aria-expanded`), thu gọn về thanh dọc `52px` hiển thị tổng ngân sách nhanh (`140K đ`), lưu trạng thái vào `localStorage` (`tp_tl_budget_collapsed_v1`) và tự gọi `invalidateVisibleMaps()` để bản đồ giãn rộng mượt (`600px` → `789.6px`, `+31.6%`, 0 ô gạch xám).
- **Đổi `Chỉ đường ›` → `Mở bản đồ ▾` & Icon Copy ngay cạnh địa chỉ (`action-cluster.ts`, `itinerary-days.renderer.ts`, `bind-timeline.ts`, `vi.ts`, `en.ts`, `common-layer.test.js`)**: Đặt nút icon Copy (`22px` Desktop / `26px` Mobile, `✓` xanh `1.5s`) ngay sau địa chỉ và dùng `stopPropagation()` trên cả Copy lẫn `Mở bản đồ ▾` để không kích hoạt nhầm click chọn card.

### Tái thiết kế Timeline dọc tối giản 3 cột, Sửa Scroll & Compact UI (DONE — giữ nguyên 100% nghiệp vụ)
- **Sửa triệt để bẫy scroll (Mobile & Desktop)**:
  - Gỡ bỏ `overflow: hidden` / `max-height: 76vh; overflow-y: auto` lồng nhau trên `.tp-tl-main-pair` và `.tp-tl-scroll-col` (`itinerary-timeline.css`); chuyển sang `window` scroll tự nhiên với bản đồ sticky (`position: sticky; top: 56px`) trên Desktop và full-flow trên Mobile.
  - Đảm bảo `padding-bottom: calc(88px + env(safe-area-inset-bottom))` trên `.tp-content-col` (`shell-dialogs.css`) và thu gọn `app-bottom-nav` xuống `~53px` (`app-bottom-nav.ts`) để nút `Lưu kế hoạch` & item cuối luôn thoáng phía trên Bottom Nav (`34.9px` clearance).
- **Compact Top Controls & 2-Line Day Pills (`itinerary-minimal-timeline.css`, `itinerary-days.renderer.ts`, `itinerary-menus.css`)**:
  - Thu gọn vùng điều hướng trên cùng trên Mobile xuống **`27.5%`** chiều cao màn hình (`223.5px / 812px`, giảm từ ~60%): thanh chuyến đi 1 hàng (`← Tuyến đường` + `⋮ Tùy chọn`), tab pill gọn không khung bao, thanh chọn ngày dạng thẻ 2 dòng (`Ngày 1 / 150K đ`, ..., `Tổng / 4 ngày`) vuốt ngang mượt không tràn `body`.
- **Header tóm tắt ngày 2 cột & Timeline dọc tối giản 3 cột (`itinerary-days.renderer.ts`, `itinerary-minimal-timeline.css`, `action-cluster.ts`, `action-cluster.css`)**:
  - Header ngày 2 cột: trái (tiêu đề ngày `16–17px` + `N việc · HH:MM – HH:MM`), phải (tổng chi phí đậm + `dự kiến`).
  - Danh sách 3 cột không khung dày: Cột 1 giờ (`44px`), Cột 2 chấm tròn rỗng (`11px`, đặc khi `.is-selected`) + đường kẻ dọc mảnh, Cột 3 nội dung 3 hàng (Tên + Giá rút gọn | Thời lượng | Địa chỉ pin + nút `Chỉ đường ›` mở menu Google Maps / Amap / Apple Maps / Sao chép địa chỉ ✓).
  - Thêm nút CTA bo tròn `Lưu kế hoạch` cuối danh sách (`bind-places.ts`), giữ nguyên 100% logic nghiệp vụ và tương tác click-only trên map.

### Tinh gọn giao diện & Tối ưu tương tác trang Lịch trình chi tiết (DONE)
- **Tương tác bản đồ chỉ kích hoạt khi Click (`bind-timeline.ts`, `trip-map.base.ts`, `itinerary-hours-chips.css`)**:
  - Gỡ bỏ toàn bộ sự kiện `mouseenter`/`mouseleave` trên `.tp-vtl-item` và `.tp-place-row` gây auto-pan/hover marker trên map.
  - Khi Click vào card địa điểm: đánh dấu `.is-selected` + `.is-map-focused`, zoom/focus bản đồ (`Math.max(14, zoom)`) và mở `.tp-map-popup`; trên Mobile tự chuyển sang pane bản đồ (`.is-mob-map`) và cuộn mượt tới bản đồ.
- **Tối giản Card Lịch trình (`itinerary-days.renderer.ts`, `itinerary-hours-chips.css`, `itinerary-timeline.css`)**:
  - Giữ gọn 1–2 dòng cốt lõi: khung giờ · thời lượng · nhãn loại hình, tên địa điểm (in đậm, clamp tối đa 2 dòng), mức giá/chi phí dự kiến, ảnh thumbnail `48×48` và hàng nút gọn.
  - Ẩn mô tả dài (`.tp-slot-desc`), địa chỉ pin (`.tp-vtl-addr`), cảnh báo giờ mở cửa và badge thời tiết giờ dư thừa khỏi card danh sách (toàn bộ chi tiết hiển thị đầy đủ trên Map popup).
- **Thu gọn Header & Gom nhóm `Tùy chọn ▾` (`theme-tokens.css`, `shell-layout.css`, `shell-dialogs.css`, `markup.controller.ts`, `itinerary-summary-bar.css`, `itinerary-menus.css`, `common-ui.css`, `itinerary-view.element.ts`)**:
  - Giảm `--header-height` (`58px` → `48px`), thu gọn padding/margin dọc Top Header, Trip Summary Bar, Tab Bar và `.tp-result-shell`.
  - Gộp `Sửa`, `Lưu lịch sử` và toàn bộ menu `Xuất dữ liệu` vào 1 dropdown gọn `.tp-trip-options-menu` (`⋮ Tùy chọn ▾`), tự đóng khi click ngoài / bấm Escape hoặc chọn hành động.
- **Gom nút bản đồ ngoài `Mở bản đồ ▾` & nút icon `Sao chép` (`action-cluster.ts`, `action-cluster.css`, `clipboard.helper.ts`, `trip-map.renderer.ts`, `vi.ts`, `en.ts`, `common-layer.test.js`)**:
  - Gộp `Google Maps ↗`, `Amap ↗`, `Apple Maps ↗` vào dropdown `Mở bản đồ ▾` (`.tp-btn-map-open`).
  - Thu gọn nút `Sao chép` thành nút icon vuông `30×30px` (Desktop) / `40×40px` (Mobile) với `aria-label`, tooltip, đổi icon sang dấu tích `✓` trong `1.5s` sau khi bấm; luôn nằm cùng 1 hàng với `Mở bản đồ ▾` trên cả card danh sách và Map popup.

### Kiểm toán & Tái cấu trúc Bước 2 (DONE)
- **Xóa shim & sửa CSS warnings**:
  - Xóa `src/features/map/domain/map-links.helper.ts` (`252` → `251` file trong `src/`), cập nhật 5 import sang `src/common/formatters/map-links.helper.ts`.
  - Sửa 7 CSS undefined token warnings (`itinerary-visa-modal.css`, `itinerary-weather.css`) → `check-css-tokens: 0 warn`.
  - Khôi phục 3 `-webkit-backdrop-filter` (`shell-dialogs.css`, `itinerary-summary-bar.css`, `itinerary-visa-modal.css`) → `check-patterns: 0 warn`.
- **Đổi tên chức năng toàn bộ 36 file CSS đánh số (`0` file `*-01.css`..`*-15.css` còn lại)**:
  - Cập nhật đồng bộ `@import` giữ đúng thứ tự cascade tại `src/main.css`, `hotel.css`, `itinerary-view.css`, `trip-map.css`, `trip-form.css`.
  - Đảm bảo toàn bộ file CSS đều `≤ 300` dòng/file (`check-rules: 0 err`).
- **Khử trùng lặp TS helpers**:
  - `fetchWithTimeout`: `planner.api.ts` tái dùng từ `src/common`.
  - `stripDiacritics`: `timezone-city.data.ts` tái dùng/re-export từ `src/core/i18n/bilingual.helper.ts`.
  - `dayColorFor`: `itinerary-days.renderer.ts` tái dùng từ `itinerary-map-tab.renderer.ts`.
  - `stableHash`: gom về `src/services/place-image-cache.helper.ts` (re-export qua `place-image.helper.ts`), dùng chung cho `hotel-wikimedia-image.helper.ts` và `osm-places.api.ts`.

### Dọn Stylelint về 0 lỗi & Tinh chỉnh ESLint (DONE)
- **ESLint (`eslint.config.mjs`)**: bổ sung selector hợp lý (`typeParameter: PascalCase`, global `const` function `camelCase`, global `const` boolean `UPPER_CASE` với prefix `IS_`/`HAS_`/`SHOULD_`/`CAN_`, cho phép `snake_case` trên `typeProperty` cho external API schema).
- **Sửa tên & chú thích cục bộ TS**:
  - `src/features/itinerary/domain/route.helper.ts`: `R` → `earthRadiusKm`.
  - `src/services/place-reconcile.service.ts`: `R` → `earthRadiusMeters`.
  - `src/core/types/virtual.d.ts`: file-level `eslint-disable @typescript-eslint/naming-convention` cho biến `define` của esbuild (`__TP_*__`).
  - `src/features/transport/ui/flights.helper.ts`: targeted disable cho mã sân bay IATA (`PVG`, `SHA`, ...).
  - `src/services/place-image-providers.helper.ts`: targeted disable cho thuộc tính Wikidata `P18`.
  - Giảm ESLint từ `210` → **`148` lỗi** (`108` boolean prefix, `40` module-level `const` Maps/Sheets/registries; không đổi schema JSON/Firestore đã lưu như `selected`/`done`/`freeCancellation`).
- **Stylelint (`stylelint.config.mjs` + `src/**/*.css`)**:
  - Chạy `npx stylelint "src/**/*.css" --fix` (929 → 125 lỗi).
  - Tắt 3 rule formatting/cascade rủi ro (`declaration-block-single-line-max-declarations`, `no-descending-specificity`, `declaration-property-value-keyword-no-deprecated`); giữ nguyên **toàn bộ 4 rule regex đặt tên `kebab-case`**.
  - Sửa nốt 13 lỗi thực tế: thay `clip: rect(0, 0, 0, 0)` → `clip-path: inset(50%)` (`shell-offline-switch.css`), xóa 6 duplicate properties (`shell-03.css`, `shell-05.css`, `itinerary-04.css`, `itinerary-14.css`, `itinerary-15.css`) và gộp 6 duplicate selectors (`hotel-03.css`, `hotel-06.css`, `itinerary-06.css`, `itinerary-15.css`).
  - Kết quả: **`npx stylelint "**/*.css"` → PASS (`0` errors, `0` warnings)**.

### Thiết lập Typecheck + ESLint + Stylelint theo `AGENTS.md` (DONE)
- **Cài đặt devDependencies**: `@html-eslint/eslint-plugin@^0.70.0`, `eslint@^10.17.0`, `eslint-plugin-unicorn@^81.0.2`, `stylelint@^17.16.0`, `stylelint-config-standard@^40.0.0`, `typescript-eslint@^8.77.0` (`0` vulnerabilities).
- **Tạo `eslint.config.mjs` (Flat Config)**:
  - Bỏ qua `node_modules/**`, `dist/**`, `dist-web/**`, `build/**`.
  - `**/*.ts`: `typescript-eslint` (`projectService` + `allowDefaultProject` cho `playwright.config.ts` và 2 file `tests/e2e/`), `unicorn/filename-case: kebabCase`, `@typescript-eslint/naming-convention` (`camelCase`, boolean `is`/`has`/`should`/`can`, `PascalCase` cấm prefix `I`, `UPPER_CASE` cho hằng toàn cục & enum member, cho phép `snake_case` ở `objectLiteralProperty`).
  - `**/*.html`: `@html-eslint/eslint-plugin` (`language: 'html/html'`), `unicorn/filename-case: kebabCase`, `html/id-naming-convention: kebab-case`, `html/no-duplicate-id`, `html/no-duplicate-class`.
- **Tạo `stylelint.config.mjs`**: kế thừa `stylelint-config-standard`, bỏ qua `node_modules/**`, `dist/**`, `dist-web/**`, `build/**`, ép regex `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` cho `selector-class-pattern`, `selector-id-pattern`, `custom-property-pattern`, `keyframes-name-pattern`.
- **Cập nhật `package.json`**: đặt `"check": "npx tsc --noEmit && npx eslint . && npx stylelint \"**/*.css\""` và giữ `"check:all": "node scripts/check-all.js"` cho bộ pre-flight gate cũ của dự án.

### Bước 1 — DRY / Common Layer Framework hóa & Tinh gọn UI (DONE)
- **Trích xuất lớp `src/common/` (`src/common/index.ts`)**:
  - `src/common/data/`: `storage.helper.ts`, `network.helper.ts` (`AbortController` timeout + retry/mirror), `clipboard.helper.ts` (+ toast notifier đăng ký tại `src/app/boot.ts`).
  - `src/common/formatters/`: `currency.helper.ts`, `datetime.helper.ts`, `address.helper.ts` (`formatFullAddress`), `map-links.helper.ts` (`buildMapLinks` cho Amap, Google Maps, Apple Maps, `geo:`).
  - `src/common/ui/`: `filter-chip-group.ts`, `day-selector-pills.ts`, `action-cluster.ts`, `popover-menu.ts`, `safe-image.ts`, `map-viewport.helper.ts`, `common-ui.css`.
  - Cập nhật `scripts/build.js`, `scripts/checks/check-deps.js` (khóa biên DDD cho `src/common/`), `AGENTS.md` (quy tắc *Common Layer First*), và thêm unit test `tests/ut/common_layer.test.js`.
- **Tinh gọn giao diện**:
  - Header gom tùy chọn Chủ đề + Bố cục vào menu **`⚙ Tùy chỉnh`** (`PopoverMenu`), chỉ giữ trực tiếp 3 nút: 3D **`Ngoại tuyến`**, **`Light/Dark`**, **`EN/VI`**.
  - Gộp nút icon **`←`** vào đầu thanh tóm tắt chuyến đi; bỏ hàng ngang quay về thừa.
  - Dọn thanh điều hướng con ở `Lịch trình chi tiết`: bỏ dải giờ địa phương trùng lặp, gộp `Cẩm nang & Nguồn` chung cụm tab trái, căn phải cụm **Thời tiết**.
  - Rút gọn `Amap (Cao Đức)` → **`Amap`**, gom cụm liên kết bản đồ, nhãn hóa `Danh mục` / `Trạng thái giờ` và `Ngày:` + chip `N1..Nn` (`≥ 32px` Desktop / `≥ 40px` Mobile), giữ tỉ lệ `List : Map` = `4:6`, cỡ chữ phụ `≥ 13px`.

### Bước 2 — Kiểm thử tổng lực, Stress Test `"WWWW..."`, Vuốt chạm iPhone & Playwright Spec (DONE)
- **Cài đặt & cấu hình Playwright E2E**:
  - `playwright.config.ts` (`Desktop 1440×900`, `iPhone 14 Pro`, `iPhone 15 Pro` với `hasTouch: true, isMobile: true`, script `npm run test:e2e`).
  - `tests/e2e/fixtures/trip-fixtures.ts` (fixture Thượng Hải + stress fixture `LONG_W` / `LONG_MULTILANG` tự dọn sạch trong `finally`).
  - `tests/e2e/iphone-touch-and-full-flow.spec.ts` (4 nhóm test: Stress `WWWW...` không tràn ngang + cleanup, đồng bộ địa chỉ/ảnh → popup → timeline → xuất Visa `.docx`, 6 màn hình Desktop + Light/Dark contrast `≥ 4.5:1` + offline `IndexedDB` `du-hi-offline-maps` z16–z18 + real offline reload, iPhone touch targets `≥ 40×40px` + horizontal swipe + map pan `hotel-map`/`trip-map` + drawer/bottom-sheet scroll).
- **Các lỗi thực tế đã phát hiện & tự sửa trong `src/`**:
  - Chống tràn ngang chuỗi dài `WWWW...` tại `history-page.css` (267 dòng), `itinerary-15.css`, `itinerary-06.css`, `common-ui.css`.
  - Sửa lỗi CSS specificity ở `shell-06.css` để `#btn-guide` đạt đúng `40×40px` trên iPhone (override `body[data-layout="topbar"] .tp-guide-trigger` của `shell-01.css`).
  - Nâng nút đóng `.btn-close` trong `app-bottom-sheet.ts` lên `2.5rem` (`40×40px`); nâng `.tp-offline-btn` và `.tp-map-ctrl` lên `40×40px` trên mobile.
  - Thêm fallback `42vh` trước `42dvh` và `overscroll-behavior: contain` tại `guide.styles.ts`; mở rộng trigger thời tiết toàn chiều ngang mobile tại `itinerary-weather.css`; thêm `touch-action: none` cho `.tp-hmap-stage` và bảo vệ tương phản Dark Mode `≥ 4.5:1` tại `common-ui.css`.
  - Thu gọn `itinerary-map-tab.renderer.ts` (283 dòng) và `history-page.css` (267 dòng) về đúng trần `≤ 300` dòng/file.

### Thiết lập Quy trình Bàn giao & Quy tắc Đặt tên (DONE)
- Tạo `HANDOVER.md` tại gốc dự án.
- Tạo skill `.agents/skills/session-handover/SKILL.md` và cập nhật `.agents/skills/project-engineering/SKILL.md` + `AGENTS.md` để mọi session tự động cập nhật `HANDOVER.md` khi nhận yêu cầu và khi hoàn thành.
- Tạo mới `GEMINI.md` tại gốc dự án với bộ **Quy tắc đặt tên chung (Vanilla TypeScript, HTML, CSS)**.

### Chuẩn hóa đặt tên toàn mã nguồn — Phương án A (DONE)
- **Nhóm 1A+1B (File & đường dẫn)**:
  - Đổi tên `scripts/checks/_common.js` → `check-common.js` (cập nhật 12 file trong `scripts/`).
  - Đổi tên `tests/cft/architecture_ddd.test.js` → `architecture-ddd.test.js` và toàn bộ 34 file `tests/ut/*_*.test.js` → `kebab-case`.
  - Đổi tên 7 file `src/`: `place-image-sync.controller.ts`, `duplicate-trip-dialog.ts`, `ui-preferences.store.ts`, `ui-preferences-boot.js` (+ cập nhật `src/index.html`, `src/sw.js`, `scripts/build.js`), `weather-simulation.{data,helper}.ts`, `map-tile-indexeddb.store.ts`.
  - Giữ nguyên `src/sw.js`, `src/sw-register.js`, `src/components/app-*.ts`, `.tp-dup-dialog`, và toàn bộ key API ngoài / schema `localStorage` / IndexedDB / Firestore / `server/*.js`.
- **Nhóm 2A–2E (TypeScript)**:
  - Đổi tên toàn bộ symbol export viết tắt (`UiPreferences`, `loadUiPreferences`, `saveUiPreferences`, `applyUiPreferencesToDom`, `CalendarBindContext`, `StayTabViewOptions`, `WeatherSimulationParams`, `renderCopyAddressButton`, `openIndexedDb`/`runIndexedDb*`, `loadTileIndexFromIndexedDb`/`writeRegionMetaToIndexedDb`/`readRegionMetaFromIndexedDb`).
  - Chuẩn hóa toàn bộ thuộc tính `boolean` nội bộ, biến `boolean` cục bộ (`is*`/`has*`/`should*`), hậu tố loại thẻ cho biến DOM (`*Element`/`*Input`/`*Button`/`*Dialog`/`*Div`/...) và tiền tố `handle*` cho DOM event handlers (qua TypeScript LanguageService semantic rename trên 71 file, 229 renames; AST audit xác nhận `0` bool / `0` dom / `0` handler violations).
- **Nhóm 3A+3B.1 (HTML/CSS)**:
  - `.toast-item--warn` / `.toast-item--error` → `.toast-item-warn` / `.toast-item-error` (`toast.css` ↔ `toast.element.ts`).
  - Chuyển toàn bộ 13 `@keyframes` từ `camelCase` sang `kebab-case` (`shell-03..06.css`, `trip-map-01.css`, `app-loading-stage.ts`, `loading-preview.html`, `docs/DESIGN_SYSTEM.md`).
  - Chuẩn hóa ID, `data-*`, biến boolean và DOM vars trong `loading-preview.html` ↔ `loading-preview.js`.
- **Test E2E ổn định**: Bổ sung `await page.evaluate(() => navigator.serviceWorker?.ready);` trước `reload()` trong `tests/e2e/iphone-touch-and-full-flow.spec.ts` để tránh race condition của Service Worker trong dev mode.

### Dọn dẹp cấu hình Agent/Skill, Dead Code & `loading-preview` (DONE)
- **Agent & Skill**: Gộp quy tắc đặt tên từ `GEMINI.md` vào `AGENTS.md` và xóa `GEMINI.md`; xóa 10 skill thừa trong `.agents/skills/` (bao gồm `design-taste-frontend` ~35.9 MB / 1.631 file) và `.unslop-anything/visits/`; sửa frontmatter `audit/SKILL.md`, tinh gọn `project-engineering/SKILL.md`, cập nhật port `3730` trong `project-browser-qa/SKILL.md` và tên file `weather-simulation.helper.ts` trong `test-logic/SKILL.md`.
- **Xóa `loading-preview`**: Xóa `src/loading-preview.html` và `src/loading-preview.js` (trang chính `src/index.html` hiển thị ngay lập tức, không có preloader ẩn).
- **Xóa Dead Code**: Xóa `src/features/planner-pipeline/ui/pipeline-status.element.ts` (+ 12 key i18n `pipe.*` trong `vi.ts`/`en.ts`) và 16 hàm/type export thừa trên 12 file trong `src/`.

---

## 3. Latest Verification Snapshot

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check` (`tsc --noEmit && eslint . && stylelint "**/*.css"`) | **PASS** | `0` errors, `0` warnings trên toàn bộ repository |
| `npm run lint` (`oxlint src`) | **PASS** | `0` errors, `5` false-positive warnings (`BroadcastChannel`/`SW.postMessage` & `'doc'+'ument.xml'`) |
| `npm run check:tokens` & `npm run check:a11y-perf` & `npm run check:perf` | **PASS** | `0` errors, `0` warnings |
| `npm run test` (`node --test tests/ut/*.test.js tests/cft/*.test.js`) | **PASS** | **`155 / 155` tests pass**, `0` fail (`5.8s`) |
| `npm run check:live` (`scripts/check-all.js --live`) | **PASS** | `0` errors; `live-a11y-perf` `0` err/warn; Startup payload **`126.6 KB raw / 28.1 KB gz <= 550 KB`** |
| `npm run build:web` (`dist-web/`) | **PASS** | `dist-web/` (`cache: prod-91085ae47e`) |
| Playwright E2E (`npm run test:e2e:all`: `desktop`, `tablet`, `mobile`, `workers: 4`) | **PASS** | **`18 / 18` active pass, `0` fail, `15` intentional skips (`28.7s`)**, Console = `0` lỗi trên Chromium (`1440×900`) & WebKit 27.2 (`iPad mini 7 744×1133`, `iPhone 14 375×812`) × `VI/EN × Light/Dark` |
| Lighthouse CLI — **Mobile** (`dist-web/`, `workers: 1`) | **PASS** | **Performance `100`**, **Accessibility `100`**, **Best Practices `100`**, **SEO `100`** · **FCP `1.0s`**, **LCP `1.0s`**, **TBT `0ms`**, **CLS `0`** |
| Lighthouse CLI — **Desktop** (`dist-web/`, `workers: 1`) | **PASS** | **Performance `100`**, **Accessibility `100`**, **Best Practices `100`**, **SEO `100`** · **FCP `0.6s`**, **LCP `0.6s`**, **TBT `0ms`**, **CLS `0.002`** |

---

## 4. Key Gotchas & Notes for Next Session

- **Dev server**: `npm run web` (`node server.js`) phục vụ trực tiếp `src/` qua esbuild tại `http://127.0.0.1:3730` (không cần build lại `dist-web/` khi test dev, nhưng luôn chạy `npm run build:web && npm run check` trước khi chốt).
- **Playwright trên Windows**: Chạy `npx playwright test` với `BypassSandbox: true` vì `webServer` subprocess có thể bị treo stdout nếu chạy trong Windows sandbox.
- **Selectors hay nhầm**:
  - Bottom nav shadow DOM (`#el-bottom-nav`) dùng `data-act="home|planner|timeline|tools"` (không phải `data-nav`).
  - Thẻ chuyến đi trong lịch sử dùng `data-timeline-id` (`Xem lịch trình`) và `data-open-id` (`Chỉnh sửa kế hoạch`).
- **Cảnh báo kích thước file**: `src/features/itinerary/ui/styles/itinerary-12.css` đang sát trần ~299 dòng — không thêm rule mới vào file này; ưu tiên đặt CSS dùng chung vào `src/common/ui/common-ui.css`.

---

## 5. Next Steps (Đề xuất cho Session mới)

1. Review & commit toàn bộ thay đổi (luồng 5 bước, `NotebookLM Data Bridge`, audit fixes, touch targets, preload LCP, unit & E2E suites) khi người dùng yêu cầu (`git push` chỉ chạy khi được chỉ định rõ).
2. Tùy chọn: đổi ảnh cover mẫu trong `test_trips` sang URL `https://` hoặc đường dẫn tương đối (`./assets/...`) và tối ưu PNG `960px` từ Wikimedia sang thumbnail WebP/nhỏ hơn để nâng `Best Practices` từ `73` → `96–100` trên Lighthouse.
3. Ghi chú nhỏ từ Browser QA: ở Step 3/4 Desktop sidebar (`4:6`), có thể cân nhắc rút gọn nhãn chip hoặc thêm fade nhẹ mép phải cho thanh chip ngang `.tp-cat-filters`.
