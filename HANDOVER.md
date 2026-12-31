# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-31 22:35 +07:00`
- **Trạng thái hiện tại:** `IDLE — Hoàn tất Phiên 34: Khóa cố định toàn trang (Full-Viewport Lock 100dvh) cho màn hình Nhập Excel/CSV, Tải Mẫu & Prompt AI trên Mobile (<= 768px), tách 3 Tab Panel độc lập, Footer ghim đáy, 100% V8 Coverage & Playwright WebKit/Chromium E2E PASS`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- *(Trống — sẵn sàng nhận nhiệm vụ mới.)*

---

## 2. Completed Work

### Phiên 34: Full-Viewport Lock (`100dvh`) & Tách 3 Tab Panel cho Dialog Nhập Excel/CSV & Prompt AI (`2026-12-31`, DONE)
- **Tách hẳn 3 Tab Panel độc lập & Footer hành động ghim đáy:** Cập nhật `src/features/trip-history/ui/history-import-dialog.renderer.ts` (`158L`) và `history-import-dialog.lazy.ts` (`218L`, gọt 6 dead-branch `||` dự phòng) để render duy nhất tab đang active dưới dạng `<section class="tp-imp-panel" role="tabpanel">` kèm `aria-controls`/`aria-labelledby`, reset `scrollTop = 0` khi chuyển tab, gắn `tp-imp-viewport-lock` + `data-viewport-lock="mobile-sheet"`, và tách nút `#btn-imp-confirm-save` ra `<footer class="tp-imp-dlg-foot">` ghim đáy khi có bản xem trước.
- **Khóa khung toàn trang Mobile (`<= 768px` & `html[data-platform="mobile"]`) + Chống tràn ngang:** Viết lại `src/features/trip-history/ui/history-import-dialog.css` (`209L`), cập nhật `src/common/ui/modal-scroll-lock.css` & `src/app/platform/ui-mobile/mobile-shell.css`: khóa `<dialog[open]>` `position: fixed; inset: 0; width: 100%; height: 100dvh; max-width: 100vw; overflow: hidden; overflow-x: clip; overscroll-behavior: none;` kèm `env(safe-area-inset-top/bottom)`, khóa cuộn nền `:has(dialog.tp-hist-import-dialog[open])` (`overflow: clip`, `touch-action: none`), ghim cố định Header + 3 Tab (`flex-shrink: 0`, tap target `>= 44×44px`, bổ sung đủ base style `.tp-pill` cho `#home` Light/Dark), vùng cuộn nội bộ duy nhất `.tp-imp-dlg-body` (`flex: 1 1 auto; min-height: 0; overflow: clip auto; overscroll-behavior-y: contain; touch-action: pan-y`), và đặt `width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; overflow-wrap: anywhere` trên toàn bộ thẻ Preview, `textarea`, `input`, nút & badge.
- **Kiểm thử V8 100% & Playwright WebKit/Chromium E2E:** Mở rộng `tests/cft/history-import-dialog.test.js` (`201L`), tạo `tests/cft/history-import-dialog-interactive.test.js` (`277L`) và `tests/e2e/history-import-mobile-lock.spec.ts` (`224L`), đồng bộ `docs/architecture.md`.

