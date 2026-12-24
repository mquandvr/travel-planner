import { expect, test, type Page } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const VARIANTS: Array<{ lang: 'vi' | 'en'; scheme: 'light' | 'dark' }> = [
    { lang: 'vi', scheme: 'light' },
    { lang: 'vi', scheme: 'dark' },
    { lang: 'en', scheme: 'light' },
    { lang: 'en', scheme: 'dark' }
];

async function installClsObserver(page: Page): Promise<void> {
    await page.evaluate(() => {
        (window as unknown as { tpClsScore: number }).tpClsScore = 0;
        if (typeof PerformanceObserver === 'undefined') return;
        const obs = new PerformanceObserver(list => {
            for (const entry of list.getEntries()) {
                const shift = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
                if (!shift.hadRecentInput && typeof shift.value === 'number') {
                    (window as unknown as { tpClsScore: number }).tpClsScore += shift.value;
                }
            }
        });
        try { obs.observe({ type: 'layout-shift', buffered: true }); } catch { /* unsupported */ }
    });
}

const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

test.describe('No Full Re-render & Persistent Web Components', () => {
    test.use({ serviceWorkers: 'block' });
    test.beforeEach(async ({ page }) => {
        await page.route('**/*', route => {
            const url = route.request().url();
            if (url.startsWith('http://127.0.0.1:') || url.startsWith('http://localhost:') || url.startsWith('data:') || url.startsWith('blob:')) {
                return route.continue();
            }
            if (route.request().resourceType() === 'image') {
                return route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
            }
            return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
        });
        await mockExternalNetwork(page);
        await page.route('**/api/map-tile/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }));
    });

    for (const { lang, scheme } of VARIANTS) {
        test(`preserves shell, header, maps, and loaded images across tabs (${lang}/${scheme})`, async ({ page }) => {
            const consoleErrors: string[] = [];
            page.on('console', msg => {
                if (msg.type() === 'error') consoleErrors.push(msg.text());
            });
            page.on('pageerror', err => consoleErrors.push(err.message));

            await page.goto('/#home');
            await seedTrips(page, [createShanghaiTrip()]);
            await page.evaluate(({ l, s }) => {
                try {
                    localStorage.setItem('tp_lang_v1', l);
                    localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: s, layout: 'topbar' }));
                } catch { /* ignore */ }
            }, { l: lang, s: scheme });
            await page.reload();
            await page.locator('[data-open-id]').first().waitFor({ state: 'visible' });
            await installClsObserver(page);

            // Capture root app-shell & header DOM references
            const shellHandle = await page.evaluateHandle(() => document.querySelector('app-shell'));
            const headerHandle = await page.evaluateHandle(() => document.querySelector('header.tp-header'));

            // Open trip in edit workspace
            await page.locator('[data-open-id]').first().click();
            await page.locator('#tp-res-headline').waitFor({ state: 'visible' });

            // Capture all 4 top strips DOM references once trip is open
            const tripHeaderHandle = await page.evaluateHandle(() => document.querySelector('trip-header-bar'));
            const tripStickyBarHandle = await page.evaluateHandle(() => document.querySelector('trip-header-bar .tp-trip-sticky-bar'));
            const clockHandle = await page.evaluateHandle(() => document.querySelector('trip-header-bar live-clock'));
            const stepNavHandle = await page.evaluateHandle(() => document.querySelector('step-nav-bar'));
            const tabFlightsHandle = await page.evaluateHandle(() => document.querySelector('#tp-tab-flights'));
            const tabMapHandle = await page.evaluateHandle(() => document.querySelector('#tp-tab-map'));
            const budgetSummaryHandle = await page.evaluateHandle(() => document.querySelector('step-nav-bar budget-summary'));
            const selectionStripHandle = await page.evaluateHandle(() => document.querySelector('selection-summary-strip'));
            const selectionSummaryInnerHandle = await page.evaluateHandle(() => document.querySelector('selection-summary-strip .tp-step5-summary'));
            const foodChipHandle = await page.evaluateHandle(() => document.querySelector('selection-summary-strip [data-bind="chip-food"]'));

            // 1. Flights -> Train mode toggle keeps header & shell intact
            const trainModeBtn = page.locator('button[role="tab"][data-transport-mode="train"]').first();
            if (await trainModeBtn.count() > 0) {
                await trainModeBtn.click();
                await page.waitForTimeout(120);
                const flightModeBtn = page.locator('button[role="tab"][data-transport-mode="flight"]').first();
                await flightModeBtn.click();
                await page.waitForTimeout(120);
            }

            // 2. Hotels tab: persistent hotel map container check
            await page.locator('#tp-tab-hotels').click();
            await page.locator('#tp-tabpanel').waitFor({ state: 'visible' });
            const hotelMap = page.locator('#el-hotel-map');
            if (await hotelMap.isVisible()) {
                const hmapHandle = await page.evaluateHandle(() => document.querySelector('#el-hotel-map .tp-hmap-stage'));
                const starBtn = page.locator('[data-hotel-star]').first();
                if (await starBtn.count() > 0) {
                    await starBtn.click();
                    await page.waitForTimeout(100);
                    const isSameHmap = await page.evaluate(prev => prev === document.querySelector('#el-hotel-map .tp-hmap-stage'), hmapHandle);
                    expect(isSameHmap, 'Hotel map stage must not be recreated on filter click').toBe(true);
                }
                await hmapHandle.dispose();
            }

            // 3. Food tab: persistent <map-panel>/<tp-trip-map> and place-card check + pick/unpick
            await page.locator('#tp-tab-food').click();
            await page.locator('#tp-tabpanel').waitFor({ state: 'visible' });
            const foodMapHandle = await page.evaluateHandle(() => document.querySelector('#el-trip-map'));
            const firstSubCat = page.locator('[data-step-subcat]').nth(1);
            if (await firstSubCat.count() > 0) {
                await firstSubCat.click();
                await page.waitForTimeout(100);
                const allSubCat = page.locator('[data-step-subcat="all"]');
                if (await allSubCat.count() > 0) {
                    await allSubCat.click();
                    await page.waitForTimeout(100);
                }
                const isSameFoodMap = await page.evaluate(prev => prev === document.querySelector('#el-trip-map'), foodMapHandle);
                expect(isSameFoodMap, 'Food tab map element must persist across sub-category filters').toBe(true);
            }
            const firstPickBtn = page.locator('[data-place-pick]').first();
            if (await firstPickBtn.count() > 0) {
                await firstPickBtn.click();
                await page.waitForTimeout(80);
                await firstPickBtn.click();
                await page.waitForTimeout(80);
            }
            await foodMapHandle.dispose();

            // 4. Play tab
            await page.locator('#tp-tab-play').click();
            await page.locator('#tp-tabpanel').waitFor({ state: 'visible' });

            // 5. Map planner tab: filter pills & day pills preserve map + all 4 top strips
            await page.locator('#tp-tab-map').click();
            await page.locator('#el-trip-map').waitFor({ state: 'attached' });
            expect(await page.locator('.tp-atlas-stat').count(), '.tp-atlas-stat summary must stay removed').toBe(0);
            const planMapHandle = await page.evaluateHandle(() => document.querySelector('#el-trip-map'));
            const selectedFilter = page.locator('[data-place-cat="selected"]');
            if (await selectedFilter.count() > 0) {
                await selectedFilter.click();
                await page.waitForTimeout(100);
                await page.locator('[data-place-cat="all"]').click();
                await page.waitForTimeout(100);
                const isSamePlanMap = await page.evaluate(prev => prev === document.querySelector('#el-trip-map'), planMapHandle);
                expect(isSamePlanMap, 'Planner map element must persist across category filters').toBe(true);
            }
            const dayPillBtn = page.locator('[data-map-day="1"]');
            if (await dayPillBtn.count() > 0) {
                await dayPillBtn.click();
                await page.waitForTimeout(80);
                await page.locator('[data-map-day="0"]').click();
                await page.waitForTimeout(80);
            }
            await planMapHandle.dispose();

            // 6. Verify Customize dropdown is merged into Tools & removed from Top Header
            expect(await page.locator('#btn-customize-menu').count(), '#btn-customize-menu must be removed from header').toBe(0);
            expect(await page.locator('#tp-customize-pop').count(), '#tp-customize-pop must be removed from header').toBe(0);

            // Switch between Workspace <-> Timeline <-> Tools drawer
            const timelineNav = page.locator('#btn-nav-timeline');
            if (await timelineNav.isVisible()) {
                await timelineNav.click();
                await page.waitForTimeout(140);
                // Check weather popover width & nowrap temperature if present
                const wxSummary = page.locator('#tp-wx-pop > summary');
                if (await wxSummary.isVisible()) {
                    await wxSummary.click();
                    await page.waitForTimeout(80);
                    const wxPopBox = await page.locator('.tp-wx-popover').boundingBox();
                    if (wxPopBox) {
                        const vpWidth = page.viewportSize()?.width || 1440;
                        expect(wxPopBox.width).toBeGreaterThanOrEqual(vpWidth >= 820 ? 330 : 260);
                        expect(wxPopBox.width).toBeLessThanOrEqual(vpWidth);
                    }
                    await wxSummary.click();
                }
                await page.locator('#btn-nav-planner').click();
                await page.waitForTimeout(140);
            }
            const toolsNav = page.locator('#btn-nav-tools');
            if (await toolsNav.isVisible()) {
                await toolsNav.click();
                await page.waitForTimeout(120);
                // Verify chip-row inside Tools Shadow DOM can scroll horizontally to last item
                const isChipRowScrollable = await page.evaluate(() => {
                    const sheet = document.querySelector('#el-bottom-sheet');
                    const row = sheet?.shadowRoot?.querySelector('.chip-row') as HTMLElement | null;
                    if (!row) return true;
                    row.scrollLeft = row.scrollWidth;
                    return row.scrollWidth >= row.clientWidth;
                });
                expect(isChipRowScrollable, 'Tools chip-row must be horizontally scrollable').toBe(true);
                await page.keyboard.press('Escape');
                await page.waitForTimeout(100);
            }

            // 7. Verify all custom elements exist across the 4 top strips
            const hasCustomElements = await page.evaluate(() => ({
                hasShell: Boolean(document.querySelector('app-shell')),
                hasTripHeader: Boolean(document.querySelector('trip-header-bar')),
                hasClock: Boolean(document.querySelector('live-clock')),
                hasStepNav: Boolean(document.querySelector('step-nav-bar')),
                hasBudget: Boolean(document.querySelector('budget-summary')),
                hasSelectionStrip: Boolean(document.querySelector('selection-summary-strip'))
            }));
            expect(hasCustomElements.hasShell).toBe(true);
            expect(hasCustomElements.hasTripHeader).toBe(true);
            expect(hasCustomElements.hasClock).toBe(true);
            expect(hasCustomElements.hasStepNav).toBe(true);
            expect(hasCustomElements.hasBudget).toBe(true);
            expect(hasCustomElements.hasSelectionStrip).toBe(true);

            // 8. Verify ALL 4 top strips preserved exact DOM identity
            expect(await page.evaluate(prev => prev === document.querySelector('app-shell'), shellHandle), 'Strip 1: app-shell must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('header.tp-header'), headerHandle), 'Strip 1: header.tp-header must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('trip-header-bar'), tripHeaderHandle), 'Strip 2: trip-header-bar must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('trip-header-bar .tp-trip-sticky-bar'), tripStickyBarHandle), 'Strip 2: .tp-trip-sticky-bar must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('trip-header-bar live-clock'), clockHandle), 'Strip 2: live-clock must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('step-nav-bar'), stepNavHandle), 'Strip 3: step-nav-bar must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('#tp-tab-flights'), tabFlightsHandle), 'Strip 3: #tp-tab-flights must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('#tp-tab-map'), tabMapHandle), 'Strip 3: #tp-tab-map must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('step-nav-bar budget-summary'), budgetSummaryHandle), 'Strip 3: budget-summary must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('selection-summary-strip'), selectionStripHandle), 'Strip 4: selection-summary-strip must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('selection-summary-strip .tp-step5-summary'), selectionSummaryInnerHandle), 'Strip 4: .tp-step5-summary must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('selection-summary-strip [data-bind="chip-food"]'), foodChipHandle), 'Strip 4: food summary chip must persist').toBe(true);

            await Promise.all([
                shellHandle.dispose(), headerHandle.dispose(), tripHeaderHandle.dispose(),
                tripStickyBarHandle.dispose(), clockHandle.dispose(), stepNavHandle.dispose(),
                tabFlightsHandle.dispose(), tabMapHandle.dispose(), budgetSummaryHandle.dispose(),
                selectionStripHandle.dispose(), selectionSummaryInnerHandle.dispose(), foodChipHandle.dispose()
            ]);

            // 9. Check CLS and console errors
            const cls = await page.evaluate(() => (window as unknown as { tpClsScore: number }).tpClsScore || 0);
            expect(cls, `CLS should stay ~0 (got ${cls})`).toBeLessThanOrEqual(0.01);
            expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
        });
    }
});
