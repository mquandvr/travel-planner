# Quality Gates & Thresholds (`docs/quality-gates.md`)

> Automated checks run via `npm run check`, `npm run check:all`, `npm run check:docs`, `npm run test:coverage`, and Playwright E2E. Every threshold below is a hard gate unless marked as a target.

## 1. Code, File Size, Naming & Bundle Budgets

| Metric | Threshold | Enforced By |
| :--- | :--- | :--- |
| Source / CSS / test file size | **`<= 300` lines** hard error (`srp-file-size-max`), warning at `> 270` (`srp-file-size`); excludes pure `*.data.ts` & locale dictionaries; avoid `< 100`-line micro-files | `scripts/checks/check-rules.js` |
| Startup payload (`bundle.min.js + index.min.css`) | **`<= 550 KB` raw** (`< 450 KB` target) | `scripts/checks/check-perf.js` (`npm run check:perf`) |
| External runtime dependencies | **`0`** | `scripts/checks/check-deps.js` (`npm run check:deps`) |
| TypeScript / ESLint / Stylelint | **`0` errors, `0` warnings** | `npm run check` & `npm run lint` (`oxlint src`) |
| Naming conventions | No `I` prefix on interfaces; no brand names (`duhi`, `travel-planner`) in filenames/classes/tags; `kebab-case` files/CSS; `camelCase`/`PascalCase` TS | `scripts/checks/check-rules.js`, `scripts/checks/check-clean-oop.js` |
| Duplicate Copy/Maps/Address logic | Forbidden outside `src/common/` | `scripts/checks/check-patterns.js` |
| Living docs & links | `AGENTS.md <= 160`, `docs/*.md <= 250`, `.agents/skills/*/SKILL.md <= 250`; 100% real paths & `npm run` scripts | `scripts/checks/check-docs.js` (`npm run check:docs`) |

## 2. Mobile Viewport Space Budget (`375×812`) & UI/A11y

| Invariant | Threshold |
| :--- | :--- |
| Above-the-fold chrome (Header + Tabs + Search/Filter) | **`<= 42%`** of viewport height (`<= 340px`); `>= 58%` reserved for primary content |
| Post-search collapsed filter bar | **`<= 96px`** height; default filter shows **`<= 1` horizontal chip row** (secondary filters collapse behind `Bộ lọc (N)`) |
| Compact controls & tap targets | `32–36px` visual chips, `38–42px` CTAs; reach **`>= 44×44px`** tap target via invisible padding/spacing |
| Fullscreen sheets / dialogs (`< 768px`) | **`100dvh`** (preceded by `vh`/`%` fallback for Safari 15), `← Back` `>= 44×44px`, zero overlap with sticky headers/bottom nav |
| Horizontal overflow | **`0px`** (`scrollWidth <= clientWidth`) across `375×812`, `834×1194`, `1440×900` |
| Popover clamping | **`>= 12px`** viewport margin on all edges (`computeClampedPopoverPosition`) |
| Contrast & A11y | WCAG 2.2 AA in Light & Dark (`body[data-color-scheme="dark"]`); no bare `outline: none`; no `onclick` on `<div>`/`<span>`; SVG close icons only (no raw `×`/`✕`) |

## 3. Static Check Commands (`scripts/checks/`)

| Command | Script | Purpose |
| :--- | :--- | :--- |
| `npm run check:all` | `scripts/check-all.js` | Parallel pre-flight gate (`--fast`, `--live`, `--json`) |
| `npm run check:docs` | `scripts/checks/check-docs.js` | Line caps, path existence & `npm run` script verification |
| `npm run check:rules` | `scripts/checks/check-rules.js` | DDD boundaries, file size, naming, plugin isolation |
| `npm run check:patterns` | `scripts/checks/check-patterns.js` | Anti-patterns & Single Source of Truth enforcement |
| `npm run check:tokens` | `scripts/checks/check-css-tokens.js` | CSS custom property & dark-mode token checks |
| `npm run check:dead` | `scripts/checks/check-dead-code.js` | Dead exports/files |
| `npm run check:security` | `scripts/checks/check-security-xss.js` | `escapeHtml(...)` & URL hygiene |
| `npm run check:dom` | `scripts/checks/check-dom-contracts.js` | DOM ID uniqueness & contract checks |
| `npm run check:i18n` | `scripts/checks/check-i18n.js` | `vi`/`en` parity |
| `npm run check:clean-oop` | `scripts/checks/check-clean-oop.js` | Class/interface naming & hygiene |
| `npm run check:a11y-perf` | `scripts/checks/check-a11y-perf-auto.js` | Static/live A11y & perf checks |
| `npm run check:perf` | `scripts/checks/check-perf.js` | Startup bundle budget check |
| `npm run check:deps` | `scripts/checks/check-deps.js` | Zero-runtime-dependency check |

## 4. Test Pyramid & Node V8 Coverage (100% Rule)

- **Unit & Component Tests:** `npm test` (`node --test --test-timeout=15000 tests/ut/*.test.js tests/cft/*.test.js`). Every UT/CFT case has a `15s` hard timeout cap and `0` unmocked live `fetch` calls.
- **Node V8 Coverage Gate:** `npm run test:coverage` targets **100% Lines, 100% Branches, 100% Functions** (exit code `1` on gap).
  - Forbidden: `/* node:coverage disable */` workarounds.
  - Honest reporting: tests that bundle `src/**/*.ts` via `esbuild` + `new Function(...)` are invisible to Node V8 coverage — never treat an empty `0`-file report as a pass.
  - Domain subset command: `npm run test:coverage:domain`.
