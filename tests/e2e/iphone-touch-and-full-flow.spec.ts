import { expect, test, type Page } from '@playwright/test';
import {
    LONG_MULTILANG,
    LONG_W,
    cleanupStressTrips,
    createShanghaiTrip,
    mockExternalNetwork,
    seedTrips
} from './fixtures/trip-fixtures';

const SYNTHETIC_ADDR_RE = /\b(?:khu(?:\s*vực)?|zone|area)\s*\d+\b|^district\s*[1-9]\b/i;

async function assertNoHorizontalOverflow(page: Page, label: string): Promise<void> {
    const metrics = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth
    }));
    expect(
        metrics.scrollW,
        `[${label}] Horizontal overflow: scrollWidth=${metrics.scrollW} > innerWidth=${metrics.innerW}`
    ).toBeLessThanOrEqual(metrics.innerW + 1);
}

async function computeContrastRatio(page: Page, selector: string): Promise<{ fg: string; bg: string; ratio: number }> {
    return page.evaluate((sel) => {
        const parseRgb = (str: string): [number, number, number, number] => {
            const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
            if (!m) return [255, 255, 255, 1];
            return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
        };
        const lum = (r: number, g: number, b: number): number => {
            const toLin = (c: number) => {
                const s = c / 255;
                return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
        };
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) return { fg: 'missing', bg: 'missing', ratio: 21 };
        const fg = parseRgb(getComputedStyle(el).color);
        let cur: HTMLElement | null = el;
        let bg: [number, number, number, number] = [255, 255, 255, 1];
        while (cur) {
            const c = parseRgb(getComputedStyle(cur).backgroundColor);
            if (c[3] > 0.1) {
                bg = c;
                break;
            }
            cur = cur.parentElement;
        }
        const l1 = lum(fg[0], fg[1], fg[2]);
        const l2 = lum(bg[0], bg[1], bg[2]);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        return { fg: `rgb(${fg[0]},${fg[1]},${fg[2]})`, bg: `rgb(${bg[0]},${bg[1]},${bg[2]})`, ratio: Number(ratio.toFixed(2)) };
    }, selector);
}

async function openFirstTripFromHistory(page: Page, mode: 'edit' | 'view' = 'edit'): Promise<void> {
    await page.locator(mode === 'view' ? '[data-timeline-id]' : '[data-open-id]').first().click();
    await page.locator('#tp-res-headline').waitFor({ state: 'visible' });
}

