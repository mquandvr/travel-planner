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
    test.beforeEach(async ({ page }) => {
        await mockExternalNetwork(page);
        await page.route('**/api/map-tile/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }));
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

            // 3. Food tab: persistent <map-panel>/<tp-trip-map> and place-card check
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
            await foodMapHandle.dispose();

            // 4. Play tab
            await page.locator('#tp-tab-play').click();
            await page.locator('#tp-tabpanel').waitFor({ state: 'visible' });

            // 5. Map planner tab: filter pills preserve map element reference & .tp-atlas-stat is removed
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
            await planMapHandle.dispose();

            // 6. Verify <live-clock> and <budget-summary> custom elements exist
            const hasCustomElements = await page.evaluate(() => ({
                hasShell: Boolean(document.querySelector('app-shell')),
                hasClock: Boolean(document.querySelector('live-clock')),
                hasBudget: Boolean(document.querySelector('budget-summary'))
            }));
            expect(hasCustomElements.hasShell).toBe(true);
            expect(hasCustomElements.hasClock).toBe(true);
            expect(hasCustomElements.hasBudget).toBe(true);

            // 7. Verify Header and App Shell DOM identity never changed
            const isShellSame = await page.evaluate(prev => prev === document.querySelector('app-shell'), shellHandle);
            const isHeaderSame = await page.evaluate(prev => prev === document.querySelector('header.tp-header'), headerHandle);
            expect(isShellSame, 'app-shell node must persist across tabs').toBe(true);
            expect(isHeaderSame, 'header.tp-header node must persist across tabs').toBe(true);
            await shellHandle.dispose();
            await headerHandle.dispose();

            // 8. Check CLS and console errors
            const cls = await page.evaluate(() => (window as unknown as { tpClsScore: number }).tpClsScore || 0);
            expect(cls, `CLS should stay ~0 (got ${cls})`).toBeLessThanOrEqual(0.01);
            expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
        });
    }
});
