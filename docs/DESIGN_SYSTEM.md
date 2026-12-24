# Design System — Du Hí

## 1. Brand Identity
- **Name**: `Du Hí`
- **Slogan**: *"Đi đâu cũng được, miễn là cùng nhau."*
- **Logo**: Dual travel suitcases (Coral Red `#f43f5e` + Warm Peach `#fb923c`) inside rounded dark compass badge (`#131924`), matching the loading stage animation (`<app-loading-stage>`).
- **Live Indicator**: Inline horizontal `#tp-net-badge` right next to `<h1>Du Hí</h1>` using an inline SVG signal icon + `Live` / `Off` text (zero vertical height overhead on mobile, no CSS status-dot circles).

## 2. Color Tokens & Contrast (WCAG 2.2 AA)
- Defined in [src/core/ui/styles/theme-tokens.css](../src/core/ui/styles/theme-tokens.css) and overridden per theme in `src/themes/*/theme.css`.
- **Light & Dark Mode Parity**: Controlled via `body[data-color-scheme="light" | "dark"]`. Every custom surface (cards, modals, dialogs, chips, maps, dark inputs) defines explicit dark-mode overrides maintaining `>= 4.5:1` text contrast.
- **Display Price Mode Toggle (`Cả nhóm / 1 người`)**: Distinct warm amber palette (`#d97706` active / `#f59e0b` dark mode) separated from the primary teal brand accent (`--brand-600`) so users immediately recognize it as an instant display switcher rather than a search filter.
- **Per-Day Color Palette (`DAY_COLORS`)**: Defined in [trip-map.element.ts](../src/features/map/ui/trip-map.element.ts) and applied via CSS custom property `--day-color` to both Tab 2 & Tab 3 day pills (tinted fill when inactive, vivid solid fill with `#ffffff` text when active), `.tp-day-num` badges, and map route polylines.

## 3. Motion & Micro-Interactions (Uiverse-Inspired)
- **Dark/Light Switch (`.tp-theme-switch`)**: Inspired by `andrew-demchenk0/honest-stingray-90` — sky-blue track (`#73c0fc`) with rotating sun SVG transitioning smoothly (`360ms cubic-bezier(0.34, 1.4, 0.64, 1)`) to deep twilight (`#183153`) with crescent moon SVG.
- **Sliding Glider Pill (`src/core/ui/glider.helper.ts`)**: Inspired by Uiverse `@Xtenso` & `_7948/kind-lizard-11` — spring-gliding `.tp-glider-pill` (`320ms cubic-bezier(0.34, 1.32, 0.64, 1)`) preserving each group's exact native colors across:
  - `.tp-nav` (`Lập kế hoạch / Lịch sử`)
  - `.tp-price-mode-toggle` (`Cả nhóm / 1 người`)
  - `.tp-stay-subtabs` (`Chuyến bay / Khách sạn`)
  - `.tp-tabs-group` & `.tp-tabs-tools` (Main workflow tabs & utility tabs)
- **Checkboxes, Radios & Buttons**: Spring checkmark pop (`tp-check-pop`), radio border morph, tactile press (`scale(0.97)`), and `::view-transition` crossfade + subtle vertical slide.
- **Reduced Motion**: All animations and transitions disable cleanly under `@media (prefers-reduced-motion: reduce)`.

## 4. Responsive Breakpoints & Ergonomics
- **Desktop (`>= 921px`)**: Supports both `sidebar` and `topbar` layouts; 6:4 split for Hotels + Price Map; compact 3-column card (`244px / 1fr / 236px`) with 2×2 OTA grid when map is hidden.
- **Tablet (`768px – 920px`)**: Clean single-column hotel cards, wrapping filter pills, zero horizontal overflow; same bottom nav + map FAB as mobile (verified on iPad mini 7 WebKit 744×1133).
- **Mobile (`<= 920px`)**:
  - `.tp-header` is `position: static` (scrolls away cleanly).
  - `.tp-trip-sticky-bar` sticks to `top: 0` (enabled by `overflow-x: clip` on `html, body, .tp-shell`).
  - Solid opaque `<app-bottom-nav>` pinned to bottom thumb-zone (`Lập kế hoạch`, `Lịch sử`, `Công cụ`).
  - All tap targets `>= 44px`, inputs `16px` (prevents iOS auto-zoom), thin `5px` custom scrollbars.

## 5. Anti-Slop & Accessibility Guardrails
- Enforced automatically by `npm run check` (`unslop-detect` = 0 errors, `check-a11y-perf` = 0 errors):
  - No `outline: none;` bare (always `outline: 2px solid transparent; outline-offset: 2px;` + `--focus-ring`).
  - No `onclick` on `<div>`, no `window.confirm`, no colored glow shadows, no tracked-caps labels, no CSS status-dot circles.
  - All dynamic HTML strings escaped via `escapeHtml()`.

## 6. Images & Loading
- Sizes: list `320px`, detail `640px` (`resolveImageTargetWidth`). Prefer `.webp`/`.avif` and Wikimedia thumbnails.
- Two-layer LQIP: `buildLqipImageUrl(url, 56)` feeds `--tp-lqip-url` on `.has-lqip::before` (`blur(8px) scale(1.06)`); `<img>` animates `opacity` only (240 ms). Disabled under `prefers-reduced-motion`.
- No local stock hotel photos: only `src/assets/logo.svg`; covers use CSS gradients. Image load timeout falls back after 5 s.
- Import progress: non-blocking `<tp-import-progress>` pill.

## 7. Cross-Browser Notes
- `startViewTransition` is skipped where it crashes (WebKit); use `CSS.supports('overscroll-behavior','contain')` for feature checks.
- Train UI colors and markers: [train-transport.css](../src/features/transport/ui/train-transport.css).