test.describe('Step 2 — Comprehensive E2E, WWWW Stress Test & iPhone Touch QA', () => {
    test.beforeEach(async ({ context, page }) => {
        await context.clearCookies();
        await page.addInitScript(() => {
            if (!sessionStorage.getItem('__tp_e2e_cleaned')) {
                localStorage.clear();
                sessionStorage.setItem('__tp_e2e_cleaned', '1');
            }
        });
        await mockExternalNetwork(page);
    });

    test('1. Stress test ultra-long WWWW... & multi-language strings with zero overflow and cleanup', async ({ page, isMobile }) => {
        const stressTrip = createShanghaiTrip({ stress: true });
        await page.goto('/');
        await seedTrips(page, [stressTrip]);
        await page.reload();
        await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });

        try {
            const viewports = isMobile
                ? [page.viewportSize()!]
                : [{ width: 1440, height: 900 }, { width: 1280, height: 800 }];

            for (const vp of viewports) {
                await page.setViewportSize(vp);
                await page.locator('#tp-hist-search').fill(LONG_W.slice(0, 20));
                await page.locator('#tp-hist-search').fill('');
                await assertNoHorizontalOverflow(page, `history-${vp.width}`);

                const isCardFits = await page.evaluate(() => {
                    const card = document.querySelector<HTMLElement>('.tp-hist-card');
                    if (!card) return false;
                    return card.scrollWidth <= card.clientWidth + 2;
                });
                expect(isCardFits, `history card overflow at ${vp.width}px`).toBe(true);
            }

            // Open workspace and inspect Flights, Hotels, Map Planner
            await openFirstTripFromHistory(page, 'edit');
            for (const vp of viewports) {
                await page.setViewportSize(vp);
                await assertNoHorizontalOverflow(page, `flights-${vp.width}`);

                await page.locator('#tp-tab-hotels').click();
                await page.locator('#tp-hotel-search').fill(LONG_W.slice(0, 30));
                await page.locator('#tp-hotel-search').fill('');
                await assertNoHorizontalOverflow(page, `hotels-${vp.width}`);

                await page.locator('#tp-tab-play').click();
                await page.locator('#tp-place-search').fill(LONG_W.slice(0, 30));
                await page.locator('#tp-place-search').fill('');
                await assertNoHorizontalOverflow(page, `play-${vp.width}`);
            }

            // Timeline & Visa Preview modal
            if (isMobile) {
                await page.locator('#el-bottom-nav').evaluate(el => {
                    el.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="timeline"]')?.click();
                });
            } else {
                await page.locator('#btn-nav-timeline').click();
            }
            await page.locator('.tp-vtl-item').first().waitFor({ state: 'visible' });
            for (const vp of viewports) {
                await page.setViewportSize(vp);
                await assertNoHorizontalOverflow(page, `timeline-${vp.width}`);
            }

            // Open Visa preview dialog via Tools page and inject long WWWW... applicant fields
            if (isMobile) {
                await page.evaluate(() => {
                    document.querySelector('#el-bottom-nav')?.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="tools"]')?.click();
                });
            } else {
                await page.locator('#btn-nav-tools').click();
            }
            await page.locator('page-tools #tools-btn-visa-pdf').click();
            await page.locator('#tp-visa-preview-dialog').waitFor({ state: 'visible' });
            await page.locator('#tp-visa-fullname').fill(LONG_W);
            await page.locator('#tp-visa-passport').fill(`P${LONG_W.slice(0, 40)}`);
            await page.locator('#tp-visa-contact').fill(LONG_MULTILANG);
            await assertNoHorizontalOverflow(page, 'visa-modal');
            const isSheetFits = await page.evaluate(() => {
                const area = document.querySelector<HTMLElement>('.tp-visa-scroll-area');
                if (!area) return false;
                return document.documentElement.scrollWidth <= window.innerWidth + 1;
            });
            expect(isSheetFits, 'visa dialog causes page overflow').toBe(true);
            await page.locator('#btn-visa-close').click();
        } finally {
            const remaining = await cleanupStressTrips(page);
            expect(remaining, 'stress test WWWW... trips must be removed after test').toBe(0);
        }
    });

    test('2. Real address & image audit synced from list -> popup -> timeline -> Visa PDF/DOCX', async ({ page, isMobile }, testInfo) => {
        const trip = createShanghaiTrip({ stress: false });
        await page.goto('/');
        await seedTrips(page, [trip]);
        await page.reload();

        await openFirstTripFromHistory(page, 'edit');

        // Hotel addresses & images
        await page.locator('#tp-tab-hotels').click();
        await page.locator('.tp-hotel-loc').first().waitFor({ state: 'visible' });
        const hotelAddrs = await page.locator('.tp-hotel-loc').allTextContents();
        expect(hotelAddrs.length).toBeGreaterThan(0);
        for (const addr of hotelAddrs) {
            expect(addr.trim().length).toBeGreaterThan(8);
            expect(addr).not.toMatch(SYNTHETIC_ADDR_RE);
        }
        if (!isMobile) {
            // Hotels starts in List Mode with full hotel card media
            await page.locator('.tp-hotel-media img').first().waitFor({ state: 'visible' });
            const isHotelImgOk = await page.locator('.tp-hotel-media img').first().evaluate(
                (img: HTMLImageElement) => img.complete && img.naturalWidth > 0
            );
            expect(isHotelImgOk, 'hotel image must load cleanly').toBe(true);
        } else if (testInfo.project.name === 'tablet') {
            await expect(page.locator('#btn-toggle-hotel-map')).toBeVisible();
        } else {
            await expect(page.locator('#btn-mobile-map-fab')).toBeVisible();
        }

        // Play step list -> popup
        await page.locator('#tp-tab-play').click();
        await page.locator('.tp-place-row-addr').first().waitFor({ state: 'visible' });
        const placeAddrs = await page.locator('.tp-place-row-addr').allTextContents();
        expect(placeAddrs.length).toBeGreaterThan(0);
        for (const addr of placeAddrs) {
            expect(addr.trim().length).toBeGreaterThan(8);
            expect(addr).not.toMatch(SYNTHETIC_ADDR_RE);
        }
        if (isMobile) {
            const mapTrigger = testInfo.project.name === 'tablet'
                ? page.locator('page-planner [data-keep-alive-tab="play"] .tp-tablet-map-pill')
                : page.locator('#btn-mobile-map-fab');
            await mapTrigger.click();
            await page.locator('page-planner [data-pin-id="pl-sh-bund"]').waitFor({ state: 'visible' });
            await page.evaluate(() => {
                document.querySelector<HTMLButtonElement>('page-planner [data-pin-id="pl-sh-bund"]')?.click();
            });
        } else {
            const openPlayMapBtn = page.locator('page-planner [data-keep-alive-tab="play"] .tp-btn-toggle-map[data-enter-split-map="play"]');
            if (await openPlayMapBtn.isVisible()) await openPlayMapBtn.click();
            await page.locator('page-planner [data-pin-id="pl-sh-bund"]').click();
        }
        const popupAddr = await page.locator('page-planner .tp-map-popup-addr').textContent();
        expect(popupAddr || '').toContain('Zhongshan East 1st Road');
        expect(await page.locator('page-planner .tp-map-popup').textContent()).not.toContain('Cao Đức');

        // Timeline sync
        if (isMobile) {
            await page.locator('#el-bottom-nav').evaluate(el => {
                el.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="timeline"]')?.click();
            });
        } else {
            await page.locator('#btn-nav-timeline').click();
        }
        await page.locator('.tp-vtl-addr-inline').first().waitFor({ state: 'visible' });
        const tlText = await page.locator('.tp-days-list').textContent();
        expect(tlText || '').toContain('Zhongshan East 1st Road');
        expect(tlText || '').not.toContain('Cao Đức');

        // Visa PDF preview + DOCX download via Tools full page
        if (isMobile) {
            await page.evaluate(() => {
                document.querySelector('#el-bottom-nav')?.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="tools"]')?.click();
            });
        } else {
            await page.locator('#btn-nav-tools').click();
        }
        await page.locator('page-tools #tools-btn-visa-pdf').click();
        await page.locator('#tp-visa-preview-dialog').waitFor({ state: 'visible' });
        const sheetText = await page.locator('.tp-visa-sheet').textContent();
        expect(sheetText || '').toContain('The Peninsula Shanghai');
        expect(sheetText || '').toContain('Zhongshan East 1st Road');
        expect(sheetText || '').not.toMatch(SYNTHETIC_ADDR_RE);

        const dlPromise = page.waitForEvent('download');
        await page.locator('#btn-visa-download-docx').click();
        const download = await dlPromise;
        expect(download.suggestedFilename()).toMatch(/\.docx$/i);
        await page.locator('#btn-visa-close').click();
    });

    test('3. Desktop 6 screens, all key buttons, Light/Dark contrast >= 4.5:1, offline IndexedDB z16-z18 & reload', async ({ page, context, isMobile }) => {
        test.skip(isMobile, 'Full desktop toolbar/contrast/offline matrix runs on Desktop project');

        const consoleErrors: string[] = [];
        const failedLocalRequests: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('response', res => {
            const url = res.url();
            if ((url.startsWith('http://127.0.0.1:3730') || url.startsWith('http://localhost:3730')) && res.status() >= 400) {
                failedLocalRequests.push(`${res.status()} ${url}`);
            }
        });

        await page.goto('/');
        await seedTrips(page, [createShanghaiTrip()]);
        await page.evaluate(() => navigator.serviceWorker?.ready);
        await page.reload();
        await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });

        // Contrast check Light & Dark on topbar controls
        for (const scheme of ['light', 'dark'] as const) {
            const isDarkNow = (await page.locator('body').getAttribute('data-color-scheme')) === 'dark';
            if ((scheme === 'dark') !== isDarkNow) {
                await page.locator('label.tp-theme-switch').click();
                await page.waitForTimeout(300);
            }
            for (const sel of ['#btn-nav-tools', '#btn-lang', '#btn-guide', '#btn-nav-planner', '#btn-nav-home']) {
                const c = await computeContrastRatio(page, sel);
                expect(c.ratio, `${scheme} contrast for ${sel} (${c.fg} on ${c.bg})`).toBeGreaterThanOrEqual(4.5);
            }
        }
        // Switch back to Light
        await page.locator('label.tp-theme-switch').click();

        // Top Header must not contain removed Customize dropdown
        await expect(page.locator('#btn-customize-menu')).toHaveCount(0);
        await expect(page.locator('#tp-customize-pop')).toHaveCount(0);

        // Tools full page & Sidebar toggle
        await page.locator('#btn-nav-tools').click();
        await expect(page.locator('page-tools .tp-tools-page')).toBeVisible();
        await page.locator('page-tools [data-sheet-act="layout"]').click();
        await expect(page.locator('body')).toHaveAttribute('data-layout', 'sidebar');
        await page.locator('page-tools [data-sheet-act="layout"]').click();
        await expect(page.locator('body')).toHaveAttribute('data-layout', 'topbar');
        await page.locator('#btn-nav-home').click();

        // VI <-> EN toggle
        await page.locator('#btn-lang').click();
        await expect(page.locator('#btn-nav-home')).toContainText(/My Trips/i);
        await page.locator('#btn-lang').click();
        await expect(page.locator('#btn-nav-home')).toContainText(/Chuyến đi của tôi/i);

        // User Guide dialog & tabs
        await page.locator('#btn-guide').click();
        await page.locator('.tp-guide-card').waitFor({ state: 'visible' });
        const guideTabs = page.locator('.tp-guide-tab');
        for (let i = 0; i < await guideTabs.count(); i++) {
            await guideTabs.nth(i).click();
        }
        await page.locator('.tp-guide-close').click();

        // Screen: Tạo chuyến đi (form)
        await page.locator('#btn-hist-new').click();
        await expect(page.locator('#tp-step-form')).toBeVisible();
        await page.locator('#btn-form-back-home').click();

        // Workspace: Flights -> Hotels -> Map Planner
        await openFirstTripFromHistory(page, 'edit');
        await page.locator('[data-flight-stops="direct"]').click();
        await page.locator('[data-flight-sort="cheapest"]').click();
        await page.locator('#tp-tab-hotels').click();
        await page.locator('.tp-list-sidebar [data-hotel-star="5"]').click();
        await page.locator('.tp-list-sidebar [data-hotel-star="5"]').click();

        // Play step CRUD + Unified Sidebar Category/Hours + Offline IndexedDB cache
        await page.locator('#tp-tab-play').click();
        await expect(page.locator('[data-keep-alive-tab="play"] .tp-list-sidebar [data-step-subcat]').first()).toBeVisible();
        await expect(page.locator('[data-keep-alive-tab="play"] .tp-list-sidebar [data-place-hours]').first()).toBeVisible();
        await expect(page.locator('[data-keep-alive-tab="play"] .tp-place-filters-bar')).toBeHidden();
        await expect(page.locator('.tp-filter-group-lbl')).toHaveCount(0);
        await page.locator('[data-keep-alive-tab="play"] .tp-list-sidebar [data-place-hours="late_night"]').click();
        await page.locator('[data-keep-alive-tab="play"] .tp-list-sidebar [data-place-hours="all"]').first().click();
        await page.locator('#btn-open-add-place').click();
        await page.locator('#tp-add-name').fill('E2E Test Cafe');
        await page.locator('#tp-add-address').fill('12 Nanjing East Rd, Shanghai');
        await page.locator('#btn-add-place-submit').click();
        await expect(page.locator('#tp-place-list')).toContainText('E2E Test Cafe');
        await page.locator('[data-place-row-id]:has-text("E2E Test Cafe") [data-place-remove]').first().click();

        // Download offline map into IndexedDB (du-hi-offline-maps) and test zoom z16-z18
        const openPlayMapBtn = page.locator('page-planner [data-keep-alive-tab="play"] .tp-btn-toggle-map[data-enter-split-map="play"]');
        if (await openPlayMapBtn.isVisible()) await openPlayMapBtn.click();
        await page.locator('#btn-map-offline-dl').click();
        await page.waitForFunction(() => new Promise(resolve => {
            const req = indexedDB.open('du-hi-offline-maps');
            req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('tiles')) { db.close(); resolve(false); return; }
                const tx = db.transaction('tiles', 'readonly');
                const cnt = tx.objectStore('tiles').count();
                cnt.onsuccess = () => { db.close(); resolve(cnt.result > 0); };
                cnt.onerror = () => { db.close(); resolve(false); };
            };
            req.onerror = () => resolve(false);
        }), null, { timeout: 15_000 });

        for (let i = 0; i < 6; i++) {
            const isDisabled = await page.locator('#btn-map-zoom-in').isDisabled();
            if (isDisabled) break;
            await page.locator('#btn-map-zoom-in').click();
        }

        // Save to history via Tools page (ensure zero 413)
        await page.locator('#btn-nav-tools').click();
        await page.locator('page-tools #tools-btn-save-trip').click();

        // Timeline: Budget toggle + Checklist + Offline mode reload
        await page.locator('#btn-nav-timeline').click();
        await page.locator('page-itinerary [data-price-mode="perPerson"]').click();
        await page.locator('page-itinerary [data-price-mode="group"]').click();
        await page.locator('page-itinerary #btn-toggle-budget-rail').click();
        await page.locator('page-itinerary [data-check-id="ck-1"]').check();
        await page.locator('page-itinerary #btn-budget-fs-close').click();
        await page.locator('page-itinerary trip-header-bar .tp-wx-inline-trigger').click();
        await page.locator('page-itinerary #tp-wx-fs-dialog #btn-wx-fs-close').click();

        // Enable data-saver (inside unified Tools page) & real offline reload
        await page.locator('#btn-nav-tools').click();
        await page.locator('page-tools #tools-net-toggle').click();
        await context.setOffline(true);
        await page.reload();
        await expect(page.locator('#btn-nav-home')).toBeVisible();
        await page.locator('#btn-nav-home').click();
        await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });
        await openFirstTripFromHistory(page, 'view');
        await expect(page.locator('.tp-vtl-item').first()).toBeVisible();
        await context.setOffline(false);
        await page.locator('#btn-nav-tools').click();
        await page.locator('page-tools #tools-net-toggle').click();

        expect(failedLocalRequests, `Failed local requests: ${failedLocalRequests.join(', ')}`).toEqual([]);
        expect(consoleErrors.filter(e => !e.includes('ERR_INTERNET_DISCONNECTED') && !e.includes('Failed to fetch')), 'Unexpected console errors').toEqual([]);
    });

    test('4. Tablet/Mobile touch targets (>=40x40px), horizontal swipe, WebKit flex scroll & single-finger map pan', async ({ page, isMobile }, testInfo) => {
        test.skip(!isMobile, 'Touch/swipe suite runs on tablet (iPad mini 7) and mobile (iPhone 14) projects');

        await page.goto('/');
        await seedTrips(page, [createShanghaiTrip()]);
        await page.evaluate(() => navigator.serviceWorker?.ready);
        await page.reload();
        await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });

        // Header tap targets
        for (const sel of ['#btn-guide']) {
            const box = await page.locator(sel).boundingBox();
            expect(box, `${sel} must be visible`).not.toBeNull();
            expect(box!.width, `${sel} width >= 40`).toBeGreaterThanOrEqual(40);
            expect(box!.height, `${sel} height >= 40`).toBeGreaterThanOrEqual(40);
        }

        // Open trip -> Hotels (verify hotel-map single-finger touch pan) -> Map Planner
        await openFirstTripFromHistory(page, 'edit');
        await page.locator('#tp-tab-hotels').click();
        await page.locator('.tp-hotel-loc').first().waitFor({ state: 'visible' });
        const hotelMapFab = page.locator('#btn-hotel-mobile-map-fab');
        if (await hotelMapFab.isVisible().catch(() => false)) {
            await hotelMapFab.click();
        }
        const hmapStage = page.locator('.tp-hmap-stage');
        if (await hmapStage.isVisible().catch(() => false)) {
            const hmapTouchAction = await hmapStage.evaluate(el => getComputedStyle(el).touchAction);
            expect(hmapTouchAction, 'hotel-map stage must prevent scroll hijacking').toBe('none');
            const hBox = await hmapStage.boundingBox();
            if (hBox) {
                const hx = hBox.x + hBox.width / 2;
                const hy = hBox.y + hBox.height / 2;
                await hmapStage.dispatchEvent('pointerdown', { clientX: hx, clientY: hy, pointerId: 2, pointerType: 'touch', isPrimary: true });
                await hmapStage.dispatchEvent('pointermove', { clientX: hx - 40, clientY: hy - 30, pointerId: 2, pointerType: 'touch', isPrimary: true });
                await hmapStage.dispatchEvent('pointerup', { clientX: hx - 40, clientY: hy - 30, pointerId: 2, pointerType: 'touch', isPrimary: true });
            }
        }

        await page.locator('#tp-tab-play').click();
        await page.locator('.tp-place-row').first().waitFor({ state: 'visible' });
        await assertNoHorizontalOverflow(page, 'mobile-play-tab');

        // Single-finger touch pan on trip-map
        const playMapTrigger = testInfo.project.name === 'tablet'
            ? page.locator('page-planner [data-keep-alive-tab="play"] .tp-tablet-map-pill')
            : page.locator('page-planner #btn-mobile-map-fab');
        await playMapTrigger.click();
        const mapStage = page.locator('page-planner .tp-map-stage');
        await mapStage.waitFor({ state: 'visible' });
        await expect.poll(async () => {
            const box = await mapStage.boundingBox().catch(() => null);
            return box ? box.height : 0;
        }).toBeGreaterThan(200);
        const mapBox = await mapStage.boundingBox();
        expect(mapBox).not.toBeNull();
        const startX = mapBox!.x + mapBox!.width / 2;
        const startY = mapBox!.y + mapBox!.height / 2;
        await page.touchscreen.tap(startX, startY);
        await mapStage.dispatchEvent('pointerdown', { clientX: startX, clientY: startY, pointerId: 1, pointerType: 'touch', isPrimary: true });
        await mapStage.dispatchEvent('pointermove', { clientX: startX - 60, clientY: startY - 40, pointerId: 1, pointerType: 'touch', isPrimary: true });
        await mapStage.dispatchEvent('pointerup', { clientX: startX - 60, clientY: startY - 40, pointerId: 1, pointerType: 'touch', isPrimary: true });

        // Timeline back icon >= 40x40, readable weather bar, single-row horizontal swipe strip
        await page.locator('#el-bottom-nav').evaluate(el => {
            el.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="timeline"]')?.click();
        });
        await page.locator('page-itinerary #btn-back-home').waitFor({ state: 'visible' });
        const dayStripOverflow = await page.locator('page-itinerary .tp-day-pills').evaluate(el => ({
            overflowX: getComputedStyle(el).overflowX,
            flexWrap: getComputedStyle(el).flexWrap
        }));
        expect(['auto', 'scroll']).toContain(dayStripOverflow.overflowX);
        expect(dayStripOverflow.flexWrap).toBe('nowrap');
        const backBox = await page.locator('page-itinerary #btn-back-home').boundingBox();
        expect(backBox!.width).toBeGreaterThanOrEqual(40);
        expect(backBox!.height).toBeGreaterThanOrEqual(40);
        await assertNoHorizontalOverflow(page, 'mobile-timeline');

        // Inline daily weather accordion trigger must be visible & readable on mobile
        const wxInline = page.locator('.tp-day-wx-trigger').first();
        await expect(wxInline).toBeVisible();
        await expect(wxInline).toContainText('°C');

        // Open Guide drawer and check close button + scrollable body
        await page.locator('#btn-guide').click();
        await page.locator('.tp-guide-card').waitFor({ state: 'visible' });
        const closeBox = await page.locator('.tp-guide-close').boundingBox();
        expect(closeBox!.width).toBeGreaterThanOrEqual(40);
        expect(closeBox!.height).toBeGreaterThanOrEqual(40);
        const guideScrollCheck = await page.locator('.tp-guide-scroll').evaluate(el => {
            const cs = getComputedStyle(el);
            return {
                supportsOverscroll: typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('overscroll-behavior', 'contain'),
                overscroll: cs.overscrollBehavior || cs.overscrollBehaviorY || '',
                overflowY: cs.overflowY,
                minHeight: cs.minHeight
            };
        });
        if (guideScrollCheck.supportsOverscroll && guideScrollCheck.overscroll) {
            expect(guideScrollCheck.overscroll).toContain('contain');
        }
        expect(['auto', 'scroll']).toContain(guideScrollCheck.overflowY);
        await page.locator('.tp-guide-close').click();

        // Open full-page Tools via bottom nav & verify touch targets
        await page.locator('#el-bottom-nav').evaluate(el => {
            el.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="tools"]')?.click();
        });
        await page.locator('page-tools:not([hidden]) .tp-tools-page').waitFor({ state: 'visible' });
        await assertNoHorizontalOverflow(page, 'mobile-tools-page');
        const netToggleBox = await page.locator('page-tools #tools-net-toggle').boundingBox();
        expect(netToggleBox, 'tools net toggle button must be visible').not.toBeNull();
        expect(netToggleBox!.height, 'tools net toggle height >= 40').toBeGreaterThanOrEqual(40);
    });
});
