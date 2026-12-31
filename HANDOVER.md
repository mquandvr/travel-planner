# HANDOVER.md – Travel Planner ("Du Hí")

> **Mục đích:** Tài liệu bàn giao tiến độ xuyên suốt các phiên làm việc (session) của AI Agent.
> **Quy tắc bắt buộc:** Đọc `HANDOVER.md` và `docs/index.md` đầu mỗi phiên; chuyển `IN PROGRESS` khi nhận việc và cập nhật về `IDLE` kèm kết quả kiểm chứng thực tế trước khi kết thúc (xem `.agents/skills/session-handover/SKILL.md`). Giữ file gọn **`< 200` dòng**.

- **Cập nhật lần cuối:** `2026-12-31 16:15 +07:00`
- **Trạng thái hiện tại:** `IN PROGRESS — Phiên 31: Nâng cấp toàn diện 7 trục nghiệp vụ theo Benchmark thực chiến (Side-Cities & Rail Hubs, Transit Buffer, Bilingual Amap Copy, Live FX & Part A/B Budget, Lunar/Holiday, Countdown Checklist, Packing & Luggage, 5-Sheet XLSX)`
- **Workspace:** `e:\project\travel-planner` (branch `main`).

---

## 1. Active Request / In Progress

- **Mục tiêu:** Nâng cấp Travel Planner theo 7 trục nghiệp vụ từ lịch trình chuẩn thực tế (*Thượng Hải – Tô Châu – Hàng Châu Tết 2027*), áp dụng tổng quát cho mọi tuyến (chọn thêm thành phố nội địa lân cận tùy chọn trên trang chủ -> nạp ga/catalog/thời tiết đúng tuyến), đạt 100% V8 coverage & Browser Visual QA 3 platform (`Desktop -> Tablet -> Mobile` + live resize).
- **Phạm vi:**
  - [ ] Pha 1: Schema optional, mở rộng ga tàu & chọn thành phố lân cận trên Trip Form, Transit Buffer (`60p` HSR / `180p` Intl), Lịch Âm & sàn nhiệt độ mùa đông theo vùng khí hậu.
  - [ ] Pha 2: Catalog thực chiến Giang Nam (Tô Châu/Hàng Châu/Thượng Hải chỉ nạp khi tuyến có chọn), nút phụ `中文 / Amap` giữ bất biến Copy EN, Media Geo-Gate theo `place.city` (`CACHE_VERSION = 13`).
  - [ ] Pha 3: Live FX (`CNY`/`USD` -> `VND`), Phần A Đã đặt vs Phần B Min/Max/Avg (`0 ₫` delta), Checklist đếm ngược theo `departDate`, Hành lý theo nhiệt độ & Cảnh báo Máy bay vs Tàu cao tốc.
  - [ ] Pha 4: Export 5-sheet XLSX công thức liên kết FX, Multi-City Visa Export, CloudDB payload sanitization (`<= 140 KB`).
  - [ ] Pha 5: V8 Coverage `100%`, `check:all` & `build:web`, Browser QA thực tế 3 platform + co giãn `Desktop -> Tablet -> Mobile`, reverse-sync `docs/*.md` & scope-creep check.

---

## 2. Completed Work

