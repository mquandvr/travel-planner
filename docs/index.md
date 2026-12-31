# Documentation Index (`docs/index.md`)

> **Mandatory Entry Point (Docs-First Protocol):** Read this index at the start of any task, open the relevant `docs/*.md` file(s) before planning or editing, and update them in the same session whenever architecture, shared APIs, domain flows, or quality gates change.

## 1. Task-to-Doc Routing Table

| Task / Request Type | Required Reading (Before Planning) | Reverse-Sync Target (If Changed) |
| :--- | :--- | :--- |
| Routing, Keep-Alive pages, shell boot, lazy chunks, storage, IndexedDB, SW, CloudDB sync | `docs/architecture.md`, `docs/shared-catalog.md` | `docs/architecture.md` |
| New UI component, card, action bar, popover, address/copy, map links, image loading, CSS | `docs/shared-catalog.md`, `docs/quality-gates.md` | `docs/shared-catalog.md` |
| Budget math, route optimization, 3-tier itinerary, timeline navigation, NotebookLM Bridge, weather | `docs/domain-flows.md`, `docs/shared-catalog.md` | `docs/domain-flows.md` |
| Writing/updating UT, CFT, Playwright E2E, static checks, bundle/line limits, viewport QA | `docs/quality-gates.md` | `docs/quality-gates.md` |
| Bug fix (any surface or recurring defect) | Domain doc above + `.agents/skills/systemic-quality-guard/SKILL.md` | Affected `docs/*.md` + `HANDOVER.md` |
| Audit, release readiness, pre-commit check | All 4 core docs below + `.agents/skills/audit/SKILL.md` | `HANDOVER.md` |

## 2. Core Living Docs

| File | Scope | Max Lines |
| :--- | :--- | ---: |
| `docs/architecture.md` | 4 Keep-Alive pages, Light-DOM morphing, lazy chunks, storage/SW, CloudDB payload budget | 250 |
| `docs/shared-catalog.md` | Single Source of Truth catalog (`src/common/**`, `src/services/**`, shared `<*>` elements) | 250 |
| `docs/domain-flows.md` | Core business invariants: budget, route/itinerary, `#timeline`, NotebookLM, weather | 250 |
| `docs/quality-gates.md` | File/bundle/naming budgets, Mobile Viewport Budget, V8 coverage, Playwright & telemetry gates | 250 |
| `docs/place-image-pipeline.md` | Real photo resolution pipeline for Hotels, Food, and Play (OSM/Wikidata/Wikimedia/Mapillary, Geo-Fence, cache, UI lifecycle) | 250 |
| `docs/agents-skills-mcp.md` | Inventory of current workspace skills (`.agents/skills/`), agents/subagents, and active MCP servers (`chrome-devtools-mcp`) | 250 |

## 3. Related Governance Files

- `AGENTS.md` — Global invariants & mandatory Docs-First / Reverse-Sync dispatcher (`<= 160` lines).
- `HANDOVER.md` — Cross-session status, verification snapshot, gotchas, and next-session backlog.
- `scripts/checks/check-docs.js` — Automated doc-drift gate (`npm run check:docs`), executed inside `npm run check:all`.
- `.agents/skills/systemic-quality-guard/SKILL.md` — Architectural invariants & Incident-to-Guard loop.
- `.agents/skills/project-engineering/SKILL.md` — 5W2H + SDD (`Spec -> Implement -> Verify`) workflow.
- `.agents/skills/session-handover/SKILL.md` — Session start/end lifecycle for `HANDOVER.md`.
- `.agents/skills/audit/SKILL.md` — Full multi-tier audit and auto-fix procedure.
