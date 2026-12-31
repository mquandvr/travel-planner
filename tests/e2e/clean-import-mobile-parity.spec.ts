import path from 'node:path';
import { test, expect } from '@playwright/test';

const SHANGHAI_JSON_PATH = path.resolve(process.cwd(), 'data/shanghai-suzhou-hangzhou-tet-2027.trip.json');

test.describe('Session 36: Clean-state JSON import, 1-to-1 data fidelity, font parity & 370x804 / 804x371 mobile', () => {
    test.beforeEach(async ({ context }) => {
        await context.route(/firebaseio\.com|workers\.dev|nominatim|overpass|wikimedia|wikipedia|wikidata|mapillary|open-meteo/i, route => route.abort());
    });

    test('Desktop 1440x900: clean import shows progress, 0 VND delta, 40 blocks, HSR legs & zero font snap', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'Desktop fidelity check runs on Chromium');
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/?env=test#home', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            localStorage.clear();
            sessionStorage.clear();
            document.getElementById('tp-guide-hint')?.remove();
        });
        await page.reload({ waitUntil: 'networkidle' });
        await page.evaluate(() => { document.getElementById('tp-guide-hint')?.remove(); });

        const fontBefore = await page.evaluate(() => {
            const mono = document.querySelector('.tp-mono');
            return {
                mono: mono ? getComputedStyle(mono).fontFamily : '',
                fontFaceCount: document.fonts ? document.fonts.size : -1
            };
        });
        expect(fontBefore.fontFaceCount).toBe(0);
        expect(fontBefore.mono).toMatch(/monospace/i);

        await page.setInputFiles('#tp-hist-import-file', SHANGHAI_JSON_PATH);
        await expect(page.locator('.tp-hist-card')).toHaveCount(1);
        await expect(page.locator('tp-import-progress .tp-imp-prog')).toBeVisible();

        await page.locator('[data-timeline-id="trip-sh-sz-hz-tet-2027"]').click();
        await page.waitForSelector('#el-itinerary-timeline .tp-vtl-item');

        const fontAfter = await page.evaluate(() => getComputedStyle(document.querySelector('#tp-history-count')!).fontFamily);
        expect(fontAfter).toBe(fontBefore.mono);

        const headerText = await page.locator('#el-itinerary-timeline trip-header-bar').innerText();
        expect(headerText).toContain('Thượng Hải – Tô Châu – Hàng Châu');
        expect(headerText).toContain('GMT+8');

        const budgetPillText = await page.locator('#el-itinerary-timeline #btn-toggle-budget-rail').innerText();
        expect(budgetPillText).toContain('57.646.405');

        await expect(page.locator('#el-itinerary-timeline .tp-vtl-item')).toHaveCount(40);
        await page.locator('#el-itinerary-timeline .tp-day-card-pill[data-day-filter="1"]').click();
        await expect(page.locator('#el-itinerary-timeline .tp-vtl-item')).toHaveCount(11);
        await expect(page.locator('#el-itinerary-timeline')).toContainText('Bay Juneyao Airlines HO1328');
        await expect(page.locator('#el-itinerary-timeline')).toContainText('CÓ MẶT GA HỒNG KIỀU 12:00');

        // Verify #history never drops bookedCosts (no 22.5M combo wipe)
        await page.locator('#btn-nav-home').click();
        await expect(page.locator('.tp-hist-card').first()).not.toContainText('22.582.370');
        await expect(page.locator('.tp-hist-card').first()).toContainText(/57\.646\.405|60\.926\.056/);

        // Verify Step 1 HO1328 + 3 HSR legs, Step 2 3 hotels, Step 3 14 food, Step 4 16 play
        await page.locator('[data-open-id="trip-sh-sz-hz-tet-2027"]').click();
        await page.waitForSelector('#el-itinerary .tp-tabs');
        const flightsPane = page.locator('#el-itinerary .tp-keep-alive-pane[data-keep-alive-tab="flights"]');
        await expect(flightsPane).toContainText('HO1328');
        await expect(flightsPane.locator('.tp-ic-leg-row')).toHaveCount(3);

        await page.locator('#el-itinerary [data-tab="hotels"]').first().click();
        await expect(page.locator('#el-itinerary .tp-keep-alive-pane[data-keep-alive-tab="hotels"] .tp-hotel-card')).toHaveCount(3);

        await page.locator('#el-itinerary [data-tab="food"]').first().click();
        await expect(page.locator('#el-itinerary .tp-keep-alive-pane[data-keep-alive-tab="food"] trip-place-card')).toHaveCount(14);

        await page.locator('#el-itinerary [data-tab="play"]').first().click();
        await expect(page.locator('#el-itinerary .tp-keep-alive-pane[data-keep-alive-tab="play"] trip-place-card')).toHaveCount(16);
    });

    test('Mobile iPhone 370x804 portrait & 804x371 landscape: <= 42% portrait chrome, below-header fullscreen map, 0px overflow', async ({ browser }) => {
        for (const vp of [
            { width: 370, height: 804, isLandscape: false },
            { width: 804, height: 371, isLandscape: true }
        ]) {
            const mCtx = await browser.newContext({
                viewport: { width: vp.width, height: vp.height },
                userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
                hasTouch: true,
                isMobile: true
            });
            await mCtx.route(/firebaseio\.com|workers\.dev|nominatim|overpass|wikimedia|wikipedia|wikidata|mapillary|open-meteo/i, route => route.abort());
            const page = await mCtx.newPage();
            await page.goto('/?env=test#home', { waitUntil: 'networkidle' });
            await page.evaluate(() => { document.getElementById('tp-guide-hint')?.remove(); });
            await page.setInputFiles('#tp-hist-import-file', SHANGHAI_JSON_PATH);
            await expect(page.locator('.tp-hist-card')).toHaveCount(1);
            await page.locator('[data-timeline-id="trip-sh-sz-hz-tet-2027"]').evaluate((el: HTMLElement) => el.click());
            await page.waitForSelector('#el-itinerary-timeline .tp-day-head');

            const metrics = await page.evaluate(() => {
                const doc = document.documentElement;
                const dayHead = document.querySelector('#el-itinerary-timeline .tp-day-head')!;
                const sticky = document.querySelector('#el-itinerary-timeline .tp-itinerary-sticky-header')!;
                return {
                    platform: doc.dataset.platform,
                    overflowPx: doc.scrollWidth - doc.clientWidth,
                    dayHeadTop: Math.round(dayHead.getBoundingClientRect().top),
                    stickyPos: getComputedStyle(sticky).position
                };
            });
            expect(metrics.platform).toBe('mobile');
            expect(metrics.overflowPx).toBeLessThanOrEqual(0);
            if (!vp.isLandscape) {
                expect(metrics.dayHeadTop / vp.height).toBeLessThanOrEqual(0.42);
            } else {
                expect(metrics.stickyPos).toBe('static');
            }

            await page.locator('#el-itinerary-timeline [data-tl-pane="map"]').first().evaluate((el: HTMLElement) => el.click());
            await page.waitForTimeout(250);
            const mapMetrics = await page.evaluate(() => {
                const flush = document.querySelector('#el-itinerary-timeline .tp-tl-map-flush')!;
                const topbar = document.querySelector('#el-itinerary-timeline .tp-mob-map-topbar')!;
                const hdr = document.querySelector('.tp-header')!;
                return {
                    pos: getComputedStyle(flush).position,
                    rect: flush.getBoundingClientRect(),
                    topbarDisplay: getComputedStyle(topbar).display,
                    hdrH: Math.round(hdr.getBoundingClientRect().height)
                };
            });
            expect(mapMetrics.pos).toBe('fixed');
            expect(Math.round(mapMetrics.rect.top)).toBe(mapMetrics.hdrH);
            expect(Math.round(mapMetrics.rect.width)).toBe(vp.width);
            expect(Math.round(mapMetrics.rect.height)).toBe(vp.height - mapMetrics.hdrH);
            expect(mapMetrics.topbarDisplay).toBe('flex');
            await mCtx.close();
        }
    });
});