### Phiên 33: Chống giật ngược Bản đồ (Anti-Snap-Back), Đệm Tile mượt & Compact Split-View `#timeline` (`2026-12-31`, DONE)
- **Khóa bảo vệ tương tác người dùng & bảo toàn Viewport `#timeline`:** Bổ sung `buildMapViewportContextKey()`, `_isUserControlled`, `_hasPendingRenderAfterDrag`, `isUserControlled()`, `resetViewportControl()` trong `src/features/map/ui/trip-map.base.ts` + `trip-map.element.ts` và `_timelineMapView` trong `itinerary-view.element.ts` / `render-maps.helper.ts` / `bind-timeline.ts` / `bind-split-drawer.helper.ts` / `plan-state.controller.ts`. Mọi đợt re-render phụ, cập nhật cache offline, hay `ResizeObserver` (`invalidateSize({ pan: false })`) tuyệt đối không ghi đè tâm bản đồ người dùng đã kéo; đồng bộ hoãn render khi `_isDragging === true` và cập nhật tiến độ precache tại chỗ (`updateOfflineToolbarInPlace`) trên cả `TripMapElement` & `HotelMapElement`. Thêm icon SVG + highlight `.is-reset-ready` (`map.resetDayBounds`) cho `#btn-map-fit`, mở rộng `minZoom = 6` và bọc kinh độ/vĩ độ toàn cầu `[-85..85] / [-180..180]`.
- **Chống lộ ô xám & nháy tile khi Pan/Zoom:** Tách `src/features/map/ui/map-tile-layer.helper.ts` (`TILE_KEEP_BUFFER = 2` vòng đệm xung quanh viewport, `draggable="false"`, `decoding="async"`, `getCachedTileObjectUrlSync()` đọc RAM tức thì trước khi fallback IndexedDB → online tile); nâng cấp `src/common/ui/dom-morph.helper.ts` (`isSameMapTile`) bảo toàn `src`/`data-tile-*`/trạng thái hiển thị của `.tp-map-tile` theo `data-tile-key` khi morph; thêm `.tp-map-tile[hidden] { display: none }` & `transition: none` trong `trip-map-stage.css`.
- **Compact Edge-to-Edge Split-View `#timeline` & vá đè nút Mobile:** Nới rộng container Desktop Split-View (`max-width: min(1680px, 100%)`, `padding: 0 12px 12px` trong `desktop-shell.css`), kéo sát 2 cột (`minmax(400px, 44%) minmax(0, 1fr)`, `gap: 10px`, cao `calc(100dvh - 184px)` trong `desktop-workspace.css`), tinh gọn padding thẻ ngày/timeline, đẩy `.tp-map-legend-float` lên trên `.tp-map-area-bar` (`trip-map-legend.css`), tăng vùng chạm Mobile (`trip-place-actions.css`), và đẩy `.tp-map-controls` xuống `top: 56px` / giới hạn `.tp-map-offline-bar` khi có nút nổi `× Đóng bản đồ` (`trip-map-stage.css`, `trip-map-offline.css`).
- **Bộ test hồi quy V8 100%:** Tạo `tests/ut/map-drag-guard-and-tiles.test.js` (`283L`), `hotel-map-drag-and-tile-idb.test.js` (`208L`), `render-maps-viewport-sync.test.js` (`180L`), `bind-timeline-and-place-actions.test.js` (`238L`) và cập nhật `trip-map-element-and-base.test.js` (`195L`).

### Phiên 32: Single-Ledger Budget, Multi-City Map/Timeline Fixes & Lazy Excel/CSV/AI Importer (`2026-12-31`, DONE)
- **Single-Ledger Budget & vá 2 lỗi tính đúp:** Sửa `bilingual-dynamic.generator.ts` & `bilingual-catalog.service.ts` bảo toàn `estimatedNightlyVnd === 0` (`Wanhe Zhizhen Hotel` giữ `0 đ / Đã gồm Combo`, không fallback `+4.500.000 đ`); bổ sung `isInterCityRouteLeg()` / `resolveDayLocalTransit()` trong `transit-buffer.helper.ts`, `day-budget.helper.ts`, `budget-detail.helper.ts`, `route.helper.ts`, `trip-merge.controller.ts` (ưu tiên block nội đô, loại chặng `hsr`/`> 45 km`/liên tỉnh, mở rộng Metro sân bay `<= 60 km`). Tạo `budget-ledger.helper.ts` + `budget-ledger.renderer.ts` (gỡ `budget-fx-card.renderer.ts`) thay bố cục lặp 2 khúc thành 1 bảng duy nhất (3 KPI tổng quan + 5 nhóm gắn badge + thanh FX cuối panel + sửa inline khoản đã đặt), đồng bộ `0 ₫` Header Pill `#btn-toggle-budget-rail`.
- **History JSON Upsert, Multi-City Map, Transit Click Guard & `openHours`:** Thêm `deduplicateTripsById()` & `upsertImportedTrips()` (`data-transfer.ts`), RAM fallback cache khi `localStorage` đầy (`history.store.ts`), xóa tombstone & re-render tức thì (`boot-trip-history-events.ts`, `page-nav.ts`, `history-page.element.ts`). Tạo `timeline-map-route.helper.ts` (chuỗi tọa độ 4 tầng, thứ tự marker theo thời gian Ngày 5 `#1 Disneyland -> #2 Disneytown`, lọc chip khu vực theo `activeDay`) và gỡ lỗi văng về Thượng Hải >100/120km (`trip-map.base.ts`, `render-maps.helper.ts`). Chặn mở Split View rỗng khi click block di chuyển/sinh hoạt (`itinerary-days.renderer.ts`, `bind-shell-delegation.helper.ts`). Chặn cảnh báo giả `openHours` cho ghi chú tàu cuối/slot/hành lý (`timezone-hours.helper.ts`).
- **Lazy Excel/CSV Importer, Template & AI Prompt:** Tạo `csv-reader.ts`, `zip-reader.ts`, `xlsx-reader.ts` (`0` dependency, tải lazy qua `history-import-dialog.lazy.ts`), `spreadsheet-coords.helper.ts`, `spreadsheet-budget.helper.ts`, `spreadsheet-to-trip.mapper.ts` (đọc chuẩn 5-sheet `.xlsx` & multi-section `.csv`/Paste + GPS auto-map + Preview), `trip-template.helper.ts` (`.xlsx` 5-sheet & `.csv` UTF-8 BOM), `ai-prompt.helper.ts`, và nút gọn `#btn-hist-excel-ai` vừa 1 hàng trên Mobile `375×812`.

