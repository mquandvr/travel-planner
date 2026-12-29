# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-29 07:15 +07:00`
- **Trạng thái hiện tại:** `IDLE — Hoàn tất Phiên 24: Unified Desktop Workspace Shell cho 5 bề mặt (Step 2-5 & #timeline)`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- *(Trống — sẵn sàng nhận nhiệm vụ mới.)*

---

## 2. Completed Work

### Phiên 24: Chuẩn Hóa Unified Desktop Workspace Shell Cho 5 Bề Mặt (`2026-12-29`, DONE)
- **Shared Desktop Workspace Shell & Isolated Desktop CSS (`src/common/ui/desktop-workspace-shell.helper.ts`, `src/common/index.ts`, `src/app/platform/ui-desktop/desktop-workspace.css`, `src/app/platform/ui-desktop/desktop-shell.css`, `src/app/platform/ui-desktop/desktop.shell.ts`, `src/common/ui/split-map-shell.helper.ts`):**
  - Chuẩn hóa hệ tọa độ Desktop (`html[data-platform="desktop"]`, `>= 1200px` ONLY; giữ nguyên 100% Tablet `834×1194` & Mobile `375×812`): Vùng A Top Bar 1 hàng (`48–54px`, input tìm kiếm `flex: 1` căn sát trái, mọi nút/select/counter/toggle `white-space: nowrap; flex-shrink: 0; height: 34px`), Vùng B Filter Strip ẩn hoàn toàn ở List Mode Step 2/3/4 và trải `100%` ở Split-Map & Step 5, List Mode `260px + 1fr` (`gap: 20px`) hoặc `max-width: 1120px` (Step 5 & `#timeline`), Split-Map `4:6` (`minmax(400px, 4fr) minmax(0, 6fr); gap: 16px`), ẩn nút đóng bản đồ trùng lặp trên map canvas khi đã có ở Vùng A (`hideCloseBtn`).
- **Đồng Bộ 5 Bề Mặt (`src/features/hotel/ui/hotel-desktop-toolbar.renderer.ts`, `hotel-list.renderer.ts`, `place-filter-bar.helper.ts`, `place-category-picker.renderer.ts`, `itinerary-map-tab.renderer.ts`, `itinerary-map-tab-sections.renderer.ts`, `itinerary-days.renderer.ts`, `bind-hotels.ts`, `bind-timeline.ts`, `bind-split-drawer.helper.ts`, `bind-shell-delegation.helper.ts`, `render-maps.helper.ts`):**
  - Step 2/3/4 dùng chung Vùng A full-width đồng tọa độ (`left: 29px, right: 1401px` tại `1440×900`) phía trên `260px + 1fr` List Mode & `4:6` Split-Map; Step 5 gộp pill Ngày + tìm nhanh + `+ Thêm điểm` + `Tối ưu`/`Áp dụng` + toggle Map vào Vùng A và bổ sung chip `Chưa xếp ngày` (`unassigned`); `#timeline` Desktop ẩn 2 tab mobile `Lịch trình | Bản đồ`, mở sẵn đồng thời List `40%` + Map `60%` và click mốc giờ highlight + focus thẳng lên bản đồ phải.
- **Kiểm Chứng Chrome DevTools, UT & Playwright E2E (`tests/ut/desktop-workspace-shell.test.js`, `tests/e2e/desktop-workspace-shell.spec.ts`):**
  - **Chrome DevTools (`1440×900`, `1920×1080`, `834×1194`, `375×812`):** Cả 5 bề mặt đồng tọa độ `left: 29px, right: 1401px`, `maxBtnH = 34–38px <= 46px`, tỷ lệ Split-Map chính xác `543:815` (`0.40`, `735:1103` tại `1920px`), `#timeline` hiện đồng thời List + Map, Tablet/Mobile không hồi quy (`overflowX: 0`, Mobile chrome `23.8%–25.0% <= 42%`), `0` HTTP `>= 400`/`429`, `0` console error/warn.
  - **Tests & Docs:** Thêm UT `tests/ut/desktop-workspace-shell.test.js` (`100.00% L / 100.00% B / 100.00% F` cho `desktop.shell.ts` & `desktop-workspace-shell.helper.ts`, `100.00% L` cho `hotel-desktop-toolbar.renderer.ts` & `place-filter-bar.helper.ts`), thêm E2E `tests/e2e/desktop-workspace-shell.spec.ts`, cập nhật `docs/architecture.md`, `docs/shared-catalog.md`, `docs/domain-flows.md`.

