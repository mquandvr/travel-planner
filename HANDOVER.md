# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-29 06:52 +07:00`
- **Trạng thái hiện tại:** `IDLE — Hoàn tất Phiên 23: Geo-Fence 4–5 ảnh thực tế, loại bỏ 100% ảnh rác/sai quốc gia & thêm thumbnail cột List Split-Map`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- *(Trống — sẵn sàng nhận nhiệm vụ mới.)*

---

## 2. Completed Work

### Phiên 23: Geo-Fence 4–5 Ảnh Thực Tế, Diệt 100% Ảnh Rác & Bổ Sung Thumbnail Cột List Split-Map (`2026-12-29`, DONE)
- **Khóa Tọa Độ (`Geo-Fence`), Chống Ảnh Rác & Tăng `CACHE_VERSION` (`src/services/place-image-cache.helper.ts`, `src/common/ui/place-image-query.helper.ts`, `src/common/ui/place-image-relevance.helper.ts`, `src/common/ui/place-image-relevance.data.ts`):**
  - Bump `CACHE_VERSION = 7` (`tp_place_image_cache_v7` / `travel-planner-image-cache-v6`) tự động vô hiệu hóa toàn bộ cache ảnh bẩn cũ.
  - Trích xuất tên bản địa gốc (`(上海明天广场JW万豪酒店)`, `name:zh/ja/ko`) + tên tiếng Anh (`name:en`), cấm query tiếng Việt dịch máy / fallback tên thành phố lên `vi.wikipedia.org` cho điểm nước ngoài.
  - Khóa cứng Geo-Fence (`<= 1.2 km` chung, `<= 800m` bài Wikipedia, `<= 300m` geosearch), chặn mâu thuẫn khác thành phố (`hasWrongCityContradiction`), lọc kích thước/tỷ lệ (`>= 200×140`, `0.45–3.2`), blacklist `.svg/.gif/.tif`, `corgi/dog/pet/painting/logo/rega/ubnd/kindergarten/mam_non/html_m*`, và khử trùng lặp URL + filename gốc (`extractCanonicalMediaFilenameKey()`).
- **Pipeline 2 Tầng Gom `4–5` Ảnh Duy Nhất (`src/services/place-image-commons.helper.ts`, `src/services/place-image-wiki-providers.helper.ts`, `src/services/place-image-providers.helper.ts`, `src/services/place-image-runner.helper.ts`, `src/services/place-image.helper.ts`, `src/services/wikimedia-batch-images.helper.ts`, `src/features/itinerary/ui/controllers/place-image-sync.controller.ts`):**
  - Nâng `TARGET_GALLERY_PHOTOS = 5`, `MIN_GALLERY_PHOTOS = 4`; Tầng 1 gom Commons Category (`P373` + `list=categorymembers` -> batch `titles=`) + Wikidata `P625` Geo-Fence + Wikipedia `en`/`zh` `prop=images`; Tầng 2 gom Tight Geosearch (`120m` → `250m` danh thắng) & Mapillary (`80m`, góc `compass_angle >= 40°`). Guard `enrichSinglePlaceImage` không làm rụng Mobile Map Sheet khi đang mở.
- **Thumbnail Cột List Split-Map & Carousel `<` `>` List Mode (`src/features/hotel/ui/hotel-card.renderer.ts`, `src/features/hotel/ui/styles/hotel-compact-card.css`, `src/features/hotel/ui/styles/hotel-split-map.css`, `src/common/ui/trip-place-card.ts`, `src/common/ui/trip-place-card.css`, `src/common/ui/split-map-shell.css`, `src/features/hotel/ui/hotel-map-popup.renderer.ts`, `src/features/map/ui/trip-map.renderer.ts`):**
  - Mọi thẻ cột trái Split-Map hiện thumbnail khóa cứng `aspect-ratio` (`104×88px` Khách sạn, `96×84px` Món ăn/Vui chơi/Map, `CLS = 0.00`, skeleton shimmer khi tải) + badge số ảnh (`5 ảnh`); Map Popup hiển thị `maxThumbs: 5`; List Mode thêm mũi tên `<` `>` duyệt nhanh không lồng `<button>`; sửa nút `.tp-btn-toggle-map` 1 dòng gọn.
