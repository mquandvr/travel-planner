# Testing & Quality Gates — Du Hí

## 1. Commands
| Command | Purpose |
|---|---|
| `npm run check` | `tsc --noEmit` + ESLint + Stylelint (must be 0 errors/warnings) |
| `npm run check:all` | 15-stage Pre-Flight Gate ([scripts/check-all.js](../scripts/check-all.js)) incl. bundle budget and unit/contract tests |
| `npm run check:fast` / `check:live` | Fast subset / with live API probes |
| `npm test` | `node --test tests/ut/*.test.js tests/cft/*.test.js` |
| `npm run build:web` | Production bundle to `dist-web/` |
| `npm run test:e2e:{desktop,tablet,mobile,all}` | Playwright projects (see below) |

Individual gates: `check:rules`, `check:patterns`, `check:tokens`, `check:dead`, `check:security`, `check:dom`, `check:a11y-perf`, `check:perf`, `check:deps`, `check:i18n`, `check:clean-oop`.

## 2. Unit & Contract (`tests/ut`, `tests/cft`)
Node test runner, no browser. Covers domain logic (route optimizer, budget/timezone, transport registry, train transport), history/merge/tombstones, NotebookLM bridge, image optimizer/LQIP, map tile cache, i18n/bilingual catalog, offline resilience and architecture isolation (`cft`).

## 3. E2E (`tests/e2e`, Playwright)
Config: [playwright.config.ts](../playwright.config.ts) — `fullyParallel: true`, `workers: CI ? 2 : 4`, `webServer.reuseExistingServer: !CI`.

| Project | Engine / device | Viewport |
|---|---|---|
| `desktop` | Desktop Chrome | 1440×900 |
| `tablet` | iPad mini 7, WebKit, touch | 744×1133 |
| `mobile` | iPhone 14, WebKit, touch | 375×812 |

Specs: `full-matrix-and-audit.spec.ts` (VI/EN × Light/Dark across main screens, platform-specific assertions, console-error audit, Lighthouse), `iphone-touch-and-full-flow.spec.ts` (touch + full planning flow). Shared data in `fixtures/trip-fixtures.ts`.

**Isolation rules**: `beforeEach` clears cookies/`localStorage` once per context (guarded by `sessionStorage` so seeded trips survive `page.reload()`); external networks are mocked. Lighthouse runs separately with `workers: 1` to keep scores stable.

First-time setup: `npx playwright install chromium webkit`.

## 4. Budgets & Standards
- Startup payload (`bundle.min.js + index.min.css`) ≤ 550 KB (enforced by `check:perf`).
- Lighthouse target 100/100 Performance, Mobile & Desktop; CLS ≈ 0.
- Browser QA before merge: Desktop 1440×900 and Mobile 390×844, Light/Dark, zero console/network errors.
- Test collections use `test_` prefix on `localhost` or `?env=test`.
