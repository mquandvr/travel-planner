# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-29 06:35 +07:00`
- **Trạng thái hiện tại:** `IDLE — Hoàn tất Phiên 25: Tổng thanh tra kép Bố cục Hình học 3 Platform & Sự thật Dữ liệu Từng Dòng`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- *(Trống — sẵn sàng nhận nhiệm vụ mới.)*

---

## 2. Completed Work

### Phiên 25: Tổng Thanh Tra Kép Bố Cục Hình Học & Sự Thật Dữ Liệu Từng Dòng (`2026-12-29`, DONE)
- **Kiểm định & Sửa 7 Nhóm Lỗi Dữ Liệu Tận Gốc:**
  1. **Tên & Địa chỉ (`src/core/i18n/place-localization.helper.ts`, `place-localization.data.ts`):** Gom token số liền mạch (`339`, `17` — chấm dứt tách số `"3 3 9"` / `"1 7"`), từ chối ghép mảnh Hán tự thiếu ký tự gây dịch cụt (`船长` -> `Captain Youth Hostel`, `上海国际饭店` -> `Park Hotel Shanghai`, `老陕客栈` không còn dịch cụt thành `"Nhà trọ Lão"`), ưu tiên tên EN chuẩn + nguyên bản bản địa trong ngoặc.
  2. **Bảo Toàn Tọa Độ Khách Sạn (`server/scrapers/hotels.scraper.js`):** Chấm dứt lỗi ghi đè 4 khách sạn *JI Hotel* Thượng Hải cùng về 1 tọa độ sai `31.2614, 121.4685` (không ghi đè tọa độ hợp lệ trong bán kính 60 km, giữ tên chi nhánh trong ngoặc khi geocode, loại mảng `images: ['', '']` rỗng và bỏ fetch Wikipedia chưa qua Geo-Fence).
  3. **Lọc Ảnh Sai Thực Thể & Cache v8 (`src/common/ui/place-image-relevance.data.ts`, `place-image-relevance.helper.ts`, `src/services/place-image-cache.helper.ts`):** Nâng `CACHE_VERSION = 8` (`tp_place_image_cache_v8` / `travel-planner-image-cache-v7`); chặn ảnh sở thú/Cologne (`Zoo_Köln_Eriocheir_sinensis`), ảnh lễ tưởng niệm (`哀悼`), nhà sách (`书城`), gia vị (`Chilioil.jpg`) trên toàn bộ đường dẫn URL đã decode & metadata.
  4. **Lịch Trình Hợp Lý & Vai Trò Khách Sạn (`src/features/itinerary/domain/route.helper.ts`, `route-optimizer.ts`, `server/demo-data.js`):** Sửa lỗi lặp tiêu đề `"Hạ cánh, nhận phòng..."` vào Ngày 4+, cấm lặp địa điểm ăn uống/vui chơi sang nhiều ngày, phân tách vai trò khách sạn (`Nhận phòng ·` / `Khởi hành từ` / `Trả phòng ·` / `Quay về`), khóa tiến trình giờ không chồng lấn (`start(i+1) >= end(i) + travelMin`) và tự dịch mốc giờ vào khung giờ mở cửa (`parseOpeningShifts`).
  5. **Count Parity Bộ Lọc & Deep Link Khách Sạn (`hotel-filters.helper.ts`, `hotel-list.renderer.ts`, `hotel-map-popup.renderer.ts`, `place-category-picker.renderer.ts`, `place-picker-filters.helper.ts`, `itinerary-map-tab.renderer.ts`):** Khử trùng tên khách sạn trước khi đếm chip/sidebar (`dedupeHotelsByName`), đồng bộ số đếm chip theo vùng `activeArea`/`activeBounds` trên Step 2/3/4/5, ẩn nhóm lọc rating `0/0/0` khi không có rating, và gắn `checkin`/`checkout`/`adults` chuẩn vào nút *Xem giá trực tiếp* trong Hotel Map Popup.
- **Khóa Regression Tests (`tests/ut/data-truthfulness-audit.test.js`, `tests/e2e/desktop-workspace-shell.spec.ts`):**
  - Thêm UT khóa địa chỉ không vỡ số nhà, chặn ảnh v8, tọa độ 12/12 khách sạn Thượng Hải duy nhất, vai trò khách sạn & không chồng giờ trên `#timeline`, count parity, và deep link stay-aware.
  - Bổ sung E2E 3-platform kiểm chứng DOM thực (`0` `NaN`/`undefined`, `0` vỡ số nhà, `0px` overflow, nút toolbar `<= 50px`, khớp `0 ₫` delta ngày).

