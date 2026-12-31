import { expect, test, type Page } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const VARIANTS: Array<{ lang: 'vi' | 'en'; scheme: 'light' | 'dark' }> = [
    { lang: 'vi', scheme: 'light' },
    { lang: 'en', scheme: 'dark' }
];

const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

async function assertCleanRuntime(page: Page, consoleErrors: string[], consoleWarnings: string[], label: string): Promise<void> {
    const overflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth
    }));
    expect(overflow.scrollW, `${label}: horizontal overflow ${overflow.scrollW} > ${overflow.clientW}`).toBeLessThanOrEqual(overflow.clientW + 1);
    expect(consoleErrors, `${label}: console/page errors`).toEqual([]);
    expect(consoleWarnings, `${label}: console warnings`).toEqual([]);
}

async function assertBackgroundScrollLocked(page: Page, dialogSel: string, bodySel: string, label: string): Promise<void> {
    const metrics = await page.evaluate(({ dSel, bSel }) => {
        const docEl = document.documentElement;
        const beforeY = window.scrollY;
        const htmlOverflow = getComputedStyle(docEl).overflowY;
        const bodyPosition = getComputedStyle(document.body).position;
        const dlg = document.querySelector<HTMLDialogElement>(dSel);
        const body = dlg?.querySelector<HTMLElement>(bSel) ?? null;
        if (!dlg || !body) return { ok: false, reason: 'missing dialog/body', beforeY, htmlOverflow, bodyPosition };

        const backdropWheel = new WheelEvent('wheel', { deltaY: 220, clientX: 4, clientY: 4, cancelable: true, bubbles: true });
        dlg.dispatchEvent(backdropWheel);
        const bgWheel = new WheelEvent('wheel', { deltaY: 220, clientX: 4, clientY: 4, cancelable: true, bubbles: true });
        document.body.dispatchEvent(bgWheel);

        const prevScrollTop = body.scrollTop;
        const maxScroll = Math.max(0, body.scrollHeight - body.clientHeight);
        const canScrollBody = maxScroll >= 4;
        if (canScrollBody) {
            body.scrollTop = Math.max(2, Math.floor(maxScroll / 2));
        }
        const midScrollTop = body.scrollTop;
        const midWheel = new WheelEvent('wheel', { deltaY: 30, clientX: 200, clientY: 200, cancelable: true, bubbles: true });
        body.dispatchEvent(midWheel);

        // Chaining at top & bottom boundaries must be prevented
        body.scrollTop = 0;
        const topUpWheel = new WheelEvent('wheel', { deltaY: -80, clientX: 200, clientY: 200, cancelable: true, bubbles: true });
        body.dispatchEvent(topUpWheel);
        body.scrollTop = body.scrollHeight;
        const bottomDownWheel = new WheelEvent('wheel', { deltaY: 80, clientX: 200, clientY: 200, cancelable: true, bubbles: true });
        body.dispatchEvent(bottomDownWheel);

        // Touchmove chaining guard at bottom boundary (cross-browser Chromium + WebKit)
        const touchStartEv = new Event('touchstart', { bubbles: true, cancelable: true });
        Object.defineProperty(touchStartEv, 'touches', { value: [{ clientX: 200, clientY: 300 }] });
        const touchMoveEv = new Event('touchmove', { bubbles: true, cancelable: true });
        Object.defineProperty(touchMoveEv, 'touches', { value: [{ clientX: 200, clientY: 200 }] });
        body.dispatchEvent(touchStartEv);
        body.dispatchEvent(touchMoveEv);

        const afterY = window.scrollY;
        return {
            ok: true,
            beforeY,
            afterY,
            scrollDelta: Math.abs(afterY - beforeY),
            htmlOverflow,
            bodyPosition,
            backdropPrevented: backdropWheel.defaultPrevented,
            bgPrevented: bgWheel.defaultPrevented,
            topUpPrevented: topUpWheel.defaultPrevented,
            bottomDownPrevented: bottomDownWheel.defaultPrevented,
            touchBottomPrevented: touchMoveEv.defaultPrevented,
            canScrollBody,
            innerScrolled: midScrollTop > prevScrollTop,
            midAllowed: canScrollBody ? !midWheel.defaultPrevented : true
        };
    }, { dSel: dialogSel, bSel: bodySel });

    expect(metrics.ok, `${label}: dialog and body must exist`).toBe(true);
    expect(metrics.htmlOverflow, `${label}: html must NOT use overflow:hidden`).not.toBe('hidden');
    expect(metrics.bodyPosition, `${label}: body must NOT use position:fixed`).not.toBe('fixed');
    expect(metrics.scrollDelta, `${label}: background window.scrollY must not move`).toBe(0);
    expect(metrics.backdropPrevented, `${label}: backdrop wheel must be prevented`).toBe(true);
    expect(metrics.bgPrevented, `${label}: background page wheel must be prevented`).toBe(true);
    expect(metrics.topUpPrevented, `${label}: top boundary upward wheel must not chain`).toBe(true);
    expect(metrics.bottomDownPrevented, `${label}: bottom boundary downward wheel must not chain`).toBe(true);
    expect(metrics.touchBottomPrevented, `${label}: bottom boundary touchmove must not chain`).toBe(true);
    if (metrics.canScrollBody) {
        expect(metrics.innerScrolled, `${label}: drawer body must scroll internally`).toBe(true);
        expect(metrics.midAllowed, `${label}: inner wheel inside scroll body must stay allowed`).toBe(true);
    }
}

