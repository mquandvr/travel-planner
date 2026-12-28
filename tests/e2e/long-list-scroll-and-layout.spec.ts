import { expect, test, type Page } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

function createLongListShanghaiTrip() {
    const base = createShanghaiTrip();
    const extraHotels = Array.from({ length: 56 }, (_, i) => ({
        ...base.hotels[0],
        id: `ht-long-${i}`,
        name: `Shanghai Hotel ${i + 1}`,
        area: i % 2 === 0 ? 'Huangpu' : 'Pudong',
        address: `${100 + i} Nanjing East Rd, Shanghai`,
        lat: 31.23 + (i % 10) * 0.004,
        lng: 121.47 + Math.floor(i / 10) * 0.004,
        selected: i === 0,
        imageUrl: '',
        images: []
    }));
    const extraPlaces = Array.from({ length: 56 }, (_, i) => ({
        ...base.places[0],
        id: `pl-long-${i}`,
        name: i % 2 === 0 ? `Shanghai Bistro ${i + 1}` : `Shanghai Spot ${i + 1}`,
        category: (i % 2 === 0 ? 'food' : 'play') as 'food' | 'play',
        area: i % 3 === 0 ? 'Huangpu' : 'JingAn',
        lat: 31.22 + (i % 10) * 0.004,
        lng: 121.45 + Math.floor(i / 10) * 0.004,
        selected: i < 2,
        imageUrl: '',
        images: []
    }));
    return {
        ...base,
        id: 'trip-sh-long-list',
        hotels: extraHotels,
        places: [...base.places, ...extraPlaces]
    };
}

async function assertFullWidthTopToolbar(page: Page, tab: string, label: string): Promise<void> {
    const geo = await page.evaluate(tabName => {
        const grid = document.querySelector<HTMLElement>(`page-planner [data-keep-alive-tab="${tabName}"] .tp-split-grid`);
        const bar = grid?.querySelector<HTMLElement>(':scope > .tp-split-top-toolbar');
        const list = grid?.querySelector<HTMLElement>(':scope > .tp-split-list-col');
        const map = grid?.querySelector<HTMLElement>(':scope > .tp-split-map-col');
        const gR = grid?.getBoundingClientRect();
        const bR = bar?.getBoundingClientRect();
        const lR = list?.getBoundingClientRect();
        const mR = map?.getBoundingClientRect();
        return {
            hasDirectBar: Boolean(bar),
            barW: bR?.width ?? 0,
            gridW: gR?.width ?? 0,
            barH: bR?.height ?? 0,
            aboveList: Boolean(bR && lR && bR.bottom <= lR.top + 2),
            aboveMap: Boolean(bR && mR && bR.bottom <= mR.top + 2)
        };
    }, tab);
    expect(geo.hasDirectBar, `${label}: toolbar must be direct child of .tp-split-grid`).toBe(true);
    expect(geo.barW, `${label}: toolbar must span full width`).toBeGreaterThanOrEqual(geo.gridW * 0.98);
    expect(geo.aboveList, `${label}: toolbar must sit above list column`).toBe(true);
    expect(geo.aboveMap, `${label}: toolbar must sit above map column`).toBe(true);
    expect(geo.barH, `${label}: toolbar height <= 110px`).toBeGreaterThan(0);
    expect(geo.barH, `${label}: toolbar height <= 110px`).toBeLessThanOrEqual(110);
}