### Phiên 31: Nâng Cấp 7 Trục Nghiệp Vụ Chuẩn Thực Chiến & 3-Platform Live-Resize QA (`2026-12-31`, DONE)
- **Đa thành phố linh hoạt theo tuyến (Axis 1 & 4):** Mở rộng `city-intl.data.ts` (`86` thành phố) & `rail-network.data.ts` (`39` ga tàu thực tế đa vùng), tạo `nearby-cities.data.ts` + `nearby-cities.helper.ts` + `side-cities-picker.helper.ts` cho phép chọn tùy chọn thành phố nội địa lân cận ngay trên trang chủ (VD Thượng Hải → Tô Châu/Hàng Châu/Nam Kinh/Vô Tích; Tokyo → Hakone/Kyoto/Osaka; Seoul → Busan/Gyeongju...) và chỉ nạp ga/catalog/thời tiết đúng tuyến đã chọn. Thêm `transit-buffer.helper.ts` (`60p` HSR, `180p` bay quốc tế, `14:00` check-in / tủ đồ Metro `小铁/丰巢`, `metro`-first) và `lunar-calendar.helper.ts` (Âm lịch 2024–2032, cảnh báo Tết/Golden Week + sàn mùa đông Đông Trung Quốc `-2°C..11°C`).
- **Catalog Giang Nam, Copy bản địa `中文 / Amap` & Media Guard (Axis 2):** Tạo `server/yangtze-delta-data.js` đủ 14 quán ăn & điểm tham quan benchmark (chỉ nạp khi tuyến có chọn Tô Châu/Hàng Châu); giữ nút Copy chính 100% tiếng Anh, thêm nút phụ `[data-copy-local-addr]` (`中文 / Amap`) + sửa `buildAmapUrl()` dùng tên/địa chỉ Trung; thêm `trip-place-detail-meta.helper.ts` (`Last Entry`, `Booking Rule`, `Crowd Tip`); nâng `place-image.helper.ts` dùng `place.city || destination`, bổ sung `LANDMARK_ALIASES` & `FOOD_DISH_PROFILES` Giang Nam, nâng `CACHE_VERSION = 13`.
- **Live FX, Phần A/B Min-Max-Avg, Checklist đếm ngược & Hành lý (Axes 3, 5, 6):** Sửa `budget-detail.helper.ts` tôn trọng `hotel.stayNights` (giữ bất biến `0 ₫` delta); tạo `budget-fx.helper.ts` + `budget-fx-card.renderer.ts` (ô tỷ giá `CNY`/`USD` live, Phần A Đã đặt/Thanh toán/Chờ xuất vé vs Phần B Min/TB/Max + toggle trừ KS); `pre-trip-checklist.helper.ts` (mốc `T-15`/`T-12`/`T-7` theo `departDate` & đúng thành phố); `packing-advisor.helper.ts` + `packing-guide.renderer.ts` (hành lý theo nhiệt độ + Banner xung đột Máy bay `23kg` vs Tàu cao tốc TQ `<= 20kg / 130cm` & sạc dự phòng xách tay).
- **Export 8-Sheet XLSX liên kết FX, Visa Multi-City & CloudDB (Axis 7):** Nâng cấp `xlsx-writer.ts`, tách `xlsx-sheets.helper.ts` & `xlsx-budget-sheet.helper.ts` xuất đầy đủ công thức tham chiếu ô tỷ giá vàng live (`$C$2`, `$E$2`), Sheet Checklist & Hành lý; cập nhật `visa-export.helper.ts` theo `day.city` & KS từng thành phố; cập nhật `cloud-payload*.ts` bảo toàn trường mới trong trần `<= 140 KB`.
- **Vá 6 lỗi thực tế từ Browser QA 3 Platform + Live Resize:** Sửa tương phản chip `.tp-side-city-chip.is-active`, đồng bộ `interCityLegs` trong `server/demo-data.js`, sửa `handlePlatformShellSwap()` khôi phục 100% bố cục Desktop 2 cột sau co giãn `375 → 1440`, sửa wrap action thẻ & toolbar trên Tablet `834×1194` (`0` overlap) & Mobile `375×812` (`0` cắt mép trái/phải), đồng bộ Âm lịch `VI ↔ EN` và địa chỉ Tô Châu/Hàng Châu không dính `", Shanghai"`.