- **Kiểm chứng Chrome DevTools, UT & Playwright E2E:**
  - **Chrome DevTools (`http://localhost:3730`, Thượng Hải Step 2/3/4):** `JW Marriott`, `Park Hotel Shanghai (Khách sạn Thượng Hải Trường / 上海国际饭店)`, `Nanxiang Steamed Bun`, `The Bund`, `Yu Garden`, `Crowne Plaza` đều gom đủ `5/5` ảnh thực tế đúng địa điểm (`badCount: 0`, `0%` Corgi/Polish Bund/UBND/Kindergarten/Tokyo/1871 map), thumbnail Split-Map `104×88px` & `96×84px`, `0` HTTP `429`, `0` console err/warn, `0px` overflow (`1440×900`, `834×1194`, `375×812`).
  - **Tests:** Thêm `tests/ut/geo-fenced-multi-photo.test.js` (`472/472` UT PASS, `scan-tests.js: 0/0`, `test:coverage:domain` **`100.00% L`** cho `place-image-*.ts` & `hotel-card.renderer.ts` `100/100/100`), bổ sung E2E Split-Map thumbnails trong `tests/e2e/adaptive-three-platform-shell.spec.ts` (**97/97 active E2E PASS**, `0` fail).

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

### Phiên 18–21: Tóm Tắt Đã Hoàn Tất (`2026-12-28`, DONE)
- **Phiên 21 (`/test-logic` `/audit` `/audit-test`):** Chuẩn hóa `149` UT/CFT (`<= 300` dòng, `scan-tests.js: 0/0`), `464/464` UT PASS, `99.83% L` toàn repo.
- **Phiên 20 (`/unslop-anything` Lighthouse 100%):** Bản địa hóa thời tiết VI/EN (`localizeWeatherCondition()`), Lighthouse `100/100/100/100` (`LCP = 150 ms`, `CLS = 0.00`).
- **Phiên 19 (3-Tier Isolated Adaptive UI):** Phân tách `desktop` / `tablet` / `mobile` (`detectUiPlatform()`, Dynamic `import()`, Live Shell Swap không mất state RAM).
- **Phiên 18 (Skeleton-First, FIFO 100, Sidebar 2 Cột):** Vòng đời ảnh `'pending'|'loading'|'loaded'|'exhausted'`, giới hạn FIFO `100` mục bảo toàn `selected`, đồng bộ Sidebar 2 cột Khách sạn/Món ăn/Vui chơi.

### Tóm Tắt Các Phiên Trước Đã Hoàn Tất (`2026-12-21` → `2026-12-28`)
- **Phiên 1–17 (`2026-12-21` → `2026-12-28`):** Hệ thống `docs/*.md` + `check:docs`, hợp nhất `src/common/`, đồng bộ giá `0 ₫` delta, Lighthouse `CLS = 0.00`, Google Flights Protobuf `tfs=` & Hotel Maps stay deep-links, NotebookLM responsive dialog + Top-Layer `<tp-toast>`, 3-Tier Display (`List ↔ Split Map + Slide-Over Detail Drawer`) + Modal Scroll Lock, CARTO tile fallback, Wikimedia rate-limiter, non-blocking map area search, full-width List Mode & `#timeline` `100%` Schedule↔Map toggle.

---

## 3. Latest Verification Snapshot (`2026-12-29 06:52 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run lint` & `npm run check:all` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` + `oxlint src` `0/0`; `check:all` **`16/16 PASS`**; `check:docs` `0/0`; mọi file mới/sửa `<= 270` dòng |
| `scan-tests.js`, `npm test` & V8 Coverage | **PASS (`472/472`)** | `scan-tests.js`: **`0` err, `0` warn** (`150` UT/CFT + `11` E2E); `test:coverage:domain` **`100.00% L`** trên `place-image-*.ts` & `hotel-card.renderer.ts` `100/100/100` |
| Playwright E2E 3-Platform (`desktop`/`tablet`/`mobile`) | **PASS (`97/97`)** | Toàn bộ 11 spec 3-platform (`26` skipped theo platform, `0` fail) kèm Split-Map left-column thumbnails trên Step 2 & Step 3 |
| Chrome DevTools Live QA (`#planner` Thượng Hải, 3 viewports) | **PASS (`100%`)** | `v7` cache, `badCount: 0`, `5/5` ảnh thực tế cho `JW Marriott`, `Park Hotel`, `Nanxiang`, `The Bund`, `Yu Garden`, `Crowne Plaza`; `104×88px` & `96×84px` Split-Map thumbs; `0` HTTP `429`, `0` console err/warn, `0px` overflow |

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