### Phiên 30: E2E User Journey Audit (3 nhóm tuyến) & Incident-to-Guard (`2026-12-29`, DONE)
- **Kiểm toán 3 nhóm `TEST_SEED` (`20261200` Bắc Kinh, `20261229` Bangkok, `20261261` Đà Lạt + Đà Nẵng):** Chạy trọn luồng Tạo lịch trình -> Tab 2 Khách sạn -> Tab 3 Món ăn -> Tab 4 Vui chơi -> Split View/Bento (`>= 5` mục/tab) -> `#btn-map-apply` -> Reload kiểm tra Offline/Cache qua Chrome DevTools MCP & 2 `browser` subagents (`Model: "flash"`).
- **Khóa 6 ca lọt lưới mới (Incident-to-Guard) trong `place-image-relevance.data.ts`, `place-image-entity.helper.ts`, `place-image-relevance.helper.ts`, `place-image-compound.helper.ts`, `place-image-runner.helper.ts`, `place-image-cache.helper.ts`, `server/demo-hotels.js`, `server/demo-places.js`:**
  - **Ca A (iNaturalist `?utm_source=...`):** Tách query/hash trước khi kiểm tra `INATURALIST_SPECIMEN_RE` (hỗ trợ cả dấu cách/gạch dưới) và chặn `inaturalist`/`sepiella`/`cephalopod` (vá ảnh mực nang `Sepiella_inermis_389528119.jpg` lọt vào `Monarque Hotel` & `Bãi biển Mỹ Khê`).
  - **Ca B (`MyPlate`/`USDA` & bánh Serbia):** Tách riêng dish profile `banh_xeo` & `banh_trang_cuon` (bỏ token chung `rice`/`pancake`), chặn `myplate`/`usda`/`serbian`/`pita` (vá ảnh `MyPlate_gov_Cultural_Food` & `Pita_savijača` lọt vào `Bánh xèo`/`Bánh tráng cuốn`).
  - **Ca C (Geosearch Khách sạn):** Chặn `artcollection*`/`palacemuseum*`, `Forbbiden_city_corner`, `Fort_Mahakan`, `Wat_Sommanat`, `Chao_Phraya_River`, `Han_River_bridge`, `Indochina_Riverside_Towers`, `Vietnam_-_panoramio` (`isGenericPanoramioNoise()`), mở rộng `HOTEL_LOCATION_TOKENS` (`han`, `premier`, ...), và **ưu tiên Commons exact-match trước Geosearch** cho khách sạn (bỏ qua Geosearch khi đã khớp `>= 1` ảnh thương hiệu như `Novotel_Danang_Premier_Han_River_Night_View.jpg`).
  - **Ca D & E (Play Geosearch & Cafe đường phố):** Thêm `hasPlayGeosearchNoise()` chặn ga metro/sân ga (`Underground_station`, `Line_8_platform`, `地铁站`), quán ăn (`Roast_Duck_Restaurant`), cơ quan ngoại giao (`Diplomatic_Missions`), ảnh xe buýt (`\d{5,}_at_`), `Kite`/`风筝`; thêm `hasFoodStreetOnlyNoise()` chặn ảnh chỉ chụp con đường (`Bach_Dang_Street`) lọt vào quán đơn (`Cộng Cà Phê Bạch Đằng`).
  - **Ca F (Data Truthfulness & Cache `v12`):** Làm sạch copy biển Mỹ Khê/Chợ Hàn/Cầu Rồng trong `server/demo-hotels.js` cho thành phố ngoài Đà Nẵng; tách mẫu món ăn quốc tế trung lập trong `server/demo-places.js`; tăng `CACHE_VERSION = 12` (`tp_place_image_cache_v12`).
- **Tests & Docs (`tests/ut/e2e-journey-media-regression.test.js`, `docs/place-image-pipeline.md`):** Thêm 6 bài regression guard khóa 100% các nhánh mới; **5/5** module đạt **`100.00% L / 100.00% B / 100.00% F`** V8 coverage (`505/505` PASS, `scan-tests.js` `0` err / `0` warn).

### Phiên 27–29: Media Pipeline Hardening, Gỡ Lightbox Modal & Unified Split-View (`2026-12-29`, DONE)
- Bento `1/N` sync 2 chiều (`trip-place-detail-drawer*`, `trip-media-gallery.ts`), gỡ `#tp-hotel-gallery-dialog`, Compound POI Splitter (`Disneytown & Wishing Star Park`), Cross-Card Dedup Pool (`usedCanonicalKeys`), Food Street & Restaurant skyline guards, thay `Wanmin Restaurant` bằng `Lao Zheng Xing`, vá 6 ca khách sạn Thượng Hải (`ht-sh-5` -> `No. 98 East Nanjing Road`).

