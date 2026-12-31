import { test, expect, type Page } from '@playwright/test';
import { mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

const SEEDED_TRIP = {
    id: 'trip-two-mode-qa-1',
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    request: {
        origin: 'Ho Chi Minh City',
        destination: 'Shanghai',
        departDate: '2027-02-10',
        returnDate: '2027-02-12',
        days: 3,
        adults: 2,
        children: 0,
        hotelRooms: 1,
        language: 'vi'
    },
    budget: { totalVnd: 18500000, perPersonVnd: 9250000, breakdown: { flights: 8000000, hotels: 6000000, food: 2500000, play: 2000000 } },
    flights: [],
    returnFlights: [],
    hotels: [
        {
            id: 'ht-sh-1',
            name: 'JW Marriott Shanghai Tomorrow Square',
            localName: '上海明天广场JW万豪酒店',
            area: 'People Square',
            address: '399 Nanjing West Road, Huangpu, Shanghai',
            addressLocal: '上海市黄浦区南京西路399号',
            city: 'Shanghai',
            lat: 31.2304,
            lng: 121.4737,
            stars: '5',
            rating: '9.1',
            estimatedNightlyVnd: 3000000,
            totalEstimatedVnd: 6000000,
            selected: true,
            checkInDay: 1,
            stayNights: 2
        }
    ],
    places: [
        {
            id: 'pl-bund',
            name: 'The Bund',
            localName: '外滩',
            category: 'play',
            area: 'Huangpu',
            city: 'Shanghai',
            address: 'Zhongshan East 1st Road, Huangpu, Shanghai',
            addressLocal: '上海市黄浦区中山东一路',
            lat: 31.2400,
            lng: 121.4900,
            priceVnd: 0,
            priceNote: 'Miễn phí',
            highlight: 'Walk along the historic riverfront promenade',
            openHours: '00:00 - 24:00',
            rating: 4.8,
            selected: true,
            day: 1,
            days: [1]
        },
        {
            id: 'pl-yuyuan',
            name: 'Yu Garden',
            localName: '豫园',
            category: 'play',
            area: 'Huangpu',
            city: 'Shanghai',
            address: '218 Anren Street, Huangpu, Shanghai',
            addressLocal: '上海市黄浦区安仁街218号',
            lat: 31.2272,
            lng: 121.4921,
            priceVnd: 150000,
            priceNote: '150.000 ₫',
            highlight: 'Classical Ming-dynasty Chinese garden and bazaar',
            openHours: '09:00 - 16:30',
            rating: 4.7,
            selected: true,
            day: 1,
            days: [1]
        },
        {
            id: 'pl-xiaolongbao',
            name: 'Nanxiang Steamed Bun Restaurant',
            localName: '南翔馒头店',
            category: 'food',
            area: 'Huangpu',
            city: 'Shanghai',
            address: '85 Yuyuan Road, Huangpu, Shanghai',
            addressLocal: '上海市黄浦区豫园路85号',
            lat: 31.2268,
            lng: 121.4925,
            priceVnd: 220000,
            priceNote: '220.000 ₫',
            highlight: 'Famous soup dumplings near Yu Garden',
            openHours: '08:30 - 21:00',
            rating: 4.5,
            selected: true,
            day: 1,
            days: [1]
        },
        {
            id: 'pl-xintiandi',
            name: 'Xintiandi',
            localName: '新天地',
            category: 'play',
            area: 'Huangpu',
            city: 'Shanghai',
            address: '181 Taicang Road, Huangpu, Shanghai',
            addressLocal: '上海市黄浦区太仓路181号',
            lat: 31.2225,
            lng: 121.4905,
            priceVnd: 0,
            priceNote: 'Miễn phí',
            highlight: 'Shikumen architecture dining and lifestyle district',
            openHours: '10:00 - 22:00',
            rating: 4.6,
            selected: true,
            day: 1,
            days: [1]
        },
        {
            id: 'pl-tianzifang',
            name: 'Tianzifang',
            localName: '田子坊',
            category: 'play',
            area: 'Huangpu',
            city: 'Shanghai',
            address: '210 Taikang Road, Huangpu, Shanghai',
            addressLocal: '上海市黄浦区泰康路210号',
            lat: 31.2096,
            lng: 121.4697,
            priceVnd: 0,
            priceNote: 'Miễn phí',
            highlight: 'Arts and crafts alleys with cafes',
            openHours: '10:00 - 22:00',
            rating: 4.5,
            selected: true,
            day: 2,
            days: [2]
        }
    ],
    itinerary: [
        {
            day: 1,
            date: '2027-02-10',
            title: 'Ngày 1 · Thượng Hải Cổ Điển',
            city: 'Shanghai',
            blocks: [
                { time: '08:00', startTime: '08:00', endTime: '08:45', place: 'Dậy trễ & ăn sáng tại khách sạn', category: 'hotel', detail: 'Nghỉ ngơi chuẩn bị hành trình' },
                { time: '09:00', startTime: '09:00', endTime: '10:30', place: 'The Bund', placeId: 'pl-bund', category: 'play', lat: 31.2400, lng: 121.4900, durationMin: 90, openHours: '00:00 - 24:00' },
                { time: '11:00', startTime: '11:00', endTime: '12:30', place: 'Yu Garden', placeId: 'pl-yuyuan', category: 'play', lat: 31.2272, lng: 121.4921, durationMin: 90, estimatedCostVnd: 150000, openHours: '09:00 - 16:30' },
                { time: '12:45', startTime: '12:45', endTime: '14:00', place: 'Nanxiang Steamed Bun Restaurant', placeId: 'pl-xiaolongbao', category: 'food', lat: 31.2268, lng: 121.4925, durationMin: 75, estimatedCostVnd: 220000, openHours: '08:30 - 21:00' },
                { time: '15:00', startTime: '15:00', endTime: '17:00', place: 'Xintiandi', placeId: 'pl-xintiandi', category: 'play', lat: 31.2225, lng: 121.4905, durationMin: 120, openHours: '10:00 - 22:00' }
            ]
        },
        {
            day: 2,
            date: '2027-02-11',
            title: 'Ngày 2 · Nghệ Thuật & Phố Cổ',
            city: 'Shanghai',
            blocks: [
                { time: '10:00', startTime: '10:00', endTime: '12:00', place: 'Tianzifang', placeId: 'pl-tianzifang', category: 'play', lat: 31.2096, lng: 121.4697, durationMin: 120, openHours: '10:00 - 22:00' }
            ]
        }
    ],
    checklist: []
};

async function openSeededTimeline(page: Page, scheme: 'light' | 'dark' = 'light'): Promise<void> {
    await page.goto('/#home', { waitUntil: 'domcontentloaded' });
    await seedTrips(page, [SEEDED_TRIP]);
    await page.evaluate(colorScheme => {
        localStorage.setItem('tp_lang_v1', 'vi');
        localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme, layout: 'topbar' }));
    }, scheme);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-open-id]').first().waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('[data-open-id]').first().click();
    await page.locator('#tp-res-headline').waitFor({ state: 'visible', timeout: 15000 });
    const navBtn = page.locator('[data-nav-route="timeline"], #nav-timeline, [data-route="timeline"], button[data-open-timeline]').filter({ hasText: /.*/ });
    if (await navBtn.first().isVisible()) {
        await navBtn.first().click();
    } else {
        await page.evaluate(() => { window.location.hash = '#timeline'; });
    }
    await page.locator('page-itinerary .tp-day-card').first().waitFor({ state: 'visible', timeout: 15000 });
}