test.describe('3-Tier Split Map, Slide-Over Detail Drawer & Modal Scroll Lock', () => {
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

    for (const { lang, scheme } of VARIANTS) {
        test(`List <-> Split Map, Detail Drawer & Scroll Lock across 5 surfaces (${lang}/${scheme})`, async ({ page }) => {
            const consoleErrors: string[] = [];
            const consoleWarnings: string[] = [];
            page.on('console', msg => {
                if (msg.type() === 'error') consoleErrors.push(msg.text());
                if (msg.type() === 'warning') consoleWarnings.push(msg.text());
            });
            page.on('pageerror', err => consoleErrors.push(err.message));

            await page.goto('/#home');
            await seedTrips(page, [createShanghaiTrip()]);
            await page.evaluate(({ l, s }) => {
                localStorage.setItem('tp_lang_v1', l);
                localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: s, layout: 'topbar' }));
            }, { l: lang, s: scheme });
            await page.reload();
            await page.locator('[data-open-id]').first().click();
            await page.locator('#tp-res-headline').waitFor({ state: 'visible' });

            const vp = page.viewportSize() ?? { width: 1440, height: 900 };
            const isDesktop = vp.width >= 1024;
            const isMobile = vp.width < 768;

            // 1. Hotels (Step 2): List Mode -> Detail Drawer -> Scroll Lock -> View on Map -> Split Map / Mobile Sheet
            await page.locator('page-planner #tp-tab-hotels').click();
            await page.locator('page-planner [data-keep-alive-tab="hotels"]:not([hidden]) .tp-hotel-card').first().waitFor({ state: 'visible' });
            if (isDesktop) {
                await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-list-sidebar')).toBeVisible();
                // Bug 2 assertion: horizontal filter bar must be hidden when vertical sidebar is visible
                await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotel-filters')).toBeHidden();
            } else if (isMobile) {
                await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-list-sidebar')).toBeHidden();
            }
            // Bug 3 assertion: Budget Breakdown must NOT render open at bottom by default
            await expect(page.locator('page-planner #tp-budget-rail')).toBeHidden();

            // Scroll background page down before opening Detail Drawer
            await page.evaluate(() => window.scrollTo(0, 220));
            const hotelTrigger = page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotel-card[data-hotel-card-id] .tp-hotel-name-h').first();
            await hotelTrigger.click();
            const drawer = page.locator('page-planner #tp-place-detail-drawer');
            await expect(drawer).toBeVisible();
            // Bug 1 assertions: full viewport height, contain: none on host page, no duplicate thumb strip
            const drawerGeo = await page.evaluate(() => {
                const dlg = document.querySelector<HTMLDialogElement>('page-planner #tp-place-detail-drawer');
                const host = document.querySelector<HTMLElement>('page-planner');
                const r = dlg?.getBoundingClientRect();
                return {
                    h: r?.height ?? 0,
                    vpH: window.innerHeight,
                    hostContain: host ? getComputedStyle(host).contain : '',
                    hasThumbStrip: Boolean(dlg?.querySelector('.tp-mg-thumbs:not([hidden])'))
                };
            });
            expect(Math.abs(drawerGeo.h - drawerGeo.vpH), 'Detail Drawer height must match 100% viewport').toBeLessThanOrEqual(1);
            expect(drawerGeo.hostContain, 'Host page must use contain: none when modal dialog is open').toBe('none');
            expect(drawerGeo.hasThumbStrip, 'Bento mode must hide duplicate thumbnail strip').toBe(false);
            await expect(drawer.locator('trip-media-gallery')).toBeVisible();
            await expect(drawer.locator('.tp-drawer-nearby-list')).toBeVisible();
            const closeBox = await drawer.locator('#btn-detail-drawer-close').boundingBox();
            expect(closeBox?.width ?? 0, 'Drawer close button >= 44px').toBeGreaterThanOrEqual(44);
            expect(closeBox?.height ?? 0, 'Drawer close button >= 44px').toBeGreaterThanOrEqual(44);

            await assertBackgroundScrollLocked(page, 'page-planner #tp-place-detail-drawer', '.tp-drawer-scroll-body', `hotels-drawer-${lang}-${scheme}`);

            // Click "View on map" inside Drawer -> closes Drawer & opens Split Map (desktop/tablet) or Mobile Map Sheet
            await drawer.locator('[data-drawer-view-map]').click();
            await expect(drawer).toBeHidden();
            if (isMobile) {
                const sheet = page.locator('page-planner #tp-mobile-map-sheet-dialog');
                await expect(sheet).toBeVisible();
                const backBox = await sheet.locator('#btn-mobile-map-sheet-close').boundingBox();
                expect(backBox?.height ?? 0, 'Mobile map sheet back button >= 44px').toBeGreaterThanOrEqual(44);
                await sheet.locator('#btn-mobile-map-sheet-close').click();
                await expect(sheet).toBeHidden();
            } else {
                await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-split-surface.is-split-map')).toBeVisible();
                const closeMapBtn = page.locator('page-planner [data-keep-alive-tab="hotels"] [data-exit-split-map]');
                await expect(closeMapBtn).toBeVisible();
                await expect(closeMapBtn.locator('svg')).toHaveCount(1);
                const mapColBoxBefore = await page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotels-map-col').boundingBox();
                expect(mapColBoxBefore?.width ?? 0, 'Hotels Split Map column must not be squeezed (< 300px)').toBeGreaterThanOrEqual(isDesktop ? 420 : 300);
                // Mode 1 invariant (Desktop & Tablet >= 768px): in Split Map Mode, clicking a hotel card opens In-Place List Detail without moving the map or opening modal Drawer
                const hotelMapBefore = await page.evaluate(() => {
                    const m = document.querySelector('page-planner #el-hotel-map') as (HTMLElement & { getViewportState?: () => { lat: number; lng: number; zoom: number } }) | null;
                    return m?.getViewportState?.() ?? null;
                });
                await page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotel-card[data-hotel-card-id] .tp-hotel-name-h').first().click();
                await expect(drawer).toBeHidden();
                const hotelInlineDetail = page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-inline-detail-panel');
                await expect(hotelInlineDetail).toBeVisible();
                const hotelMapDuring = await page.evaluate(() => {
                    const m = document.querySelector('page-planner #el-hotel-map') as (HTMLElement & { getViewportState?: () => { lat: number; lng: number; zoom: number } }) | null;
                    return m?.getViewportState?.() ?? null;
                });
                expect(hotelMapDuring, 'Opening In-Place Hotel Detail must not move map camera').toEqual(hotelMapBefore);
                await hotelInlineDetail.locator('#btn-inline-detail-close').click();
                await expect(hotelInlineDetail).toHaveCount(0);
                const hotelMapAfter = await page.evaluate(() => {
                    const m = document.querySelector('page-planner #el-hotel-map') as (HTMLElement & { getViewportState?: () => { lat: number; lng: number; zoom: number } }) | null;
                    return m?.getViewportState?.() ?? null;
                });
                expect(hotelMapAfter, 'Closing In-Place Hotel Detail must not move map camera').toEqual(hotelMapBefore);
                await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotel-filters')).toHaveCount(0);
                const splitHeadBox = await page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotel-split-head').boundingBox();
                expect(splitHeadBox?.height ?? 0, 'Hotels Split Map top filter bar <= 96px').toBeGreaterThan(0);
                expect(splitHeadBox?.height ?? 999, 'Hotels Split Map top filter bar <= 96px').toBeLessThanOrEqual(96);
                await page.locator('page-planner [data-keep-alive-tab="hotels"] [data-toggle-split-collapse]').click();
                await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-split-surface')).toHaveClass(/is-list-collapsed/);
                const mapColBoxCollapsed = await page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-hotels-map-col').boundingBox();
                expect(mapColBoxCollapsed?.width ?? 0, 'Collapsed Hotels Split Map must expand full width').toBeGreaterThanOrEqual(isDesktop ? 800 : 680);
                await closeMapBtn.click();
                await expect(page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-split-surface.is-list-mode')).toBeVisible();
            }

            // 2. Food (Step 3) & Play (Step 4): Unified 2-column Sidebar List Mode matching Hotels + Click-only map invariant
            for (const stepTab of ['food', 'play'] as const) {
                await page.locator(`page-planner #tp-tab-${stepTab}`).click();
                await page.locator(`page-planner [data-keep-alive-tab="${stepTab}"]:not([hidden]) trip-place-card`).first().waitFor({ state: 'visible' });
                const listGeo = await page.evaluate(t => {
                    const ws = document.querySelector<HTMLElement>(`page-planner [data-keep-alive-tab="${t}"] .tp-split-surface`);
                    const frame = ws?.querySelector<HTMLElement>('.tp-atlas-frame');
                    const sidebar = ws?.querySelector<HTMLElement>('.tp-list-sidebar');
                    const chipsBar = ws?.querySelector<HTMLElement>('.tp-place-filters-bar, .tp-ws-filter-strip');
                    const filter = ws?.querySelector<HTMLElement>('.tp-place-filter-shell');
                    const wR = ws?.getBoundingClientRect();
                    const fR = frame?.getBoundingClientRect();
                    const barR = filter?.getBoundingClientRect();
                    const dupChip = ws?.querySelectorAll('.tp-mobile-map-chip').length ?? 0;
                    return {
                        wsW: wR?.width ?? 0, frameW: fR?.width ?? 0,
                        barW: barR?.width ?? 0,
                        hasSidebarVisible: Boolean(sidebar && getComputedStyle(sidebar).display !== 'none'),
                        isChipsBarHidden: !chipsBar || getComputedStyle(chipsBar).display === 'none',
                        dupChip
                    };
                }, stepTab);
                expect(listGeo.frameW, `${stepTab} List Mode must fill >= 90% width`).toBeGreaterThanOrEqual(listGeo.wsW * 0.9);
                expect(listGeo.dupChip, `${stepTab} must not duplicate map chip inside filter chips`).toBe(0);
                if (isDesktop) {
                    expect(listGeo.hasSidebarVisible, `${stepTab} Desktop List Mode must show left sidebar matching Hotels`).toBe(true);
                    expect(listGeo.isChipsBarHidden, `${stepTab} Desktop List Mode must hide duplicate horizontal chips bar`).toBe(true);
                } else if (isMobile) {
                    expect(listGeo.hasSidebarVisible, `${stepTab} Mobile List Mode must hide 260px sidebar`).toBe(false);
                    expect(listGeo.barW, `${stepTab} Filter bar must fill >= 95% width`).toBeGreaterThanOrEqual(listGeo.wsW * 0.95);
                }

                // In List Mode, clicking card opens Detail Drawer (and 0 map popup)
                await page.locator(`page-planner [data-keep-alive-tab="${stepTab}"] [data-open-detail-place]`).first().click();
                await expect(drawer).toBeVisible();
                await expect(page.locator(`page-planner [data-keep-alive-tab="${stepTab}"] .tp-map-popup`)).toHaveCount(0);
                await page.keyboard.press('Escape');
                await expect(drawer).toBeHidden();

                // Enter Split Map / Mobile Map Sheet via the single Show on Map toggle button
                const mapBtn = page.locator(`page-planner [data-keep-alive-tab="${stepTab}"] .tp-btn-toggle-map[data-enter-split-map]`);
                await expect(mapBtn).toBeVisible();
                await mapBtn.click();
                if (isMobile) {
                    await expect(page.locator('page-planner #tp-mobile-map-sheet-dialog')).toBeVisible();
                    await page.locator('page-planner #btn-mobile-map-sheet-close').click();
                } else {
                    await expect(page.locator(`page-planner [data-keep-alive-tab="${stepTab}"] [data-pin-id]`).first()).toBeVisible();
                    // Mode 1 invariant: in Split Map Mode, clicking a card opens In-Place List Detail without moving the map or opening modal Drawer
                    await page.locator(`page-planner [data-keep-alive-tab="${stepTab}"] [data-open-detail-place]`).first().click();
                    await expect(drawer).toBeHidden();
                    const stepInlineDetail = page.locator(`page-planner [data-keep-alive-tab="${stepTab}"] .tp-inline-detail-panel`);
                    await expect(stepInlineDetail).toBeVisible();
                    await expect(page.locator(`page-planner [data-keep-alive-tab="${stepTab}"] .tp-map-popup`)).toHaveCount(0);
                    await stepInlineDetail.locator('#btn-inline-detail-close').click();
                    await expect(stepInlineDetail).toHaveCount(0);
                    await page.locator(`page-planner [data-keep-alive-tab="${stepTab}"] [data-exit-split-map]`).first().click();
                }
            }

            // 3. Step 5 (Build Schedule Map) & #timeline Detailed Itinerary
            await page.locator('page-planner [data-next-tab="map"]').click();
            await page.locator('page-planner [data-keep-alive-tab="map"]:not([hidden]) #btn-map-apply').waitFor({ state: 'visible' });
            await page.locator('page-planner #btn-map-apply').click();
            await page.locator('page-itinerary:not([hidden])').waitFor({ state: 'visible' });

            // Bug 3 & Bug 4 assertions on #timeline: Budget closed by default + compact single-row sub-bar + 100% Schedule <-> 100% Map
            await expect(page.locator('page-itinerary #tp-budget-rail')).toBeHidden();
            if (vp.width >= 768) {
                const tlBar = await page.evaluate(() => {
                    const grp = document.querySelector<HTMLElement>('page-itinerary .tp-tabs-group-main');
                    const btn = document.querySelector<HTMLElement>('page-itinerary #btn-toggle-budget-rail');
                    const gR = grp?.getBoundingClientRect();
                    const bR = btn?.getBoundingClientRect();
                    return { gW: gR?.width ?? 0, vpW: window.innerWidth, topDiff: Math.abs((gR?.top ?? 0) - (bR?.top ?? 0)) };
                });
                expect(tlBar.gW, '#timeline tab pills must be compact (< 50% viewport)').toBeLessThan(tlBar.vpW * 0.5);
                expect(tlBar.topDiff, '#timeline tabs and budget pill must share the same row').toBeLessThanOrEqual(6);
            }

            const tlDrawer = page.locator('page-itinerary #tp-place-detail-drawer');
            if (vp.width >= 768) {
                // Mode 1 Desktop & Tablet (>= 768px) #timeline: fixed Split-View (List + Map), no mobile 2-tab switcher
                await expect(page.locator('page-itinerary .tp-tl-mobile-switcher')).toHaveCount(0);
                await expect(page.locator('page-itinerary .tp-tl-main-pair.is-desktop-split')).toBeVisible();
                const tlSplitGeo = await page.evaluate(() => {
                    const listCol = document.querySelector<HTMLElement>('page-itinerary .tp-tl-scroll-col');
                    const mapCol = document.querySelector<HTMLElement>('page-itinerary .tp-tl-map-flush');
                    const lR = listCol?.getBoundingClientRect();
                    const mR = mapCol?.getBoundingClientRect();
                    return { listW: lR?.width ?? 0, mapW: mR?.width ?? 0, mapH: mR?.height ?? 0 };
                });
                expect(tlSplitGeo.listW, 'Split #timeline list col width > 280').toBeGreaterThan(280);
                expect(tlSplitGeo.mapW, 'Split #timeline map col width > 360').toBeGreaterThan(360);
                expect(tlSplitGeo.mapH, 'Split #timeline map height >= 500').toBeGreaterThanOrEqual(500);

                // Clicking a timeline POI opens In-Place List Detail without moving the Map or opening modal Drawer
                await page.locator('page-itinerary .tp-vtl-detail-trigger[data-open-detail-tl-day] .tp-slot-title-static').first().click();
                await expect(tlDrawer).toBeHidden();
                const tlInlineDetail = page.locator('page-itinerary .tp-inline-detail-panel');
                await expect(tlInlineDetail).toBeVisible();
                await tlInlineDetail.locator('#btn-inline-detail-close').click();
                await expect(tlInlineDetail).toHaveCount(0);

                // Close map -> List Mode -> click opens Detail Drawer + background scroll lock
                await page.locator('page-itinerary [data-exit-split-map="days"]').click();
                await expect(page.locator('page-itinerary .tp-tl-main-pair.is-desktop-list')).toBeVisible();
                await page.locator('page-itinerary .tp-vtl-detail-trigger[data-open-detail-tl-day] .tp-slot-title-static').first().click();
                await expect(tlDrawer).toBeVisible();
                await assertBackgroundScrollLocked(page, 'page-itinerary #tp-place-detail-drawer', '.tp-drawer-scroll-body', `timeline-drawer-${lang}-${scheme}`);
                await tlDrawer.locator('#btn-detail-drawer-close').click();
                await expect(tlDrawer).toBeHidden();
                await page.locator('page-itinerary [data-enter-split-map="days"]').click();
                await expect(page.locator('page-itinerary .tp-tl-main-pair.is-desktop-split')).toBeVisible();
            } else {
                // Mode 2 Mobile (< 768px) #timeline Schedule tab spans >= 95% width
                const tlSchedGeo = await page.evaluate(() => {
                    const pair = document.querySelector<HTMLElement>('page-itinerary .tp-tl-main-pair');
                    const col = document.querySelector<HTMLElement>('page-itinerary .tp-tl-scroll-col');
                    return { pairW: pair?.getBoundingClientRect().width ?? 0, colW: col?.getBoundingClientRect().width ?? 0 };
                });
                expect(tlSchedGeo.colW, '#timeline schedule must span >= 95% width').toBeGreaterThanOrEqual(tlSchedGeo.pairW * 0.95);

                // Switch to #timeline Map tab: spans >= 95% width, floating day pills topbar, marker bottom sheet, close returns to Schedule
                await page.locator('page-itinerary [data-tl-pane="map"]').click();
                await expect(page.locator('page-itinerary .tp-tl-main-pair.is-tl-map')).toBeVisible();
                await expect(page.locator('page-itinerary .tp-mob-map-topbar')).toBeVisible();
                await expect(page.locator('page-itinerary .tp-split-collapse-btn')).toHaveCount(0);
                const tlMapGeo = await page.evaluate(() => {
                    const pair = document.querySelector<HTMLElement>('page-itinerary .tp-tl-main-pair');
                    const mapCol = document.querySelector<HTMLElement>('page-itinerary .tp-tl-map-flush');
                    const mR = mapCol?.getBoundingClientRect();
                    return { pairW: pair?.getBoundingClientRect().width ?? 0, mapW: mR?.width ?? 0, mapH: mR?.height ?? 0 };
                });
                expect(tlMapGeo.mapW, '#timeline map must span >= 95% width').toBeGreaterThanOrEqual(tlMapGeo.pairW * 0.95);
                expect(tlMapGeo.mapH, '#timeline map height must fill viewport').toBeGreaterThanOrEqual(420);
                await page.locator('page-itinerary [data-exit-split-map="days"]').click();
                await expect(page.locator('page-itinerary .tp-tl-main-pair.is-tl-schedule')).toBeVisible();

                // Open Detail Drawer on #timeline block, verify scroll lock + close cleanly
                await page.locator('page-itinerary .tp-vtl-detail-trigger[data-open-detail-tl-day] .tp-slot-title-static').first().click();
                await expect(tlDrawer).toBeVisible();
                await assertBackgroundScrollLocked(page, 'page-itinerary #tp-place-detail-drawer', '.tp-drawer-scroll-body', `timeline-drawer-${lang}-${scheme}`);
                await tlDrawer.locator('#btn-detail-drawer-close').click();
                await expect(tlDrawer).toBeHidden();
            }

            // Verify background scroll is completely unlocked after closing Drawer
            const scrollAfterUnlock = await page.evaluate(() => {
                const start = window.scrollY;
                window.scrollTo(0, start === 0 ? 120 : 0);
                return { start, end: window.scrollY, docH: document.documentElement.scrollHeight, winH: window.innerHeight };
            });
            if (scrollAfterUnlock.docH > scrollAfterUnlock.winH + 20) {
                expect(scrollAfterUnlock.end, 'Page must scroll freely after modal closes').not.toBe(scrollAfterUnlock.start);
            }

            await assertCleanRuntime(page, consoleErrors, consoleWarnings, `split-drawer-${lang}-${scheme}`);
        });
    }
});
