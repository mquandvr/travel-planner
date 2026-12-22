# User Flows & Data Flows — Du Hí

## 1. App Boot & Sync Flow
1. `boot()` in [src/main.ts](../src/main.ts) applies saved UI prefs (`theme`, `colorScheme`, `layout`, `density`) and language (`vi` / `en`), registers Service Worker, and attaches sliding gliders (`syncGliders`).
2. Loads local saved trips from `localStorage`. If empty, displays an ephemeral default trip (`isBootDefault = true`) **without** pushing it to Firebase (preventing fresh devices from overwriting cloud history).
3. Asynchronously hydrates from IndexedDB (`loadTripsFromDb`) and pulls from Cloud DB (`pullTripsFromCloud`).
4. Merges `tombstones` (`mergeDeletedTombstones`) and `trips` (`mergeTrips` keeping newest `updatedAt` and dropping tombstoned IDs), saves locally, and updates History + active Itinerary if needed.

## 2. Trip Search, Inline Edit & Save Flow
1. **View Mode (Default)**: `.tp-trip-sticky-bar` displays compact trip text (`Origin → Destination · Dates · Days · Guests`), total budget pill, amber `Cả nhóm / 1 người` price toggle, and `Sửa` (`#btn-toggle-trip-edit`). On Mobile (`<= 920px`), this bar sticks to `top: 0` while `.tp-header` scrolls away.
2. **Edit Mode**: Clicking `Sửa` opens `#tp-inline-trip-form` (searchable City Comboboxes with IATA codes, swap `⇄`, inline `dd/MM/yyyy` Calendar modal, guest inputs, advanced Flight/Hotel/Style filters).
3. **Tìm & Cập nhật (`applyInlineTripEdit`)**:
   - Collapses back to View Mode text summary.
   - If route or search filters changed → dispatches `tp:submit-trip` (shows body loading stage `<app-scraper-stage>` → fetches fresh API-first data → updates plan).
   - If only dates/guests/rooms changed → scales flight/hotel/budget prices, moves return airport to last day, clamps `places.days`, updates `headline` & `summary`, and updates itinerary dates smoothly.
4. **Lưu lịch sử (`tp:save-plan`)**:
   - Calls `mergeInlineInputsIntoPlan()` so any unsaved inline edits (dates, guests, rooms, filters, headline, summary, budget, itinerary) are captured before saving.
   - Calls `findDuplicateTrip()` (checks normalized `origin + destination + departDate + returnDate` across different `id`s):
     - If duplicate exists → opens accessible `<dialog class="tp-duplicate-trip-dialog">` with **Ghi đè bản cũ** / **Tạo bản mới** / **Hủy**.
     - Commits to `localStorage` + `IndexedDB` + triggers `autoPushCloud()` to Firebase via Cloudflare Worker.

## 3. Tab 1 → Tab 2 → Tab 3 Planning Workflow
1. **Tab 1 — `1. Chuyến bay & Khách sạn`**:
   - Subtab **Chuyến bay**: Filter/sort outbound & return flights, expand leg timeline, click OTA deep links, select outbound + return flights (0px scroll jump).
   - Subtab **Khách sạn**: 6:4 flush list + interactive price-pin map (toggleable via `Ẩn bản đồ giá`, which switches OTA links to a compact 2×2 grid). Hotels are grouped **only** by matching specific street address. Selecting a hotel updates both `selected` and `days` on its map place + recalculates budget.
2. **Tab 2 — `2. Tạo lịch trình theo ngày`**:
   - Default pre-selection: **ONLY** Hotel (Day 1) and Airport (Last Day) are pre-checked; Food & Attractions are left unchecked for user choice.
   - Multi-day color-coded pills (`--day-color`) + per-place day chips (`N1..N8`) + interactive map with auto-dismissing popups on outside click / `Escape`.
3. **Tab 3 — `3. Lịch trình chi tiết`**:
   - Color-filled Day filter buttons matching Tab 2 + colored `.tp-day-num` headers.
   - Desktop drag-and-drop (`⋮⋮`) + `↑/↓` reorder buttons + editable time inputs + hourly weather + compact facts strip + Copy Address / Google Maps / Amap links.
4. **Export & Tools**:
   - **Tạo Google Sheet**: Generates `.xlsx` (with `☐/☑` status validation) + copies TSV to clipboard + opens `sheets.new`.
   - **Sao chép Markdown**, **Xuất JSON**, **In / Lưu PDF**, and **Lịch sử** (search, open, reuse, delete with inline confirm + tombstone, JSON import/export, Firebase Cloud Sync).