test.describe('Two-Mode Responsive List & Map Architecture', () => {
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
        await page.route('**/sw-register.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await page.route('**/api/map-tile/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }));
    });
    test('Mode 1 (Desktop & Tablet >= 768px): In-Place List Detail with Strict Map Decoupling & scrollTop restore', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name === 'mobile', 'Mode 1 applies to Desktop & Tablet >= 768px');
        const errors: string[] = [];
        page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
        page.on('pageerror', err => errors.push(err.message));

        await openSeededTimeline(page, 'light');
        await expect(page.locator('page-itinerary .tp-tl-main-pair.is-desktop-split')).toBeVisible();

        // 1. Pan/drag the right-hand Map to an arbitrary user-controlled position
        const draggedViewport = await page.evaluate(() => {
            const m = document.querySelector('page-itinerary #el-timeline-map') as (HTMLElement & {
                panToCoords?: (lat: number, lng: number, zoom?: number) => void;
                getViewportState?: () => { lat: number; lng: number; zoom: number; isUserControlled: boolean };
            }) | null;
            m?.panToCoords?.(31.2655, 121.5123, 14);
            return m?.getViewportState?.() ?? null;
        });
        expect(draggedViewport?.isUserControlled).toBe(true);

        // 2. Click routine block ("Dậy trễ...") -> must NOT open Detail or move Map
        await page.locator('page-itinerary [data-tl-routine-block="1"]').first().click();
        await expect(page.locator('page-itinerary .tp-inline-detail-panel')).toHaveCount(0);
        await expect(page.locator('page-itinerary #tp-place-detail-drawer[open]')).toHaveCount(0);

        // 3. Scroll the left List column down and record exact scrollTop right before clicking POI
        await page.evaluate(() => {
            const col = document.querySelector<HTMLElement>('page-itinerary .tp-tl-scroll-col');
            if (col) col.scrollTop = 120;
        });
        const targetTrigger = page.locator('page-itinerary [data-open-detail-tl-day="1"][data-open-detail-tl-idx="2"]');
        const savedScroll = await page.evaluate(() => document.querySelector<HTMLElement>('page-itinerary .tp-tl-scroll-col')?.scrollTop ?? 0);
        expect(savedScroll).toBeGreaterThan(0);

        // 4. Click POI item in List -> renders Detail IN-PLACE in List column, Map camera stays 100% frozen
        await targetTrigger.click();
        const inlineDetail = page.locator('page-itinerary .tp-tl-scroll-col .tp-inline-detail-panel');
        await expect(inlineDetail).toBeVisible();
        await expect(inlineDetail).toContainText('Yu Garden');
        await expect(page.locator('page-itinerary #tp-place-detail-drawer[open]')).toHaveCount(0);

        const duringViewport = await page.evaluate(() => {
            const m = document.querySelector('page-itinerary #el-timeline-map') as (HTMLElement & {
                getViewportState?: () => { lat: number; lng: number; zoom: number; isUserControlled: boolean };
            }) | null;
            return m?.getViewportState?.() ?? null;
        });
        expect(duringViewport, 'Map viewport must remain 100% untouched on List item click').toEqual(draggedViewport);

        // 5. Close with × button -> returns to List at exact prior scrollTop, Map STILL untouched
        await inlineDetail.locator('#btn-inline-detail-close').click();
        await expect(inlineDetail).toHaveCount(0);
        const restoredScroll = await page.evaluate(() => document.querySelector<HTMLElement>('page-itinerary .tp-tl-scroll-col')?.scrollTop ?? -1);
        expect(restoredScroll).toBe(savedScroll);
        const afterViewport = await page.evaluate(() => {
            const m = document.querySelector('page-itinerary #el-timeline-map') as (HTMLElement & {
                getViewportState?: () => { lat: number; lng: number; zoom: number; isUserControlled: boolean };
            }) | null;
            return m?.getViewportState?.() ?? null;
        });
        expect(afterViewport, 'Map viewport must remain 100% untouched on Detail close').toEqual(draggedViewport);

        // 6. Verify Escape also closes In-Place Detail
        await page.locator('page-itinerary [data-open-detail-tl-day="1"][data-open-detail-tl-idx="1"]').click();
        await expect(inlineDetail).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(inlineDetail).toHaveCount(0);

        // 7. Explicit locate pin button DOES focus the Map
        await page.locator('page-itinerary [data-tl-focus-id="pl-bund"]').first().click();
        const focusedViewport = await page.evaluate(() => {
            const m = document.querySelector('page-itinerary #el-timeline-map') as (HTMLElement & {
                getViewportState?: () => { lat: number; lng: number; zoom: number };
            }) | null;
            return m?.getViewportState?.() ?? null;
        });
        expect(Math.abs((focusedViewport?.lat ?? 0) - 31.24)).toBeLessThan(0.005);
        expect(errors).toEqual([]);
    });

    test('Mode 2 (Mobile < 768px): Separate List/Map below Header + Marker Bottom Sheet (Light & Dark)', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'mobile', 'Mode 2 applies to Mobile < 768px');
        const errors: string[] = [];
        page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
        page.on('pageerror', err => errors.push(err.message));

        for (const scheme of ['light', 'dark'] as const) {
            await openSeededTimeline(page, scheme);
            await expect(page.locator('page-itinerary .tp-tl-main-pair.is-mob-schedule')).toBeVisible();
            await expect(page.locator('page-itinerary .tp-tl-map-flush')).toBeHidden();

            // Open Mobile Map tab
            await page.locator('page-itinerary [data-tl-pane="map"]').click();
            const mapFlush = page.locator('page-itinerary .tp-tl-map-flush');
            await expect(mapFlush).toBeVisible();

            // Verify Map sits directly below visible main .tp-header and fills to bottom with 0px horizontal overflow
            const geo = await page.evaluate(() => {
                const hdr = document.querySelector<HTMLElement>('.tp-header')?.getBoundingClientRect();
                const map = document.querySelector<HTMLElement>('page-itinerary .tp-tl-map-flush')?.getBoundingClientRect();
                return {
                    hdrTop: hdr?.top ?? -1,
                    hdrBottom: hdr?.bottom ?? 0,
                    hdrH: hdr?.height ?? 0,
                    mapTop: map?.top ?? -1,
                    mapBottom: map?.bottom ?? 0,
                    vpH: window.innerHeight,
                    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
                };
            });
            expect(geo.hdrTop).toBeGreaterThanOrEqual(0);
            expect(geo.hdrH).toBeGreaterThanOrEqual(36);
            expect(Math.abs(geo.mapTop - geo.hdrBottom)).toBeLessThanOrEqual(4);
            expect(Math.abs(geo.mapBottom - geo.vpH)).toBeLessThanOrEqual(4);
            expect(geo.overflowX).toBeLessThanOrEqual(0);

            // Switch to Day 1 on floating bar
            const mobTopbar = page.locator('page-itinerary .tp-mob-map-topbar');
            await expect(mobTopbar).toBeVisible();
            await mobTopbar.locator('[data-day-filter="1"]').click();

            // Tap a marker -> opens rounded Mobile Marker Bottom Sheet with info & >= 44px action buttons
            await page.locator('page-itinerary #el-timeline-map [data-pin-id="pl-xintiandi"]').click();
            const sheet = page.locator('page-itinerary #el-timeline-map .tp-map-mobile-sheet');
            await expect(sheet).toBeVisible();
            await expect(sheet).toContainText('Xintiandi');
            await expect(sheet.locator('.tp-mob-sheet-copy-btn')).toBeVisible();
            await expect(sheet.locator('.tp-mob-sheet-dir-btn')).toBeVisible();
            const sheetGeo = await sheet.evaluate(el => {
                const r = el.getBoundingClientRect();
                const copyR = el.querySelector('.tp-mob-sheet-copy-btn')?.getBoundingClientRect();
                const dirR = el.querySelector('.tp-mob-sheet-dir-btn')?.getBoundingClientRect();
                return { h: r.height, copyH: copyR?.height ?? 0, dirH: dirR?.height ?? 0 };
            });
            expect(sheetGeo.copyH).toBeGreaterThanOrEqual(44);
            expect(sheetGeo.dirH).toBeGreaterThanOrEqual(44);

            // Tap another marker -> updates Bottom Sheet directly to new POI & never shifts stage horizontally
            await page.locator('page-itinerary #el-timeline-map [data-pin-id="pl-xiaolongbao"]').click();
            await expect(sheet).toContainText('Nanxiang Steamed Bun Restaurant');
            const stageX = await page.evaluate(() => Math.round(document.querySelector<HTMLElement>('page-itinerary #el-timeline-map .tp-map-stage')?.getBoundingClientRect().left ?? -1));
            expect(stageX, 'Map stage must never scroll horizontally on marker tap').toBe(0);

            // Close Bottom Sheet with × -> stays on Map
            await sheet.locator('#btn-map-close-popup').click();
            await expect(sheet).toHaveCount(0);
            await expect(mapFlush).toBeVisible();

            // Close Map with topbar × -> returns to List
            await mobTopbar.locator('[data-exit-split-map="days"]').click();
            await expect(page.locator('page-itinerary .tp-tl-main-pair.is-mob-schedule')).toBeVisible();
        }
        expect(errors).toEqual([]);
    });
});
