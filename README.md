# Du Hí — Travel Planner

> *Đi đâu cũng được, miễn là cùng nhau.*

Ứng dụng lập kế hoạch du lịch **Offline-First** xây dựng trên kiến trúc **Internal Micro-Framework (`src/core/`) + Native Web Components (`<tp-*>`, `<app-*>`) + TypeScript ES Modules** không phụ thuộc framework runtime bên ngoài, hỗ trợ đa ngôn ngữ (`vi`/`en`), Light/Dark Mode và triển khai tĩnh trên GitHub Pages.

---

## 1. Bắt đầu nhanh

```bash
npm install
npm run typecheck      # Kiểm tra TypeScript strict (0 lỗi)
npm test               # Chạy toàn bộ unit & contract tests
npm run check          # Chạy toàn bộ static check + perf + typecheck + test
npm run build:web      # Đóng gói production ra dist-web/
npm run web            # Chạy dev server tại http://localhost:3730
```

---

## 2. Cấu trúc Thư mục (DDD + Plug-and-Play)

```text
travel-planner/
├── package.json
├── tsconfig.json                     # strict: true, isolatedModules: true
├── server.js                         # Dev server live esbuild + API cào dữ liệu & virtual plugin discovery
├── server/                           # Dịch vụ tìm chuyến bay, khách sạn, địa điểm, thời tiết & cache TTL
├── scripts/
│   ├── plugin-discovery.js           # Tự động quét src/themes/*/manifest.ts & src/events/*/manifest.ts
│   ├── build.js                      # Đóng gói bundle.min.js + index.min.css → dist-web/
│   └── checks/                       # Bộ script kiểm tra rules, tokens, security, perf, i18n
├── src/
│   ├── index.html                    # Shell mỏng + CSP chặt + đường dẫn tương đối ./
│   ├── main.ts                       # Composition Root (virtual:* plugins + đăng ký Web Components)
│   ├── main.css                      # Root stylesheet (@import core + features)
│   ├── sw.js                         # Service Worker tự động cập nhật cache version (Dev & Prod)
│   ├── manifest.webmanifest          # Cấu hình PWA
│   ├── core/                         # Internal Micro-Framework (types, i18n, CoreElement, plugin registry, theme-tokens.css)
│   ├── components/                   # Native Web Components đóng gói (<app-select>, <app-loading-stage>, ...)
│   ├── services/                     # Lưu trữ IndexedDB, đồng bộ BroadcastChannel, UX & offline helpers
│   ├── features/                     # Các Bounded Context theo DDD (domain / application / infrastructure / ui)
│   │   ├── itinerary/                # Chuyến bay, khách sạn, bản đồ giá, tạo lịch trình theo ngày, ngân sách & cẩm nang
│   │   ├── history/                  # Quản lý & đồng bộ lịch sử chuyến đi
│   │   └── notifications/            # Hệ thống toast queue (<tp-toast>)
│   └── themes/                       # Các chủ đề Plug-and-Play (Mặc định, Anime, Tối giản, ...)
└── tests/
    ├── ut/                           # Unit tests theo từng module
    └── cft/                          # Contract & architecture isolation tests
```

---

## 3. Hướng dẫn Mở rộng

### 3.1. Thêm Feature mới (DDD + Web Component)
1. Tạo thư mục `src/features/<feature-name>/` tách rõ:
   - `domain/` (pure logic, không phụ thuộc DOM)
   - `application/` (orchestrator + `*.helper.ts`, giữ mỗi file gọn nhẹ)
   - `infrastructure/` (storage / API adapter nếu có)
   - `ui/` (`<tp-<name>>` kế thừa `CoreElement` từ `src/core` + file `.css` riêng)
2. Import CSS vào `src/main.css` và đăng ký element tại `src/main.ts`.
3. Viết unit test tương ứng trong `tests/ut/<feature>.test.js`.

### 3.2. Thêm Theme hoặc Event Plug-and-Play (Zero-Edit)
1. Tạo thư mục `src/themes/<theme-id>/` (gồm `manifest.ts`, `theme.css`) hoặc `src/events/<event-id>/` (gồm `manifest.ts`, `styles.css`, `index.ts`).
2. `scripts/plugin-discovery.js` tự động nhận diện qua `virtual:theme-manifests` / `virtual:event-manifests` mà không cần sửa file lõi.

### 3.3. Thông báo, Dark Mode & Accessibility
- Dùng `showToast(msg, 'success' | 'info' | 'warn' | 'error')` từ `src/features/notifications/toast.element.ts`.
- Không dùng `window.confirm` trực tiếp; không gắn `onclick` lên `<div>`; giữ `outline: 2px solid transparent; outline-offset: 2px;` trên phần tử `:focus-visible`.
- Bổ sung ghi đè `body[data-color-scheme="dark"]` cho mọi bề mặt trạng thái mới đạt chuẩn tương phản WCAG 2.2 AA.

---

## 4. Triển khai GitHub Pages

Mỗi khi push lên nhánh `main`, workflow [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) sẽ tự động chạy `npm run typecheck`, `npm test`, build `dist-web/` và xuất bản lên GitHub Pages.
