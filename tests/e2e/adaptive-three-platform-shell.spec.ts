import { expect, test, type Page } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

async function setupSeededTripPage(page: Page, url = '/#home'): Promise<{ errors: string[]; warnings: string[]; apiRequests: string[] }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const apiRequests: string[] = [];
    page.on('console', msg => {
        if (msg.type() === 'error') errors.push(msg.text());
        if (msg.type() === 'warning') warnings.push(msg.text());
    });
    page.on('pageerror', err => errors.push(err.message));

    await page.route('**/*', route => {
        const reqUrl = route.request().url();
        if (reqUrl.includes('/api/') && !reqUrl.includes('/api/map-tile/')) {
            apiRequests.push(reqUrl);
        }
        if (reqUrl.startsWith('http://127.0.0.1:') || reqUrl.startsWith('http://localhost:') || reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
            return route.continue();
        }
        if (route.request().resourceType() === 'image') {
            return route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await mockExternalNetwork(page);
    await page.route('**/sw-register.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await page.route('**/api/map-tile/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }));

    await page.goto(url);
    await seedTrips(page, [createShanghaiTrip()]);
    await page.evaluate(() => {
        localStorage.setItem('tp_lang_v1', 'vi');
        localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: 'light', layout: 'topbar' }));
    });
    await page.reload();
    await page.locator('[data-open-id]').first().click();
    await page.locator('#tp-res-headline').waitFor({ state: 'visible' });
    return { errors, warnings, apiRequests };
}

