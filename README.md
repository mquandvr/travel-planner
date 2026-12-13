# Travel Planner

Dự án khởi tạo từ chuẩn chung **Internal Micro-Framework (`src/core/`) + Light-DOM Web Components (`<tp-*>`) + Plug-and-Play Plugins + SDD & Gemini 4 Multi-Agent Rules**.

---

## 1. Bắt đầu nhanh

```bash
npm install
npm run typecheck      # Kiểm tra TypeScript strict (0 lỗi)
npm test               # Chạy toàn bộ unit & contract tests
npm run build:web      # Đóng gói production ra dist-web/
npm run web            # Chạy dev server tại http://localhost:3726
```

---

## 2. Cấu trúc Thư mục (DDD + Plug-and-Play)

```text
travel-planner/
├── AGENTS.md                         # Quy tắc chuẩn cho AI Agent (SDD, Gemini 4, Security, Perf)
├── .agents/skills/                   # Bộ skill tự nạp cho Agent (engineering, browser-qa, TDD, review...)
├── package.json
├── tsconfig.json                     # strict: true, isolatedModules: true
├── server.js                         # Dev server live esbuild + virtual plugin discovery
├── scripts/
│   ├── plugin-discovery.js           # Tự động quét src/themes/*/manifest.ts & src/events/*/manifest.ts
│   └── build.js                      # Đóng gói bundle.min.js + index.min.css → dist-web/
├── src/
│   ├── index.html                    # Shell mỏng + CSP chặt
│   ├── main.ts                       # Composition Root (virtual:* plugins + đăng ký Web Components)
│   ├── main.css                      # Root stylesheet (@import core + features)
│   ├── core/                         # Internal Micro-Framework (types, i18n, CoreElement, plugin registry, theme-tokens.css)
│   ├── features/                     # Các Bounded Context theo DDD (domain / application / infrastructure / ui)
│   │   └── notifications/            # Hệ thống toast queue chuẩn production (<tp-toast>)
│   └── themes/
│       └── default-theme/            # Theme mặc định (Light Mode + Dark Mode)
└── tests/
    ├── ut/                           # Unit tests theo từng module
    └── cft/                          # Contract & architecture isolation tests
```

---

## 3. Hướng dẫn Mở rộng Chuẩn

### 3.1. Thêm Feature mới (DDD + Web Component)
1. Tạo thư mục `src/features/<feature-name>/` tách rõ:
   - `domain/` (pure logic, không phụ thuộc DOM)
   - `application/` (orchestrator + `*.helper.ts`, giữ mỗi file `< 300` dòng)
   - `infrastructure/` (storage / API adapter nếu có)
   - `ui/` (`<tp-<name>>` kế thừa `CoreElement` từ `src/core` + file `.css` riêng)
2. Import CSS vào `src/main.css` và đăng ký element tại `src/main.ts`.
3. Viết unit test tương ứng trong `tests/ut/<feature>.test.js` trước hoặc song song (TDD).

### 3.2. Thêm Theme hoặc Event Plug-and-Play (Zero-Edit)
1. Tạo thư mục `src/themes/<theme-id>/` (gồm `manifest.ts`, `theme.css`) hoặc `src/events/<event-id>/` (gồm `manifest.ts`, `styles.css`, `index.ts`).
2. `scripts/plugin-discovery.js` sẽ tự động nhận diện qua `virtual:theme-manifests` / `virtual:event-manifests` — **không cần sửa file lõi**.
3. Tạo file test riêng tương ứng ở `tests/themes/<theme-id>.test.js` hoặc `tests/events/<event-id>.test.js`.

### 3.3. Thông báo, Dark Mode & Accessibility
- Dùng `showToast(msg, 'success' | 'info' | 'warn' | 'error')` từ `src/features/notifications/toast.element.ts` (xếp chồng tối đa 3 thẻ, gộp trùng, pause-on-hover, `role="alert"`/`"status"`).
- Tuyệt đối không dùng `window.confirm` trực tiếp; không gắn `onclick` lên `<div>`; giữ `outline: 2px solid transparent; outline-offset: 2px;` trên phần tử `:focus-visible`.
- Bổ sung ghi đè `body[data-color-scheme="dark"]` cho mọi bề mặt trạng thái mới.

---

## 4. Làm việc cùng AI Agent & Tạo Dự án Tương tự

- Xem chi tiết quy trình **SDD (Spec → Implement → Verify)**, tự tải skill trong `.agents/skills/` và định tuyến **4 phiên bản Gemini 4 (`Hydrogen`, `Neon`, `Carbon`, `Argon`)** trong [AGENTS.md](./AGENTS.md).
- Khi cần kiểm tra nhanh bằng câu lệnh gợi ý cho Agent:
  - **Lên Spec / Kế hoạch**: *"Lập spec và AC cho tính năng X trước khi code."*
  - **Triển khai TDD**: *"Implement tính năng X theo Spec, viết test trước rồi verify gate."*
  - **QA Trình duyệt**: *"Kiểm tra Desktop/Tablet/Mobile ở cả Light & Dark Mode."*
  - **Review**: *"Kiểm tra diff, DDD isolation, bảo mật XSS/CSP và payload khởi động."*
