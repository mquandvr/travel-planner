# Transport — Flights & Trains

Module: `src/features/transport/` (public API via `index.ts`).

## 1. Strategy Registry
`domain/transport-registry.ts` registers one strategy per mode; each provides data selection and a renderer:
- `flight-transport.strategy.ts` / `flight-transport.renderer.ts`
- `train-transport.strategy.ts` / `train-transport.renderer.ts`
- `rail-network.data.ts` — regular and high-speed rail network (VN `SE`/`SJourney`/`HSR`, international `G/D`, Shinkansen, KTX, TGV).

For routes with no direct rail (e.g. island/sea crossings), the train strategy suggests multimodal options (station + ferry) or switching to flights.

## 2. Train UI
- Filters: train type (all / high-speed / regular), class (soft seat, 6-berth, 4-berth VIP, business), time window (morning/afternoon/night), sort (best/fastest/cheapest).
- Clicking a train card (click only, no hover) opens the station route map (`#tp-train-map-preview`, `#el-train-route-map`) with dedicated train markers.
- Tab transitions use GPU `transform + opacity` (240 ms) and keep route bar and outbound/return tabs fixed.
- Files: `ui/train-section.renderer.ts`, `trains.helper.ts`, `train-transport.css`, bindings in `itinerary/ui/bindings/bind-trains.helper.ts`.

## 3. Mixed Legs, Budget & Timeline
- Outbound and return can be the same mode or mixed (e.g. flight out, train back) via `getSelectedLegTransport`.
- Selected legs feed `Chặng bay / Phương tiện chính` in the detailed budget (`budget-detail.helper.ts`) and the total budget bar.
- `station` stops (departure/arrival station with coordinates and times) are inserted into Day 1 / last day of the schedule and shown with a train icon on the map.

## 4. NotebookLM
Schema supports `trains`, `returnTrains`, `transports`, and flights with `mode: "train"` — see [NOTEBOOK_BRIDGE.md](NOTEBOOK_BRIDGE.md).

## 5. Tests
`tests/ut/train-transport.test.js`, `tests/ut/transport-registry.test.js`, plus E2E in `full-matrix-and-audit.spec.ts` (train scenario incl. no-rail route).
