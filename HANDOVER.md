# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-29 06:58 +07:00`
- **Trạng thái hiện tại:** `IDLE — Hoàn tất Phiên 26: Local LottieFiles Image Skeleton Shimmer + Chuẩn hóa Nights & Hạng sao 4★ Thẻ Khách Sạn`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- *(Trống — sẵn sàng nhận nhiệm vụ mới.)*

---

## 2. Completed Work

### Phiên 26: Local LottieFiles Image Skeleton Shimmer & Hotel Card Nights/Stars (`2026-12-29`, DONE)
- **Local LottieFiles Image Skeleton (`src/assets/skeleton/skeleton-loading.lottie.json` `~1.7 KB`, `trip-skeleton-player.ts`, `trip-skeleton-player.css`, `image-progressive-loader.css`, `image-fallback.helper.ts`):**
  - Tải và trích xuất trực tiếp mẫu Free Lottie Simple License từ `lottiefiles.com/free-animations/skeleton-loading` (`HWxeBrxRjE` diagonal shimmer sweep + `iRhnJc4lOc` minimalist mountain-sun photo frame), đóng gói 100% local offline trong `src/assets/skeleton/skeleton-loading.lottie.json` (`0` runtime dependencies, `0` CDN request ra `lottiefiles.com`).
  - Nâng cấp `<trip-skeleton-player>` hỗ trợ `stage`/`image`/`thumb`/`media-thumb`, icon khung ảnh núi & mặt trời căn giữa tỷ lệ 1:1 (không méo hình trên mọi khung `88×88px`, `104×88px`, `196×132px`, `16/10` Bento), sóng shimmer chéo GPU `transform`/`opacity` `60fps`, tương thích Light/Dark tokens (`#f3f0e9` / `#171f26`), dừng animation và dọn listener `matchMedia` khi `prefers-reduced-motion: reduce` hoặc unmount/onload (`CLS = 0.00`).
  - Bổ sung `.tp-hotel-compact-media` & `.tp-drawer-bento-tile` vào `MEDIA_CONTAINER_SELECTOR` và gắn `<trip-skeleton-player>` đồng bộ lên mọi bề mặt ảnh (Khách sạn List/Split-Map, Món ăn, Vui chơi, Lập lịch trình, Lịch trình chi tiết, Detail Drawer Bento, Map Popup).
- **Chuẩn hóa Số Đêm Lưu Trú & Hạng Sao Khách Sạn (`datetime.helper.ts`, `hotel-list.renderer.ts`, `hotel-card.renderer.ts`, `hotel-map-popup.renderer.ts`, `hotel-card.css`, `trip-place-detail-drawer.renderer.ts`, `budget-detail.helper.ts`, `place-detail.helper.ts`, `lazy-itinerary.ts`, `server/`):**
  - Hợp nhất `resolveStayNights(req)` ưu tiên UTC `returnDate - departDate` (VD `03/01 -> 06/01` = `3` đêm, `2.184.000 × 3 = 6.552.000 ₫`, khớp `0 ₫` delta giữa thẻ khách sạn & ngân sách) và `formatHotelStars()` chuẩn hóa số trơn `"4"` thành `"4★"` (`white-space: nowrap; flex-shrink: 0;`).
- **Tests & Docs (`tests/ut/skeleton-player-and-placeholders.test.js`, `tests/ut/data-truthfulness-audit.test.js`, `docs/shared-catalog.md`):**
  - Toàn bộ `9/9` module sửa đổi đạt **`100.00% L / 100.00% B / 100.00% F`** (`481/481` UT/CFT PASS); E2E `offline-skeleton-placeholder` & `desktop-workspace-shell` PASS `19/19` trên cả 3 platform (`desktop`, `tablet`, `mobile`).

### Phiên 25: Tổng Thanh Tra Kép Bố Cục Hình Học & Sự Thật Dữ Liệu Từng Dòng (`2026-12-29`, DONE)
- Sửa 7 nhóm lỗi dữ liệu (tách số nhà `"3 3 9"`, dịch cụt Hán tự, trùng tọa độ 4 JI Hotel Thượng Hải, lọc ảnh v8, vai trò khách sạn & không lặp điểm/chồng giờ trên `#timeline`, count parity theo khu vực, stay-aware Hotel Popup deep link) + khóa UT/E2E (`da54f90`).

