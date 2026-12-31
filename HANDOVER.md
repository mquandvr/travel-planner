# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-31 17:05 +07:00`
- **Trạng thái hiện tại:** `IDLE — Hoàn tất Phiên 31: Nâng cấp toàn diện 7 trục nghiệp vụ theo Benchmark thực chiến (Dynamic Side-Cities & Rail Hubs, Transit Buffers, Bilingual Amap Copy, Live FX & Part A/B Budget, Lunar/Holiday, Countdown Checklist, Packing/Luggage, 8-Sheet FX-Linked XLSX, 100% V8 Coverage & 3-Platform Live-Resize QA)`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- *(Trống — sẵn sàng nhận nhiệm vụ mới.)*

---

## 2. Completed Work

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

## 3. Latest Verification Snapshot (`2026-12-31 17:05 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run lint`, `npm run check:docs`, `npm run build:web` & `npm run check:all` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` + `oxlint src` `0/0`; `check:docs` `0/0`; `check:all` **`16/16 PASS`**; `check:perf` **`210.2 KB raw / 43.9 KB gz <= 550 KB`** |
| `npm test`, V8 Coverage & `scan-tests.js` | **PASS (`521/521`)** | **29/29 module mới & sửa đạt `100.00% L / 100.00% B / 100.00% F`** (6 file test mới `<= 300` dòng); `scan-tests.js` **`0` Errors \| `0` Warnings** trên `164` UT/CFT & `12` E2E |
| Browser Visual QA 3 Platform + Live Resize (`Desktop 1440×900 → Tablet 834×1194 → Mobile 375×812 → Desktop 1440×900`, `Light/Dark × VI/EN`) | **PASS (`100%`)** | Xác minh thực tế trên tuyến *TP.HCM → Thượng Hải + [Tô Châu, Hàng Châu] (07/02–13/02/2027)*: `0` Console err/warn, `0` `pageerror`, `0` HTTP `>= 400` (`0/50`), `0` broken `<img>`, `0px` horizontal overflow, `0` overlap trên Tablet (`addr.right 632.56 <= aside.left 642.56`) & Mobile (`x >= 23, right <= 331`), tự khôi phục bố cục Desktop 2 cột sau co giãn `375 → 1440` |
| `scope_creep.py` | **PASS** | `0` API renames, `0` config edits, `0` new deps, `0` oversized hunks |

---

## 4. Key Gotchas & Notes for Next Session

- **Windows case-insensitive filesystem:** Kiểm tra case trong git khi đổi tên file chỉ khác chữ hoa/thường để tránh lệch trên Linux CI.
- **Doc-Drift Gate (`npm run check:docs`):** Mọi thay đổi file/luồng được trích dẫn trong `AGENTS.md`, `HANDOVER.md`, `docs/*.md`, hoặc `.agents/skills/*/SKILL.md` phải reverse-sync ngay trong cùng phiên.
- **Single Source of Truth:** Tái sử dụng `src/common/place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>` (chặn trùng lặp bởi `scripts/checks/check-patterns.js`).

---

## 5. Next Steps — Phase Next (Backlog)

1. **Tối ưu chiều cao chrome Mobile `#timeline` (`375×812`):** Hiện thẻ ngày đầu ở `y = 385px` (`47%` của `812px`); có thể thu gọn nhẹ padding thanh tiêu đề/pill ngày trên Mobile để đưa về `<= 340px` (`<= 42%`).
2. **Xử lý cảnh báo `srp-file-size` (`271–300` dòng)** trên các module cũ (`check:rules` warnings) & tinh chỉnh thanh filter Bước 5 trên desktop hẹp.