### Phiên 30: E2E User Journey Audit (3 nhóm tuyến) & Incident-to-Guard (`2026-12-29`, DONE)
- Khóa 6 ca ảnh lọt lưới mới (iNaturalist, MyPlate/Serbia, Geosearch KS/Play/Cafe, `CACHE_VERSION = 12`) và 100% V8 coverage (`505/505` PASS).

### Phiên 22–29: Tóm Tắt Đã Hoàn Tất (`2026-12-29`, DONE)
- Bento `1/N` sync 2 chiều, gỡ Lightbox Modal, Compound POI Splitter, Cross-Card Dedup Pool, Local LottieFiles skeleton, Data truthfulness audit, Unified Desktop Workspace Shell, Geo-Fence multi-photo & Home grid.

### Phiên 1–21: Tóm Tắt Đã Hoàn Tất (`2026-12-21` → `2026-12-28`, DONE)
- 3-Tier Isolated Adaptive UI (`desktop`/`tablet`/`mobile`) + Live Shell Swap, Lighthouse `100/100/100/100`, Skeleton-First image loading, FIFO `100` cap, `0 ₫` delta budget math, Google Flights Protobuf `tfs=`, NotebookLM Bridge, CARTO tile fallback, Keep-Alive 4 trang & `docs/*.md` + `check:docs`.

---

## 3. Latest Verification Snapshot (`2026-12-31 22:35 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run check:docs`, `npm run check:all` & `npm run build:web` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` `0/0`; `check:docs` `0/0`; `check:all` **`16/16 PASS`**; `check:perf` **`214 KB raw / 44.4 KB gz <= 550 KB`** (`prod-ebd106f48b`) |
| `npm test`, V8 Coverage & `scan-tests.js` | **PASS (`550/550`)** | `history-import-dialog.lazy.ts` & `history-import-dialog.renderer.ts` đạt **`100.00% L / 100.00% B / 100.00% F`** (`201L` & `277L`); `scan-tests.js` **`0` Errors \| `0` Warnings** trên `175` UT/CFT & `13` E2E |
| Playwright E2E (`WebKit Mobile 375×812 & 390×844`, `Chromium Desktop 1440×900`, `VI Light / EN Dark`) | **PASS (`6/6`)** | `history-import-mobile-lock.spec.ts` **4/4 PASS** (`0px` tràn ngang trên cả 3 tab & chuỗi CSV dài, `dialog` khóa kín `375×812`/`390×844`, nút `← Quay lại` & 3 tab `>= 44px`, Header/Tabs/Footer `Δ = 0px` & `window.scrollY Δ = 0px` khi cuộn `.tp-imp-dlg-body`, Desktop modal căn giữa `<= 745px`, `0` lỗi Console/Network); `split-map-drawer-scroll-lock.spec.ts` **2/2 PASS** *(Lưu ý: `chrome-devtools-mcp` không gắn được do máy chưa bật Chrome remote debugging)* |
| `scope_creep.py` | **PASS** | `0` API renames, `0` config edits, `0` new deps, `0` formatting-only files |

---

## 4. Key Gotchas & Notes for Next Session

- **Windows case-insensitive filesystem:** Kiểm tra case trong git khi đổi tên file chỉ khác chữ hoa/thường để tránh lệch trên Linux CI.
- **Doc-Drift Gate (`npm run check:docs`):** Mọi thay đổi file/luồng được trích dẫn trong `AGENTS.md`, `HANDOVER.md`, `docs/*.md`, hoặc `.agents/skills/*/SKILL.md` phải reverse-sync ngay trong cùng phiên.
- **Single Source of Truth:** Tái sử dụng `src/common/place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>` (chặn trùng lặp bởi `scripts/checks/check-patterns.js`).

---

## 5. Next Steps — Phase Next (Backlog)

1. **Tối ưu chiều cao chrome Mobile `#timeline` (`375×812`):** Hiện thẻ ngày đầu ở `y = 385px` (`47%` của `812px`); có thể thu gọn nhẹ padding thanh tiêu đề/pill ngày trên Mobile để đưa về `<= 340px` (`<= 42%`).
2. **Xử lý cảnh báo `srp-file-size` (`271–300` dòng)** trên các module cũ (`check:rules` warnings) & tinh chỉnh thanh filter Bước 5 trên desktop hẹp.