### Phiên 22–24: Tóm Tắt Đã Hoàn Tất (`2026-12-29`, DONE)
- **Phiên 24 (`9ba580d`):** Unified Desktop Workspace Shell cho 5 bề mặt (Vùng A đồng tọa độ, List `260px + 1fr`, Split-Map `4:6`, `#timeline` đồng thời List + Map, giữ nguyên Tablet/Mobile).
- **Phiên 23 (`4bb1032`):** Geo-Fence (`<= 1.2 km` / `<= 300m`), gom `4–5` ảnh thực tế duy nhất, thumbnail cột trái Split-Map & carousel `<` `>`.
- **Phiên 22 (`7b4a41f`):** Home `<page-trips>` container `1280px`, lưới `auto-fill` 3–4/2–3/1 cột, cover `104px`, thẻ Desktop `<= 270px`.

### Phiên 1–21: Tóm Tắt Đã Hoàn Tất (`2026-12-21` → `2026-12-28`, DONE)
- 3-Tier Isolated Adaptive UI (`desktop`/`tablet`/`mobile`) + Live Shell Swap, Lighthouse `100/100/100/100`, Skeleton-First image loading, FIFO `100` cap, `0 ₫` delta budget math, Google Flights Protobuf `tfs=`, NotebookLM Bridge, CARTO tile fallback, Keep-Alive 4 trang & `docs/*.md` + `check:docs`.

---

## 3. Latest Verification Snapshot (`2026-12-29 06:35 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run lint`, `npm run check:docs` & `npm run check:all` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` + `oxlint src` `0/0` (303 files); `check:all` **`16/16 PASS`**; `check:docs` `0/0`; `check:perf` **`207.1 KB raw / 43.2 KB gz <= 550 KB`** |
| `npm test` & V8 Coverage | **PASS (`480/480`)** | 6/10 file sửa đạt **`100/100/100`** (`place-localization.helper.ts`, `place-image-relevance.helper.ts`, `hotel-filters.helper.ts`, `hotel-list.renderer.ts`, `hotel-map-popup.renderer.ts`, `route-optimizer.ts`); `route.helper.ts` **`100% L / 99.03% B / 100% F`**; `test:coverage:domain` **`100.00% L \| 99.42% B \| 99.66% F`** |
| Playwright E2E 3-Platform (`desktop`/`tablet`/`mobile`) | **PASS (`101/101`)** | Toàn bộ 12 spec 3-platform (`28` skipped theo platform, `0` fail) gồm assertions Data Truthfulness + Layout Geometry |
| Chrome DevTools Live QA (`http://localhost:3730`) | **PASS (`100%`)** | `/api/scrape/trip` Thượng Hải & Đà Nẵng: `12/12` tọa độ khách sạn duy nhất, tiêu đề Ngày 1–5 sạch, vai trò khách sạn `Nhận phòng ·`/`Khởi hành từ`/`Trả phòng ·`, `0` lặp điểm, `0 ₫` delta `group`/`perPerson`, `0` console err/warn, `0px` overflow |

---

## 4. Key Gotchas & Notes for Next Session

- **Windows case-insensitive filesystem:** Kiểm tra case trong git khi đổi tên file chỉ khác chữ hoa/thường để tránh lệch trên Linux CI.
- **Doc-Drift Gate (`npm run check:docs`):** Mọi thay đổi file/luồng được trích dẫn trong `AGENTS.md`, `HANDOVER.md`, `docs/*.md`, hoặc `.agents/skills/*/SKILL.md` phải reverse-sync ngay trong cùng phiên.
- **Single Source of Truth:** Tái sử dụng `src/common/place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>` (chặn trùng lặp bởi `scripts/checks/check-patterns.js`).

---

## 5. Next Steps — Phase Next (Backlog)

1. **Xử lý 10 cảnh báo `srp-file-size` (`271–289` dòng)** từ `scripts/checks/check-rules.js` (vd `dom-morph.helper.ts`, `trip-media-gallery.ts`, `app-bottom-sheet.styles.ts`, `user-guide.dialog.ts`, `osm-places.api.ts`, `bind-add-place.ts`, `map-offline-ui.helper.ts`, `notebook-json-coerce.helper.ts`, `notebook-schema.types.ts`, `place-image-providers.helper.ts`).
2. **Tách các file CSS sát trần 300 dòng:** `src/common/ui/common-ui.css`, `src/features/hotel/ui/styles/hotel-split-map.css`, `src/features/itinerary/ui/styles/itinerary-shell.css`, `src/common/ui/action-cluster.css`, `src/features/hotel/ui/styles/hotel-pinned.css`.