### Phiên 22–26: Tóm Tắt Đã Hoàn Tất (`2026-12-29`, DONE)
- Local LottieFiles skeleton & hotel nights/stars (Phiên 26), Data truthfulness audit (Phiên 25 `da54f90`), Unified Desktop Workspace Shell (Phiên 24 `9ba580d`), Geo-Fence multi-photo (Phiên 23 `4bb1032`), Home grid (Phiên 22 `7b4a41f`).

### Phiên 1–21: Tóm Tắt Đã Hoàn Tất (`2026-12-21` → `2026-12-28`, DONE)
- 3-Tier Isolated Adaptive UI (`desktop`/`tablet`/`mobile`) + Live Shell Swap, Lighthouse `100/100/100/100`, Skeleton-First image loading, FIFO `100` cap, `0 ₫` delta budget math, Google Flights Protobuf `tfs=`, NotebookLM Bridge, CARTO tile fallback, Keep-Alive 4 trang & `docs/*.md` + `check:docs`.

---

## 3. Latest Verification Snapshot (`2026-12-29 22:50 +07:00`)

| Cổng kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run check`, `npm run lint`, `npm run check:docs`, `npm run build:web` & `npm run check:all` | **PASS (`0` err)** | `tsc` + `eslint .` + `stylelint` + `oxlint src` `0/0`; `check:docs` `0/0`; `check:all` **`16/16 PASS`**; `check:perf` **`209 KB raw / 43.7 KB gz <= 550 KB`** |
| `npm test`, V8 Coverage & `scan-tests.js` | **PASS (`505/505`)** | **`5/5` module Phiên 30 đạt `100.00% L / 100.00% B / 100.00% F`**; `scan-tests.js` **`0` Errors \| `0` Warnings** trên `158` UT/CFT & `12` E2E |
| E2E Multi-City Audit (`Bắc Kinh`, `Bangkok`, `Đà Lạt`, `Đà Nẵng` qua DevTools MCP & Browser Subagent) | **PASS (`100%`)** | `tp_place_image_cache_v12` active & giữ nguyên sau Reload (`#timeline`, `0px` overflow); `0` HTTP `>= 400`/429/CORS/Console err trên cả 3 nhóm tuyến; `0` Lightbox Modal thừa; Bento cân đối cho `1–5` ảnh & SVG fallback ở Desktop `1440×900` & Mobile `375×812`; `0` ảnh lọt lưới sau vá |

---

## 4. Key Gotchas & Notes for Next Session

- **Windows case-insensitive filesystem:** Kiểm tra case trong git khi đổi tên file chỉ khác chữ hoa/thường để tránh lệch trên Linux CI.
- **Doc-Drift Gate (`npm run check:docs`):** Mọi thay đổi file/luồng được trích dẫn trong `AGENTS.md`, `HANDOVER.md`, `docs/*.md`, hoặc `.agents/skills/*/SKILL.md` phải reverse-sync ngay trong cùng phiên.
- **Single Source of Truth:** Tái sử dụng `src/common/place-address-service.ts`, `<trip-place-actions>`, `<trip-place-card>` (chặn trùng lặp bởi `scripts/checks/check-patterns.js`).

---

## 5. Next Steps — Phase Next (Backlog)

1. **Tinh chỉnh nhỏ phát hiện từ Visual QA Mobile `375×812` & Offline SVG Map:** Chống tràn nút `Show Price Map` / `Sort by` trên toolbar Món ăn/Vui chơi; tránh nút `<` đè nhãn `"Sơ đồ lộ trình ngoại tuyến (SVG)"` khi ở chế độ ngoại tuyến.
2. **Xử lý cảnh báo `srp-file-size` (`271–294` dòng) & CSS sát trần 300 dòng** (xem `npm run check:rules`).