test.describe('Long-List Scroll Queue, Sidebar Scroll & Full-Width Split Map Toolbar', () => {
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
            return route.fulfill({ status: 200, contentType: 'application/json', body: '{"query":{"pages":{}}}' });
        });
        await mockExternalNetwork(page);
        await page.route('**/sw-register.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await page.route('**/api/map-tile/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }));
    });

    test('List sidebar scrolls independently, Split Map toolbar spans 100%, and 56+ items emit 0 HTTP 429', async ({ page }) => {
        const status429: string[] = [];
        const consoleErrors: string[] = [];
        page.on('response', res => {
            if (res.status() === 429) status429.push(res.url());
        });
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', err => consoleErrors.push(err.message));

        await page.goto('/#home');
        await seedTrips(page, [createLongListShanghaiTrip()]);
        await page.evaluate(() => {
            localStorage.setItem('tp_lang_v1', 'vi');
            localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: 'light', layout: 'topbar' }));
        });
        await page.reload();
        await page.locator('[data-open-id]').first().click();
        await page.locator('#tp-res-headline').waitFor({ state: 'visible' });

        const vp = page.viewportSize() ?? { width: 1440, height: 900 };
        const isDesktop = vp.width >= 1024;
        const isMobile = vp.width < 768;

        // 1. Hotels: List Mode sidebar scroll + Split Map full-width top toolbar
        await page.locator('page-planner #tp-tab-hotels').click();
        await page.locator('page-planner [data-keep-alive-tab="hotels"]:not([hidden]) .tp-hotel-card').first().waitFor({ state: 'visible' });
        if (isDesktop) {
            const sb = await page.evaluate(() => {
                const el = document.querySelector<HTMLElement>('page-planner [data-keep-alive-tab="hotels"] .tp-list-sidebar');
                if (!el) return { exists: false, overflowY: '', moved: false };
                const overflowY = getComputedStyle(el).overflowY;
                const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
                if (maxScroll > 0) el.scrollTop = maxScroll;
                return { exists: true, overflowY, moved: maxScroll > 0 ? el.scrollTop > 0 : true };
            });
            expect(sb.exists).toBe(true);
            expect(sb.overflowY).toBe('auto');
            expect(sb.moved).toBe(true);

            await page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-list-sidebar [data-enter-split-map]').click();
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-split-surface.is-split-map')).toBeVisible();
            await assertFullWidthTopToolbar(page, 'hotels', 'hotels-split');

            // Scroll Split Map list column from top to bottom
            await page.evaluate(() => {
                const listCol = document.querySelector<HTMLElement>('page-planner [data-keep-alive-tab="hotels"] .tp-split-list-col');
                if (listCol) listCol.scrollTop = listCol.scrollHeight;
            });
            await page.locator('page-planner [data-keep-alive-tab="hotels"] [data-exit-split-map]').click();
        } else if (!isMobile) {
            await page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-mobile-map-chip[data-enter-split-map]').click();
            await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-split-surface.is-split-map')).toBeVisible();
            await assertFullWidthTopToolbar(page, 'hotels', 'hotels-tablet-split');
            await page.locator('page-planner [data-keep-alive-tab="hotels"] [data-exit-split-map]').click();
        }

        // 2. Food & Play: Split Map top toolbar + scroll through long list
        for (const tab of ['food', 'play'] as const) {
            await page.locator(`page-planner #tp-tab-${tab}`).click();
            await page.locator(`page-planner [data-keep-alive-tab="${tab}"]:not([hidden]) trip-place-card`).first().waitFor({ state: 'visible' });
            if (isDesktop) {
                await page.locator(`page-planner [data-keep-alive-tab="${tab}"] .tp-btn-toggle-map[data-enter-split-map]`).click();
                await assertFullWidthTopToolbar(page, tab, `${tab}-split`);
                await page.evaluate(t => {
                    const col = document.querySelector<HTMLElement>(`page-planner [data-keep-alive-tab="${t}"] .tp-split-list-col`);
                    if (col) col.scrollTop = col.scrollHeight;
                }, tab);
                await page.locator(`page-planner [data-keep-alive-tab="${tab}"] [data-exit-split-map]`).first().click();
            }
        }

        expect(status429, 'Zero HTTP 429 allowed').toEqual([]);
        expect(consoleErrors, 'Zero console/page errors allowed').toEqual([]);
        const overflow = await page.evaluate(() => ({
            scrollW: document.documentElement.scrollWidth,
            clientW: document.documentElement.clientWidth
        }));
        expect(overflow.scrollW).toBeLessThanOrEqual(overflow.clientW + 1);
    });
});