- **Verified Baseline (`2026-12-27`):**

| Metric | Verified Result |
| :--- | :--- |
| `npm run test:coverage` | **100.00% Lines \| 100.00% Branches \| 100.00% Functions** (exit code `0`; see flake note below) |
| `npm run test:coverage:domain` | **100.00% Lines \| 100.00% Branches \| 100.00% Functions** (`65 / 65` files, exit code `0`) |
| Instrumented `src/**` files | **186 / 186** at `100.00 / 100.00 / 100.00` |
| UT/CFT test suite | **406 / 406 PASS** (`49` suites, `129` files, `0` fail, `0` skipped, `0` unmocked live `fetch` calls) |
| Coverage hygiene | `0` `/* node:coverage disable\|ignore */`, `0` `esbuild` + `new Function(...)`, `0` test files `> 300` lines |

  - Note: of `265` `src/**/*.ts` files (excluding `.d.ts`), `186` are instrumented during Node UT/CFT runs and `79` do not appear in the V8 table (type-only files such as `*.types.ts` / re-export barrels, browser-entry/app-shell/UI bindings/controllers, `src/themes/*/manifest.ts`, and `src/services/test-telemetry.service.ts`), exercised by Playwright E2E.
  - Known Node.js `v25.6.0` quirk: under default per-file process isolation, V8 cross-process `module-typescript` branch merging intermittently reports `1–5` already-covered branches as `0` (`99.95%–100.00%`, varying across files such as `place-image.helper.ts`, `hotel-card.renderer.ts`, `visa-export-rows.helper.ts`, `notebook-json-coerce.helper.ts`, `notebook-hydration.service.ts`).
- **Playwright V8 JS/CSS Coverage:** `tests/e2e/fixtures/v8-coverage.fixture.ts` collects live browser coverage for interactive flows.

## 5. Multi-Platform E2E & `[TEST-TELEMETRY]` Gate

- **Test telemetry (`src/services/test-telemetry.service.ts`):** Enabled only in `TEST ENV` (`initTestTelemetry()`, `isTelemetryEnabled()`), automatically disabled in Production. Tracks `page:enter`, `tab:switch`, `net:chunk`, `net:api`, `perf:patch`, `err:window`, `err:rejection`, `console:warn`, `console:error`.
- **3-Platform Matrix:** `npm run test:e2e:all` runs `desktop` (`1440×900`), `tablet` (`834×1194`), and `mobile` (`375×812` iOS WebKit) across **`VI / EN × Light / Dark`** (`playwright.config.ts`, `globalTimeout: 10–12m`, `timeout: 60s`, `navigationTimeout: 15s`, in-process `tests/e2e/fixtures/e2e-server.setup.ts` with `server.closeAllConnections()` + `esbuild.stop()` for hang-free teardown; first-time setup: `npx playwright install chromium webkit`).
- **Isolation & Lighthouse:** `beforeEach` clears cookies/`localStorage` once per context (guarded via `sessionStorage` so seeded trips survive reloads) and mocks external networks + context-level `**/api/map-tile/**` & `**/api/weather**` (intercepting SW fetches). Lighthouse runs with `workers: 1` (target `100/100`, `CLS = 0.00`).
- **Required E2E Suites:**
  - `tests/e2e/full-site-audit.spec.ts` — All 4 Keep-Alive pages + primary controls + English copy & Google Maps URL checks.
  - `tests/e2e/random-user-journey.spec.ts` — `@e2e-user-journey-audit` auto-runs `2` deterministic route seeds by default (`road-rail` with `hasAirport: false` + international via `resolveDefaultJourneySeeds()`, override with `TEST_SEED`), verifying `0 ₫` delta, auto-save (no bottom Save CTA), pin-only map focus, and direct `#timeline` reopen.
  - `tests/e2e/no-full-rerender.spec.ts` — Keep-Alive zero DOM churn (`added === 0 && removed === 0` on tab switch).
  - `tests/e2e/viewport-budget.spec.ts` — Mobile chrome `<= 42%`, chip row count, fixed overlap checks.
- **Hard Failure Conditions:** Any `console.error`, `console.warn` (including `Large payload warning`), `pageerror`, `weberror`, `HTTP >= 400`, or horizontal overflow (`scrollWidth > clientWidth`) **FAILS** the audit.

## 6. Design Tokens, Motion & Cross-Browser Notes

- **Tokens & Contrast:** Base tokens in `src/core/ui/styles/theme-tokens.css`, overridden per theme plugin in `src/themes/`. Controlled via `body[data-color-scheme="light" | "dark"]` (`>= 4.5:1` contrast). Per-day colors use `--day-color` from `src/features/map/ui/trip-map.element.ts`.
- **Motion & Media:** Sliding `.tp-glider-pill` (`src/core/ui/glider.helper.ts`), all animations disabled under `prefers-reduced-motion: reduce`. List/detail thumbnails target `320px`/`640px` WebP/AVIF with two-layer LQIP blur fade and `5s` timeout fallback.
- **Cross-Browser:** Skip `startViewTransition` where unsupported/unstable (WebKit); precede `dvh` with `vh`/`%` fallback for Safari 15; use `overflow-x: clip` (not `hidden`) on sticky ancestors.
