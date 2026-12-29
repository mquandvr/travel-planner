import { expect, test } from './fixtures/v8-coverage.fixture';
import { STORAGE_KEY, mockExternalNetwork } from './fixtures/trip-fixtures';
import { assertPlaceActionsInScope, installClipboardSpy } from './fixtures/place-actions-audit.helper';
import { assertItineraryDailyPriceSync } from './fixtures/itinerary-price-audit.helper';
import {
    assertCleanViewport,
    buildMockHotelsResponse,
    buildMockWeatherResponse,
    cleanupTripById,
    computeExpectedBudgetVnd,
    hasJammedPascalCase,
    isWithinDestinationBounds,
    resolveDefaultJourneySeeds,
    sampleJourney,
    toDdMmYyyy,
    type PersistedTripAudit
} from './fixtures/random-journey.helper';

const TINY_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
);

test.describe('E2E Random User Journey Audit (A → Z)', () => {
    const envSeed = process.env.TEST_SEED ? Number.parseInt(process.env.TEST_SEED, 10) : NaN;
    const journeyCases = Number.isFinite(envSeed)
        ? [{ label: `seed=${envSeed}`, seed: envSeed }]
        : resolveDefaultJourneySeeds(20261227);

    for (const journeyCase of journeyCases) {
    test(`audits full random journey (${journeyCase.label})`, async ({ page, context }) => {
        const journey = sampleJourney(journeyCase.seed);
        expect(journey.origin.name, 'Origin and destination must differ').not.toBe(journey.destination.name);
        console.log('[RANDOM-JOURNEY-AUDIT]', JSON.stringify({
            seed: journey.seed,
            routeGroup: journey.routeGroup,
            origin: journey.origin.name,
            destination: journey.destination.name,
            hasAirport: journey.destination.hasAirport,
            departDate: journey.departIso,
            returnDate: journey.returnIso,
            days: journey.days,
            adults: journey.adults,
            weatherWindow: journey.weatherWindow
        }));

        await installClipboardSpy(page);
        await mockExternalNetwork(page);
        await page.route('**/sw-register.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await context.route('**/api/map-tile/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }));
        await context.route('**/api/hotels**', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(buildMockHotelsResponse(journey))
        }));
        await context.route('**/api/weather**', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(buildMockWeatherResponse(journey))
        }));
        await context.route(/^https:\/\//i, route => {
            const headers = { 'access-control-allow-origin': '*' };
            if (route.request().resourceType() === 'image' || /\.(jpg|jpeg|png|webp)(\?|$)/i.test(route.request().url())) {
                return route.fulfill({ status: 200, headers, contentType: 'image/png', body: TINY_PNG });
            }
            return route.fulfill({ status: 200, headers, contentType: 'application/json', body: '{}' });
        });

        const consoleErrors: string[] = [];
        const consoleWarnings: string[] = [];
        const pageErrors: string[] = [];
        const webErrors: string[] = [];
        const httpErrors: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
            if (msg.type() === 'warning') consoleWarnings.push(msg.text());
        });
        page.on('pageerror', err => pageErrors.push(err.message));
        context.on('weberror', err => webErrors.push(err.error().message));
        page.on('response', res => {
            if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.url()}`);
        });

        let createdTripId = '';
        try {
            await page.goto('/#home');
            await page.evaluate(async () => {
                localStorage.setItem('tp_lang_v1', 'vi');
                localStorage.setItem('du_hi_guide_dismissed', '1');
                localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({
                    theme: 'default-theme',
                    layout: 'topbar',
                    colorScheme: 'light',
                    imageQuality: 'balanced',
                    imageTimeoutMs: 5000,
                    importProgressDefault: 'expanded'
                }));
                if ('serviceWorker' in navigator) {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(regs.map(r => r.unregister()));
                }
            });
            await page.reload();
            await page.locator('#btn-hist-new').waitFor({ state: 'visible' });

            // Stage 1: Create new trip with sampled persona
            await page.locator('#btn-hist-new').click();
            await page.locator('#tp-trip-form').waitFor({ state: 'visible' });
            await page.locator('#tp-origin').fill(journey.origin.name);
            await page.locator('#tp-destination').fill(journey.destination.name);
            await page.locator('#tp-depart-display').fill(toDdMmYyyy(journey.departIso));
            await page.locator('#tp-depart-display').dispatchEvent('change');
            await page.locator('#tp-return-display').fill(toDdMmYyyy(journey.returnIso));
            await page.locator('#tp-return-display').dispatchEvent('change');
            await page.locator('#tp-adults').fill(String(journey.adults));
            await page.locator('#tp-adults').dispatchEvent('change');
            await assertCleanViewport(page, 'trip-form');
            await page.locator('#btn-submit-trip').click();
            await page.locator('page-planner:not([hidden]) #tp-tab-flights').waitFor({ state: 'visible', timeout: 25_000 });

            // Stage 2: Walk & actually select items across all 5 planner steps
            await page.locator('page-planner #tp-tab-flights').click();
            const selectTransportBtn = page.locator('page-planner [data-select-flight-id], page-planner [data-select-train-id]').first();
            await selectTransportBtn.waitFor({ state: 'visible', timeout: 10_000 });
            await selectTransportBtn.click();
            await assertCleanViewport(page, 'planner-flights');

            await page.locator('page-planner #tp-tab-hotels').click();
            const hotelTitleLoc = page.locator('page-planner .tp-hotel-name-h');
            await hotelTitleLoc.first().waitFor({ state: 'visible', timeout: 10_000 });
            const hotelNames = await hotelTitleLoc.allTextContents();
            expect(hotelNames.length, 'At least one hotel card must render').toBeGreaterThan(0);
            for (const hName of hotelNames.slice(0, 5)) {
                expect(hasJammedPascalCase(hName), `Jammed PascalCase hotel name: "${hName}"`).toBe(false);
            }
            const selectHotelBtn = page.locator('page-planner [data-select-hotel-id]').first();
            await selectHotelBtn.click();
            await assertPlaceActionsInScope(page, 'page-planner [data-keep-alive-tab="hotels"] .tp-hotel-card', 'journey-hotels', { shouldCheckPopoverClamp: true });
            await assertCleanViewport(page, 'planner-hotels');

            await page.locator('page-planner #tp-tab-food').click();
            const foodPickBtn = page.locator('page-planner [data-keep-alive-tab="food"] [data-place-pick]').first();
            await foodPickBtn.waitFor({ state: 'visible', timeout: 10_000 });
            await foodPickBtn.click();
            await assertPlaceActionsInScope(page, 'page-planner [data-keep-alive-tab="food"] trip-place-card', 'journey-food');
            await assertCleanViewport(page, 'planner-food');

            await page.locator('page-planner #tp-tab-play').click();
            const playPickBtn = page.locator('page-planner [data-keep-alive-tab="play"] [data-place-pick]').first();
            await playPickBtn.waitFor({ state: 'visible', timeout: 10_000 });
            await playPickBtn.click();
            await expect(playPickBtn).toHaveClass(/btn-accent/);
            await expect(playPickBtn).toHaveClass(/is-selected/);
            await assertPlaceActionsInScope(page, 'page-planner [data-keep-alive-tab="play"] trip-place-card', 'journey-play');
            await assertCleanViewport(page, 'planner-play');

            // Step 5: Build Schedule (route optimization) -> Apply into <page-itinerary>
            await page.locator('page-planner [data-next-tab="map"]').click();
            await page.locator('page-planner [data-keep-alive-tab="map"]:not([hidden]) #btn-map-apply').waitFor({ state: 'visible' });
            await assertCleanViewport(page, 'planner-map');
            await page.locator('page-planner #btn-map-apply').click();
            await page.locator('page-itinerary:not([hidden])').waitFor({ state: 'visible' });
            await assertItineraryDailyPriceSync(page, `random-journey-seed-${journey.seed}`);
            expect(await page.locator('page-itinerary [data-tl-save-plan]').count(), 'Timeline must auto-save without bottom Save CTA').toBe(0);
            const vpW = page.viewportSize()?.width ?? 1440;
            const isCompactView = vpW <= 920;
            const isDesktopView = vpW >= 1200;
            const tlCardTitle = page.locator('page-itinerary .tp-vtl-item[data-tl-place-id] .tp-slot-title-static').first();
            const tlDrawer = page.locator('page-itinerary #tp-place-detail-drawer');
            if (isDesktopView) {
                await expect(page.locator('page-itinerary .tp-tl-main-pair.is-desktop-split')).toBeVisible();
                await tlCardTitle.click();
                await page.locator('page-itinerary #el-timeline-map .tp-map-popup').first().waitFor({ state: 'visible', timeout: 8_000 });
                expect(await page.locator('page-itinerary #el-timeline-map [data-pin-id]').count(), 'Timeline map must render destination pins').toBeGreaterThan(0);
                await assertPlaceActionsInScope(page, 'page-itinerary .tp-vtl-item[data-tl-place-id]', 'journey-timeline');
            } else {
                await tlCardTitle.click();
                await expect(tlDrawer).toBeVisible();
                if (isCompactView) {
                    await expect(page.locator('page-itinerary [data-tl-pane="schedule"]')).toHaveAttribute('aria-selected', 'true');
                } else {
                    await expect(page.locator('page-itinerary .tp-map-popup')).toHaveCount(0);
                }
                await tlDrawer.locator('#btn-detail-drawer-close').click();
                await expect(tlDrawer).toBeHidden();
                await assertPlaceActionsInScope(page, 'page-itinerary .tp-vtl-item[data-tl-place-id]', 'journey-timeline');
                const tlFocusPinBtn = page.locator('page-itinerary .tp-vtl-item[data-tl-place-id] .tp-btn-locate-map[data-tl-focus-id]').first();
                await tlFocusPinBtn.click();
                await page.locator('page-itinerary #el-timeline-map .tp-map-popup').first().waitFor({ state: 'visible', timeout: 8_000 });
                expect(await page.locator('page-itinerary #el-timeline-map [data-pin-id]').count(), 'Timeline map must render destination pins').toBeGreaterThan(0);
                if (isCompactView) {
                    await page.locator('page-itinerary [data-tl-pane="schedule"]').click();
                }
            }
            await assertCleanViewport(page, 'itinerary-days');

            // Stage 3: Verify persisted trip data, exact budget math, addresses, geo bounds, weather & images
            const audit = await page.evaluate((key) => {
                const raw = localStorage.getItem(key);
                const list = raw ? (JSON.parse(raw) as PersistedTripAudit[]) : [];
                const newest = list[0] ?? null;
                const brokenImgs = Array.from(document.querySelectorAll<HTMLImageElement>('page-itinerary img'))
                    .filter(img => {
                        if (img.classList.contains('tp-map-tile') && img.hidden && !img.getAttribute('src')) return false;
                        const src = img.getAttribute('src') || '';
                        if (src.startsWith('data:image/svg+xml')) return false;
                        return img.complete && img.naturalWidth === 0;
                    })
                    .map(img => img.getAttribute('src') || 'empty');
                return { newest, brokenImgs, bodyHasRawSvg: /data:image\/svg\+xml/i.test(document.body.innerText) };
            }, STORAGE_KEY);

            expect(audit.newest, 'Created trip must be saved in localStorage').not.toBeNull();
            const trip = audit.newest!;
            createdTripId = trip.id;
            expect(trip.request.origin).toBe(journey.origin.name);
            expect(trip.request.destination).toBe(journey.destination.name);
            expect(trip.request.days).toBe(journey.days);
            expect(trip.request.adults).toBe(journey.adults);
            expect(audit.brokenImgs, `Broken images in itinerary: ${audit.brokenImgs.join(', ')}`).toEqual([]);
            expect(audit.bodyHasRawSvg, 'Raw data:image/svg+xml must not appear in visible text').toBe(false);

            // Budget math check: non-zero selections & diff === 0 VND between persisted total and recomputed total
            const expectedTotal = computeExpectedBudgetVnd(trip);
            const savedTotal = Number(trip.budget?.totalVnd || 0);
            expect(savedTotal, 'Selected transport/hotel/places must produce a non-zero total budget').toBeGreaterThan(0);
            expect(Math.abs(savedTotal - expectedTotal), `Budget mismatch: saved=${savedTotal}, expected=${expectedTotal}`).toBe(0);
            expect((trip.hotels || []).some(item => item.selected), 'Selected hotel must be persisted').toBe(true);
            expect((trip.places || []).some(item => item.selected && (item.category === 'food' || item.category === 'play')), 'Selected food/play place must be persisted').toBe(true);

            // Address & regional geo bounds checks for selected items
            const destLower = journey.destination.name.toLowerCase();
            const enLower = journey.destination.enName.toLowerCase();
            for (const h of (trip.hotels || []).filter(item => item.selected)) {
                expect(hasJammedPascalCase(h.name || ''), `Jammed hotel name: ${h.name}`).toBe(false);
                if (h.address) {
                    const addrLower = h.address.toLowerCase();
                    expect(addrLower.includes(destLower) || addrLower.includes(enLower), `Hotel address "${h.address}" must match ${journey.destination.name}`).toBe(true);
                }
                if (typeof h.lat === 'number' && typeof h.lng === 'number') {
                    expect(isWithinDestinationBounds(h.lat, h.lng, journey.destination), `Hotel coords out of bounds for ${journey.destination.name}`).toBe(true);
                }
            }
            for (const p of (trip.places || []).filter(item => item.selected)) {
                if (typeof p.lat === 'number' && typeof p.lng === 'number') {
                    expect(isWithinDestinationBounds(p.lat, p.lng, journey.destination), `Place ${p.name} coords (${p.lat},${p.lng}) out of bounds for ${journey.destination.name}`).toBe(true);
                }
            }

            // Weather sanity check & full-page weather dialog inside <trip-header-bar>
            const wxBtn = page.locator('page-itinerary trip-header-bar .tp-wx-inline-trigger');
            if (await wxBtn.isVisible()) {
                await wxBtn.click();
                await page.locator('page-itinerary #tp-wx-fs-dialog').waitFor({ state: 'visible' });
                await page.locator('page-itinerary #tp-wx-fs-dialog #btn-wx-fs-close').click();
                await page.locator('page-itinerary #tp-wx-fs-dialog').waitFor({ state: 'hidden' });
            }
            if (trip.weather?.destination) {
                const w = trip.weather.destination;
                if (typeof w.avgMinC === 'number' && typeof w.avgMaxC === 'number') {
                    expect(w.avgMaxC).toBeGreaterThanOrEqual(w.avgMinC);
                    expect(w.avgMinC).toBeGreaterThan(-40);
                    expect(w.avgMaxC).toBeLessThan(55);
                }
            }

            // Open Budget & Checklist Slide-Over Drawer (default closed), then switch to Guide/Sources tab
            await expect(page.locator('page-itinerary #tp-budget-rail')).toBeHidden();
            await page.locator('page-itinerary #btn-toggle-budget-rail').click();
            await page.locator('#tp-budget-fs-dialog').waitFor({ state: 'visible' });
            await assertCleanViewport(page, 'itinerary-budget');
            await page.locator('#btn-budget-fs-close').click();
            await page.locator('#tp-budget-fs-dialog').waitFor({ state: 'hidden' });
            await page.locator('page-itinerary #tp-tab-sources').click();
            await assertCleanViewport(page, 'itinerary-sources');

            // Return to <page-trips> and confirm saved card matches, then reopen timeline
            const isCompact = (page.viewportSize()?.width ?? 1440) <= 920;
            if (isCompact) {
                await page.evaluate(() => {
                    document.querySelector('#el-bottom-nav')?.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="home"]')?.click();
                });
            } else {
                await page.locator('#btn-nav-home').click();
            }
            const savedCard = page.locator(`.tp-hist-card[data-item-id="${createdTripId}"]`);
            await savedCard.waitFor({ state: 'visible' });
            await expect(savedCard).toContainText(journey.destination.name);
            await savedCard.locator('[data-timeline-id]').click();
            await page.locator('page-itinerary:not([hidden])').waitFor({ state: 'visible' });
            expect(page.url(), 'Opening trip timeline must route directly to #timeline').toContain('#timeline');
            await assertCleanViewport(page, 'itinerary-reopened');
        } finally {
            if (createdTripId) await cleanupTripById(page, createdTripId);
        }

        expect(httpErrors, `HTTP >= 400: ${httpErrors.join(' | ')}`).toEqual([]);
        expect(pageErrors, `pageerrors: ${pageErrors.join(' | ')}`).toEqual([]);
        expect(webErrors, `weberrors: ${webErrors.join(' | ')}`).toEqual([]);
        expect(consoleErrors, `console.error: ${consoleErrors.join(' | ')}`).toEqual([]);
        expect(consoleWarnings, `console.warn: ${consoleWarnings.join(' | ')}`).toEqual([]);
    });
    }
});