### Phiên 22–24: Tóm Tắt Đã Hoàn Tất (`2026-12-29`, DONE)
- **Phiên 24 (`9ba580d`):** Unified Desktop Workspace Shell cho 5 bề mặt (Vùng A đồng tọa độ, List `260px + 1fr`, Split-Map `4:6`, `#timeline` đồng thời List + Map, giữ nguyên Tablet/Mobile).
- **Phiên 23 (`4bb1032`):** Geo-Fence (`<= 1.2 km` / `<= 300m`), gom `4–5` ảnh thực tế duy nhất, thumbnail cột trái Split-Map & carousel `<` `>`.
- **Phiên 22 (`7b4a41f`):** Home `<page-trips>` container `1280px`, lưới `auto-fill` 3–4/2–3/1 cột, cover `104px`, thẻ Desktop `<= 270px`.

### Phiên 1–21: Tóm Tắt Đã Hoàn Tất (`2026-12-21` → `2026-12-28`, DONE)
- 3-Tier Isolated Adaptive UI (`desktop`/`tablet`/`mobile`) + Live Shell Swap, Lighthouse `100/100/100/100`, Skeleton-First image loading, FIFO `100` cap, `0 ₫` delta budget math, Google Flights Protobuf `tfs=`, NotebookLM Bridge, CARTO tile fallback, Keep-Alive 4 trang & `docs/*.md` + `check:docs`.

---

## 3. Latest Verification Snapshot (`2026-12-29 06:58 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run lint`, `npm run check:docs`, `npm run check:all` & `npm run build:web` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` + `oxlint src` `0/0`; `check:all` **`16/16 PASS`**; `check:docs` `0/0`; `check:perf` **`208.6 KB raw / 43.6 KB gz <= 550 KB`** |
| `npm test` & V8 Coverage | **PASS (`481/481`)** | **`9/9` file sửa đổi đạt `100.00% L / 100.00% B / 100.00% F`** (`trip-skeleton-player.ts`, `datetime.helper.ts`, `image-fallback.helper.ts`, `trip-place-detail-drawer.renderer.ts`, `hotel-card.renderer.ts`, `hotel-list.renderer.ts`, `hotel-map-popup.renderer.ts`, `budget-detail.helper.ts`, `place-detail.helper.ts`); `test:coverage:domain` **`100.00% L \| 99.42% B \| 99.66% F`** |
| Playwright E2E 3-Platform (`desktop`/`tablet`/`mobile`) | **PASS (`19/19`)** | `offline-skeleton-placeholder.spec.ts` (`VI/EN × Light/Dark`) + `desktop-workspace-shell.spec.ts` (`0` fail, `0` console err/warn) |
| Chrome DevTools Live QA (`http://localhost:3730`, Slow 4G) | **PASS (`100%`)** | Lottie skeleton local (`GET /assets/skeleton/skeleton-loading.lottie.json [200]`), **`0` request `lottiefiles.com`**, diagonal shimmer + mountain-sun emblem mượt trên Light & Dark (`1440×900` & `375×812`), `0` console err/warn, `0px` overflow |

---

## 4. Key Gotchas & Notes for Next Session

- **Windows case-insensitive filesystem:** Kiểm tra case trong git khi đổi tên file chỉ khác chữ hoa/thường để tránh lệch trên Linux CI.
- **Doc-Drift Gate (`npm run check:docs`):** Mọi thay đổi file/luồng được trích dẫn trong `AGENTS.md`, `HANDOVER.md`, `docs/*.md`, hoặc `.agents/skills/*/SKILL.md` phải reverse-sync ngay trong cùng phiên.
- **Single Source of Truth:** Tái sử dụng `src/common/place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>` (chặn trùng lặp bởi `scripts/checks/check-patterns.js`).

---

## 5. Next Steps — Phase Next (Backlog)

1. **Xử lý 10 cảnh báo `srp-file-size` (`271–289` dòng)** từ `scripts/checks/check-rules.js` (vd `dom-morph.helper.ts`, `trip-media-gallery.ts`, `app-bottom-sheet.styles.ts`, `user-guide.dialog.ts`, `osm-places.api.ts`, `bind-add-place.ts`, `map-offline-ui.helper.ts`, `notebook-json-coerce.helper.ts`, `notebook-schema.types.ts`, `place-image-providers.helper.ts`).
2. **Tách các file CSS sát trần 300 dòng:** `src/common/ui/common-ui.css`, `src/features/hotel/ui/styles/hotel-split-map.css`, `src/features/itinerary/ui/styles/itinerary-shell.css`, `src/common/ui/action-cluster.css`, `src/features/hotel/ui/styles/hotel-pinned.css`.