### Phiên 22–23: Tóm Tắt Đã Hoàn Tất (`2026-12-29`, DONE)
- **Phiên 23 (`4bb1032`):** Geo-Fence (`<= 1.2 km` / `<= 300m` geosearch), `CACHE_VERSION = 7`, pipeline 2 tầng gom `4–5` ảnh thực tế duy nhất, thumbnail cột trái Split-Map (`104×88px` / `96×84px`) & carousel `<` `>` trên List Mode.
- **Phiên 22 (`7b4a41f`):** Home `<page-trips>` container `1280px`, lưới `auto-fill` 3–4/2–3/1 cột, cover `104px`, thẻ Desktop `<= 270px`.

### Phiên 18–21: Tóm Tắt Đã Hoàn Tất (`2026-12-28`, DONE)
- **Phiên 21 (`/test-logic` `/audit` `/audit-test`):** Chuẩn hóa `149` UT/CFT (`<= 300` dòng, `scan-tests.js: 0/0`), `464/464` UT PASS, `99.83% L` toàn repo.
- **Phiên 20 (`/unslop-anything` Lighthouse 100%):** Bản địa hóa thời tiết VI/EN (`localizeWeatherCondition()`), Lighthouse `100/100/100/100` (`LCP = 150 ms`, `CLS = 0.00`).
- **Phiên 19 (3-Tier Isolated Adaptive UI):** Phân tách `desktop` / `tablet` / `mobile` (`detectUiPlatform()`, Dynamic `import()`, Live Shell Swap không mất state RAM).
- **Phiên 18 (Skeleton-First, FIFO 100, Sidebar 2 Cột):** Vòng đời ảnh `'pending'|'loading'|'loaded'|'exhausted'`, giới hạn FIFO `100` mục bảo toàn `selected`, đồng bộ Sidebar 2 cột Khách sạn/Món ăn/Vui chơi.

### Tóm Tắt Các Phiên Trước Đã Hoàn Tất (`2026-12-21` → `2026-12-28`)
- **Phiên 1–17 (`2026-12-21` → `2026-12-28`):** Hệ thống `docs/*.md` + `check:docs`, hợp nhất `src/common/`, đồng bộ giá `0 ₫` delta, Lighthouse `CLS = 0.00`, Google Flights Protobuf `tfs=` & Hotel Maps stay deep-links, NotebookLM responsive dialog + Top-Layer `<tp-toast>`, 3-Tier Display (`List ↔ Split Map + Slide-Over Detail Drawer`) + Modal Scroll Lock, CARTO tile fallback, Wikimedia rate-limiter, non-blocking map area search, full-width List Mode & `#timeline` `100%` Schedule↔Map toggle.

---

## 3. Latest Verification Snapshot (`2026-12-29 07:15 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run lint`, `npm run check:docs` & `npm run check:all` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` + `oxlint src` `0/0` (303 files); `check:all` **`16/16 PASS`**; `check:docs` `0/0`; `check:perf` **`207.1 KB raw / 43.2 KB gz <= 550 KB`** |
| `npm test` & V8 Coverage | **PASS (`475/475`)** | `desktop.shell.ts` & `desktop-workspace-shell.helper.ts` **`100/100/100`**; `hotel-desktop-toolbar.renderer.ts` & `place-filter-bar.helper.ts` **`100.00% L`**; `test:coverage:domain` **`100.00% L \| 99.43% B \| 99.66% F`** |
| Playwright E2E 3-Platform (`desktop`/`tablet`/`mobile`) | **PASS (`98/98`)** | Toàn bộ 12 spec 3-platform (`28` skipped theo platform, `0` fail) gồm `tests/e2e/desktop-workspace-shell.spec.ts` & `split-map-drawer-scroll-lock.spec.ts` |
| Chrome DevTools Live QA (5 bề mặt Desktop + Tablet/Mobile) | **PASS (`100%`)** | Desktop `1440×900` & `1920×1080`: Vùng A đồng tọa độ (`left: 29, right: 1401`), `4:6` (`543:815` / `735:1103`), `maxBtnH <= 38px`, `#timeline` đồng thời List + Map; Tablet/Mobile `0` hồi quy, `0` HTTP `>= 400`/`429`, `0` console err/warn, `0px` overflow |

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
