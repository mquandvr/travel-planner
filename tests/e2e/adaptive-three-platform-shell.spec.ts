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

    test('Home (<page-trips>) renders bounded compact auto-fill grid across Desktop (3-4 cols), Tablet (2-3 cols), and Mobile (1 col)', async ({ page }, testInfo) => {
        const errors: string[] = [];
        const warnings: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') errors.push(msg.text());
            if (msg.type() === 'warning') warnings.push(msg.text());
        });
        page.on('pageerror', err => errors.push(err.message));

        await mockExternalNetwork(page);
        await page.route('**/sw-register.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await page.goto('/#home');

        const base = createShanghaiTrip();
        const cities = ['Thượng Hải', 'Đà Nẵng', 'Tokyo', 'Đà Lạt', 'Phú Quốc', 'Bangkok', 'Seoul', 'Singapore', 'Huế', 'Osaka'];
        const trips = cities.map((dest, idx) => ({
            ...base,
            id: `home-grid-trip-${idx + 1}`,
            headline: `Hành trình ${idx + 3} ngày khám phá ${dest}`,
            request: { ...base.request, destination: dest },
            budget: { ...base.budget, totalVnd: 10_000_000 + idx * 1_500_000 }
        }));
        await seedTrips(page, trips);
        await page.evaluate(() => {
            localStorage.setItem('tp_lang_v1', 'vi');
            localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: 'light', layout: 'topbar' }));
        });
        await page.reload();
        await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });

        const project = testInfo.project.name;
        const metrics = await page.evaluate(() => {
            const cards = Array.from(document.querySelectorAll<HTMLElement>('.tp-hist-card'));
            const rows = new Map<number, number>();
            cards.forEach(c => {
                const top = Math.round(c.getBoundingClientRect().top);
                rows.set(top, (rows.get(top) || 0) + 1);
            });
            const cols = rows.size > 0 ? Array.from(rows.entries()).sort((a, b) => a[0] - b[0])[0][1] : 0;
            const first = cards[0].getBoundingClientRect();
            const cover = cards[0].querySelector<HTMLElement>('.tp-hist-cover-wrap')!.getBoundingClientRect();
            const btnH = Math.round(cards[0].querySelector<HTMLElement>('.tp-hist-actions .btn')!.getBoundingClientRect().height);
            const fullyVisible = cards.filter(c => {
                const r = c.getBoundingClientRect();
                return r.top >= 0 && r.bottom <= window.innerHeight;
            }).length;
            return {
                platform: document.documentElement.dataset.platform,
                cols,
                cardW: Math.round(first.width),
                cardH: Math.round(first.height),
                coverH: Math.round(cover.height),
                btnH,
                fullyVisible,
                overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
            };
        });

        expect(metrics.platform).toBe(project);
        expect(metrics.coverH).toBeLessThanOrEqual(116);
        expect(metrics.overflowX).toBeLessThanOrEqual(1);

        if (project === 'desktop') {
            expect(metrics.cols, 'Desktop 1440px must show 3-4 columns').toBeGreaterThanOrEqual(3);
            expect(metrics.cardW, 'Desktop card width <= 440px').toBeLessThanOrEqual(440);
            expect(metrics.cardH, 'Desktop compact card height <= 270px').toBeLessThanOrEqual(270);
            expect(metrics.fullyVisible, 'At least 6 full cards visible above the fold on 1440x900').toBeGreaterThanOrEqual(6);

            // Single-result search must keep single-column card width (auto-fill, never stretch full-width)
            await page.locator('#tp-hist-search').fill('Osaka');
            await expect(page.locator('.tp-hist-card')).toHaveCount(1);
            const singleW = await page.locator('.tp-hist-card').first().evaluate(el => Math.round(el.getBoundingClientRect().width));
            expect(singleW, 'Single filtered card must keep auto-fill column width <= 440px').toBeLessThanOrEqual(440);
        } else if (project === 'tablet') {
            expect(metrics.cols, 'Tablet 834px must show 2-3 columns').toBeGreaterThanOrEqual(2);
            expect(metrics.cardW).toBeLessThanOrEqual(440);
            expect(metrics.btnH, 'Tablet action buttons >= 44px').toBeGreaterThanOrEqual(44);
        } else {
            expect(metrics.cols, 'Mobile 375px must show 1 column').toBe(1);
            expect(metrics.btnH, 'Mobile action buttons >= 44px').toBeGreaterThanOrEqual(44);
        }

        expect(errors).toEqual([]);
        expect(warnings).toEqual([]);
    });

    test('Split-Map left list column renders locked-aspect thumbnails on Step 2 Hotels and Step 3 Food', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name === 'mobile', 'Split-Map dual-column check applies to Desktop and Tablet');
        const { errors, warnings } = await setupSeededTripPage(page);
        await page.locator('page-planner #tp-tab-hotels').click();
        const mapBtn = page.locator('page-planner [data-enter-split-map="hotels"], page-planner #btn-toggle-hotel-map').first();
        await mapBtn.click();
        const hotelThumb = page.locator('page-planner .tp-hotel-card.is-compact-list .tp-hotel-compact-media').first();
        await hotelThumb.waitFor({ state: 'visible' });
        const hotelRect = await hotelThumb.boundingBox();
        expect(hotelRect).not.toBeNull();
        expect(hotelRect!.width).toBeGreaterThanOrEqual(80);
        expect(hotelRect!.height).toBeGreaterThanOrEqual(72);

        await page.locator('page-planner #tp-tab-food').click();
        const foodMapBtn = page.locator('page-planner .tp-keep-alive-pane[data-keep-alive-tab="food"] [data-enter-split-map="food"], page-planner .tp-keep-alive-pane[data-keep-alive-tab="food"] .tp-tablet-map-pill').first();
        await foodMapBtn.click();
        const foodThumb = page.locator('page-planner .tp-keep-alive-pane[data-keep-alive-tab="food"] trip-place-card[layout="compact"] .tp-place-thumb-frame').first();
        await foodThumb.waitFor({ state: 'visible' });
        const foodRect = await foodThumb.boundingBox();
        expect(foodRect).not.toBeNull();
        expect(foodRect!.width).toBeGreaterThanOrEqual(76);
        expect(foodRect!.height).toBeGreaterThanOrEqual(70);
        expect(errors).toEqual([]);
        expect(warnings).toEqual([]);
    });
});
