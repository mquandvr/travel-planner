# NotebookLM Data Bridge

Module: `src/features/notebook-bridge/`. Lets users collect trip data in NotebookLM with provided prompts, then import the resulting bilingual JSON into the app.

## Layers
- `domain/notebook-schema.types.ts` — JSON schema (places, hotels, `flights`, `trains`, `returnTrains`, `transports`, `fill_missing`).
- `domain/notebook-prompt.helper.ts` — Prompt 1 (step-1 scope) and Prompt 2 (full plan); both request bilingual `vi`/`en` output and lightweight images (`.webp`, `.avif`, Wikimedia `640px` thumbnails).
- `domain/notebook-json.validator.ts`, `notebook-import-guards.helper.ts`, `notebook-transport.sanitizer.ts` — validation and sanitising (file type and size ≤ 2 MB).
- `domain/notebook-merge.helper.ts` — merge into the current plan (`fill_missing` only fills gaps).
- `infrastructure/notebook-hydration.service.ts` — background hydration (images, coordinates).
- `ui/notebook-bridge-dialog.renderer.ts`, `ui/import-progress.element.ts` (`<tp-import-progress>`, non-blocking progress pill).

Bindings: `itinerary/ui/bindings/bind-notebook.ts`, `bind-notebook-import.helper.ts`. Server-side parser: [server/notebook-parser.js](../server/notebook-parser.js).

## Flow
1. User copies Prompt 1/2 → runs it in NotebookLM → downloads JSON.
2. Uploads `.json` in the dialog (non-JSON or > 2 MB is rejected with a toast).
3. Validate → sanitise → merge → open timeline directly (no intermediate pipeline step) → hydrate in background.

Tests: `tests/ut/notebook-bridge.test.js`, `free-apis-notebook.test.js`; E2E Test 5/6.
