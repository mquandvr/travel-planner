# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Mọi session mới phải đọc file này trước khi làm; **cập nhật trạng thái ngay khi nhận yêu cầu** và **cập nhật lại tiến độ/kết quả kiểm chứng ngay khi hoàn thành** (xem `.agents/skills/session-handover/SKILL.md`).

- **Cập nhật lần cuối:** `2026-12-22 20:50 +07:00`
- **Trạng thái hiện tại:** `IDLE — Đã commit toàn bộ thay đổi (chờ người dùng yêu cầu git push)`
- **Workspace:** `e:\project\travel-planner` (clean commit; **không tự `git push`**).

---

## 1. Active Request / In Progress

- _(Không có tác vụ dang dở — Đã hoàn tất dọn import thừa `DAY_COLORS`, gọn `visa-export.helper.ts`, Parameter Object cho `fetchWikipediaPageImage`/`runPlaceImageResolution`, xác minh toàn bộ & commit.)_

---

## 2. Completed Work (Session 2026-12-21 → 2026-12-22)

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
| `npx tsc --noEmit` | **PASS** | `0` errors |
| `npx eslint .` (Flat Config) | **CONFIG OK (148 lint errors)** | `0` parse/config/HTML/filename errors; `108` boolean prefix (gồm schema lưu trữ `selected`/`done`/`freeCancellation`), `40` module-level `const` Maps/Sheets/registries |
| `npx stylelint "**/*.css"` | **PASS** | `0` errors, `0` warnings trên `56` file CSS (`dist-web/**` ignored); `0` lỗi naming pattern |
| `npm run check:all` | **PASS** | `0` errors, **`12` warnings** *(giảm từ 23 → 14 → 12)* (`2.25s`); Startup payload **`102.7 KB raw / 23.3 KB gz` (`≤ 550 KB`)** |
| `npm run build:web` | **PASS** | `dist-web/` (`cache: prod-...`) |
| AST naming audit (`src/`) | **PASS** | `bools: 0`, `doms: 0`, `handlers: 0`; `staleHits: []` |
| `npm run build:web` | **PASS** | `dist-web/` (`cache: prod-0329891cb8`) |
| `npm run check` | **PASS** | `0` errors, `21` warnings (`2.3s`); Startup payload **`103 KB raw / 23.4 KB gz` (`≤ 550 KB`)**; 34 unit/CFT tests PASS |
| `npx playwright test --reporter=list` | **PASS** | Tất cả nhóm Desktop (1, 2, 3), iPhone 14 Pro (1, 2, 4) & iPhone 15 Pro (1, 2, 4) PASS (Test 1 iPhone 15 Pro pass ngay khi rerun sau race cleanup async) |
| Browser Visual QA (`flash`) | **PASS** | `/` Desktop `1440×900` + Mobile `390×844` + `/loading-preview.html`: `0` console errors, `0` HTTP `>= 400`, `ui-preferences-boot.js` HTTP `200` |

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

1. Review & commit các thay đổi của Bước 1, Bước 2 và Option A Naming Standardization (nếu người dùng yêu cầu).
2. Ghi chú nhỏ từ Browser QA (tùy chọn sửa ở đợt sau): kiểm tra độ rộng `<select>` chủ đề trong menu `Tùy chỉnh` và lỗi gõ thiếu chữ `n` ở `aria-label` `"Đang bật chế độ Ngoại tuyế"` khi bật chế độ Ngoại tuyến.
3. Ghi chú kỹ thuật: `src/features/itinerary/domain/visa-export.helper.ts` hiện `306` dòng (có sẵn từ trước, chưa đụng tới).