test.describe('3-Tier Isolated Adaptive UI & Live Shell Swap', () => {
    test.use({ serviceWorkers: 'block' });

    test('matches isolated Desktop / Tablet / Mobile shell contracts on current project viewport', async ({ page }, testInfo) => {
        const { errors, warnings } = await setupSeededTripPage(page);
        const project = testInfo.project.name;

        const platform = await page.evaluate(() => document.documentElement.dataset.platform);
        expect(platform).toBe(project);

        await page.locator('page-planner #tp-tab-hotels').click();
        await page.locator('page-planner [data-keep-alive-tab="hotels"]:not([hidden]) .tp-hotel-card').first().waitFor({ state: 'visible' });

        if (project === 'desktop') {
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-list-sidebar')).toBeVisible();
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotel-ota-links').first()).toBeVisible();
        } else if (project === 'tablet') {
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-list-sidebar')).toHaveCount(0);
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-tablet-filter-bar')).toBeVisible();
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotel-aside.is-tablet-minimal').first()).toBeVisible();
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotel-ota-links')).toHaveCount(0);

            // Tablet compact total-only budget pill hides verbose label
            const budgetPillState = await page.evaluate(() => {
                const btn = document.querySelector<HTMLElement>('page-planner #btn-toggle-budget-rail');
                const left = btn?.querySelector<HTMLElement>('.tp-budget-pill-left');
                const amt = btn?.querySelector<HTMLElement>('[data-bind="budget-amount"]');
                return {
                    isLeftHidden: Boolean(left && getComputedStyle(left).display === 'none'),
                    amountText: amt?.textContent?.trim() || ''
                };
            });
            expect(budgetPillState.isLeftHidden, 'Tablet budget pill must collapse verbose label to total-only pill').toBe(true);
            expect(budgetPillState.amountText.length).toBeGreaterThan(2);

            // Slide-Over Filter Drawer opens and closes on Apply
            await page.locator('page-planner #tp-hotel-tablet-filter-drawer > summary').click();
            await expect(page.locator('page-planner #tp-hotel-tablet-filter-drawer[open] .tp-fs-done-btn')).toBeVisible();
            await page.locator('page-planner #tp-hotel-tablet-filter-drawer .tp-fs-done-btn').click();
            await expect(page.locator('page-planner #tp-hotel-tablet-filter-drawer[open]')).toHaveCount(0);

            // Tablet Food & Play also omit 260px left sidebar & show compact filter bar + minimal price aside
            for (const tab of ['food', 'play'] as const) {
                await page.locator(`page-planner #tp-tab-${tab}`).click();
                await page.locator(`page-planner [data-keep-alive-tab="${tab}"]:not([hidden]) trip-place-card`).first().waitFor({ state: 'visible' });
                await expect(page.locator(`page-planner [data-keep-alive-tab="${tab}"] .tp-list-sidebar`)).toHaveCount(0);
                await expect(page.locator(`page-planner [data-keep-alive-tab="${tab}"] .tp-tablet-filter-bar`)).toBeVisible();
                await expect(page.locator(`page-planner [data-keep-alive-tab="${tab}"] .tp-place-tablet-aside`).first()).toBeVisible();
            }
        } else {
            // Mobile: stays locked to mobile even when rotated landscape 812x375
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-list-sidebar')).toHaveCount(0);
            await page.setViewportSize({ width: 812, height: 375 });
            await page.waitForTimeout(220);
            const afterRotatePlatform = await page.evaluate(() => document.documentElement.dataset.platform);
            expect(afterRotatePlatform, 'Phone hardware must stay locked on mobile even in landscape 812x375').toBe('mobile');
        }

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${project}: zero horizontal overflow`).toBeLessThanOrEqual(1);
        expect(errors).toEqual([]);
        expect(warnings).toEqual([]);
    });

    test('Desktop Live Window Resize swaps desktop -> tablet -> mobile -> desktop preserving 100% state with 0 extra API calls', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'desktop', 'Live window resize shell swap runs on Desktop Chrome');
        const { errors, warnings, apiRequests } = await setupSeededTripPage(page);

        // Set up state: go to Food tab, type a search query, verify initial Desktop shell
        await page.locator('page-planner #tp-tab-food').click();
        await page.locator('page-planner [data-keep-alive-tab="food"]:not([hidden]) trip-place-card').first().waitFor({ state: 'visible' });
        await expect(page.locator('page-planner [data-keep-alive-tab="food"] .tp-list-sidebar')).toBeVisible();

        const searchInput = page.locator('page-planner [data-keep-alive-tab="food"] #tp-place-search');
        await searchInput.fill('Bao');
        await page.waitForTimeout(80);
        const pickedBefore = await page.locator('page-planner [data-keep-alive-tab="food"] .tp-place-row.is-selected').count();
        const apiCountBeforeSwap = apiRequests.length;

        // 1. Resize 1440 -> 960 (Tablet Split-Screen)
        await page.setViewportSize({ width: 960, height: 900 });
        await expect.poll(() => page.evaluate(() => document.documentElement.dataset.platform)).toBe('tablet');
        await expect(page.locator('page-planner [data-keep-alive-tab="food"] .tp-list-sidebar')).toHaveCount(0);
        await expect(page.locator('page-planner [data-keep-alive-tab="food"] .tp-tablet-filter-bar')).toBeVisible();
        await expect(page.locator('page-planner [data-keep-alive-tab="food"] #tp-place-search')).toHaveValue('Bao');
        const ovTablet = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(ovTablet).toBeLessThanOrEqual(1);

        // 2. Resize 960 -> 500 (Narrow Mobile Window)
        await page.setViewportSize({ width: 500, height: 840 });
        await expect.poll(() => page.evaluate(() => document.documentElement.dataset.platform)).toBe('mobile');
        await expect(page.locator('page-planner [data-keep-alive-tab="food"] .tp-list-sidebar')).toHaveCount(0);
        await expect(page.locator('page-planner [data-keep-alive-tab="food"] #tp-place-search')).toHaveValue('Bao');
        const ovMobile = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(ovMobile).toBeLessThanOrEqual(1);

        // 3. Resize 500 -> 1440 (Back to Desktop)
        await page.setViewportSize({ width: 1440, height: 900 });
        await expect.poll(() => page.evaluate(() => document.documentElement.dataset.platform)).toBe('desktop');
        await expect(page.locator('page-planner [data-keep-alive-tab="food"] .tp-list-sidebar')).toBeVisible();
        await expect(page.locator('page-planner [data-keep-alive-tab="food"] #tp-place-search')).toHaveValue('Bao');
        const pickedAfter = await page.locator('page-planner [data-keep-alive-tab="food"] .tp-place-row.is-selected').count();
        expect(pickedAfter).toBe(pickedBefore);
        expect(apiRequests.length, 'Live Shell Swap must make 0 extra API requests').toBe(apiCountBeforeSwap);
        const ovDesktop = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(ovDesktop).toBeLessThanOrEqual(1);
        expect(errors).toEqual([]);
        expect(warnings).toEqual([]);
    });
});
