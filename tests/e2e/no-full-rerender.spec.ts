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

test.describe('No Full Re-render, Keep-Alive Tabs & Mobile Full-Screen Web Components', () => {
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
        test(`preserves shell, keep-alive panes (0 MutationObserver churn), and mobile full-screen views (${lang}/${scheme})`, async ({ page }) => {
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
                try {
                    localStorage.setItem('tp_lang_v1', l);
                    localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: s, layout: 'topbar' }));
                } catch { /* ignore */ }
            }, { l: lang, s: scheme });
            await page.reload();
            await page.locator('[data-open-id]').first().waitFor({ state: 'visible' });
            await installClsObserver(page);

            const vp = page.viewportSize() ?? { width: 1440, height: 900 };
            const isMobileFullscreenVp = vp.width < 768;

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
            const planTabsHandle = await page.evaluateHandle(() => document.querySelector('trip-plan-tabs'));
            const tabFlightsHandle = await page.evaluateHandle(() => document.querySelector('#tp-tab-flights'));
            const tabPlayHandle = await page.evaluateHandle(() => document.querySelector('#tp-tab-play'));
            const budgetSummaryHandle = await page.evaluateHandle(() => document.querySelector('trip-plan-tabs budget-summary'));
            const selectionStripHandle = await page.evaluateHandle(() => document.querySelector('selection-summary-strip'));
            const selectionSummaryInnerHandle = await page.evaluateHandle(() => document.querySelector('selection-summary-strip .tp-step5-summary'));
            const foodChipHandle = await page.evaluateHandle(() => document.querySelector('selection-summary-strip [data-bind="chip-food"]'));

            // 1. Flights -> Train mode toggle keeps header & shell intact
            const trainModeBtn = page.locator('button[role="tab"][data-transport-mode="train"]').first();
            if (await trainModeBtn.count() > 0) {
                await trainModeBtn.click();
                await page.waitForTimeout(100);
                const flightModeBtn = page.locator('button[role="tab"][data-transport-mode="flight"]').first();
                await flightModeBtn.click();
                await page.waitForTimeout(100);
            }

            if (isMobileFullscreenVp) {
                for (const popId of ['#tp-flight-airline-pop', '#tp-flight-more-pop']) {
                    const summary = page.locator(`${popId} > summary`);
                    if (await summary.count() === 0) continue;
                    await summary.click();
                    const fsView = page.locator(`${popId} > trip-fullscreen-view`);
                    await fsView.waitFor({ state: 'visible' });
                    const flMetrics = await fsView.evaluate(el => {
                        const rect = el.getBoundingClientRect();
                        const back = el.querySelector<HTMLElement>(':scope > .tp-fs-header > .tp-fs-back-btn');
                        const done = el.querySelector<HTMLElement>(':scope > .tp-fs-footer > .tp-fs-done-btn');
                        const br = back?.getBoundingClientRect();
                        const dr = done?.getBoundingClientRect();
                        const topHit = br ? document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2) : null;
                        const botHit = dr ? document.elementFromPoint(dr.left + dr.width / 2, dr.top + dr.height / 2) : null;
                        return {
                            w: rect.width, h: rect.height,
                            scrollW: el.scrollWidth, clientW: el.clientWidth,
                            isBackUnobstructed: Boolean(topHit && el.contains(topHit)),
                            isDoneUnobstructed: Boolean(!done || (botHit && el.contains(botHit)))
                        };
                    });
                    expect(flMetrics.w, `${popId} full width on mobile`).toBeGreaterThanOrEqual(vp.width - 2);
                    expect(flMetrics.h, `${popId} full height on mobile`).toBeGreaterThanOrEqual(vp.height - 2);
                    expect(flMetrics.scrollW, `${popId} zero overflow on mobile`).toBeLessThanOrEqual(flMetrics.clientW + 2);
                    expect(flMetrics.isBackUnobstructed, `${popId} back unobstructed`).toBe(true);
                    expect(flMetrics.isDoneUnobstructed, `${popId} apply unobstructed`).toBe(true);
                    await fsView.locator('> .tp-fs-header > .tp-fs-back-btn').click();
                }
            }

            // 2. Hotels tab: persistent hotel map container + mobile full-screen filter popover check
            await page.locator('#tp-tab-hotels').click();
            await page.locator('[data-keep-alive-tab="hotels"]:not([hidden])').waitFor({ state: 'visible' });
            const hotelMap = page.locator('#el-hotel-map');
            if (await hotelMap.isVisible()) {
                const hmapHandle = await page.evaluateHandle(() => document.querySelector('#el-hotel-map .tp-hmap-stage'));
                const starBtn = page.locator('[data-hotel-star]').first();
                if (await starBtn.count() > 0) {
                    await starBtn.click();
                    await page.waitForTimeout(80);
                    await starBtn.click();
                    await page.waitForTimeout(80);
                    const isSameHmap = await page.evaluate(prev => prev === document.querySelector('#el-hotel-map .tp-hmap-stage'), hmapHandle);
                    expect(isSameHmap, 'Hotel map stage must not be recreated on filter click').toBe(true);
                }
                await hmapHandle.dispose();
            }

            if (isMobileFullscreenVp) {
                for (const popId of ['#tp-hotel-budget-pop', '#tp-hotel-room-pop', '#tp-hotel-extra-pop']) {
                    const summary = page.locator(`${popId} > summary`);
                    await summary.click();
                    const fsView = page.locator(`${popId} > trip-fullscreen-view`);
                    await fsView.waitFor({ state: 'visible' });
                    const metrics = await fsView.evaluate(el => {
                        const rect = el.getBoundingClientRect();
                        const back = el.querySelector<HTMLElement>(':scope > .tp-fs-header > .tp-fs-back-btn');
                        const done = el.querySelector<HTMLElement>(':scope > .tp-fs-footer > .tp-fs-done-btn');
                        const backRect = back?.getBoundingClientRect();
                        const doneRect = done?.getBoundingClientRect();
                        const topHit = backRect ? document.elementFromPoint(backRect.left + backRect.width / 2, backRect.top + backRect.height / 2) : null;
                        const botHit = doneRect ? document.elementFromPoint(doneRect.left + doneRect.width / 2, doneRect.top + doneRect.height / 2) : null;
                        return {
                            w: rect.width, h: rect.height,
                            scrollW: el.scrollWidth, clientW: el.clientWidth,
                            backW: backRect?.width ?? 0, backH: backRect?.height ?? 0,
                            isBackUnobstructed: Boolean(topHit && el.contains(topHit)),
                            isDoneUnobstructed: Boolean(!done || (botHit && el.contains(botHit)))
                        };
                    });
                    expect(metrics.w, `${popId} must span full viewport width on mobile`).toBeGreaterThanOrEqual(vp.width - 2);
                    expect(metrics.h, `${popId} must span full viewport height on mobile`).toBeGreaterThanOrEqual(vp.height - 2);
                    expect(metrics.scrollW, `${popId} must have zero horizontal overflow`).toBeLessThanOrEqual(metrics.clientW + 2);
                    expect(metrics.backW, `${popId} back button >= 44px`).toBeGreaterThanOrEqual(44);
                    expect(metrics.backH, `${popId} back button >= 44px`).toBeGreaterThanOrEqual(44);
                    expect(metrics.isBackUnobstructed, `${popId} header back button must not be covered by sticky header`).toBe(true);
                    expect(metrics.isDoneUnobstructed, `${popId} bottom Apply button must not be covered by bottom nav`).toBe(true);
                    if (popId === '#tp-hotel-room-pop') {
                        const bedTrigger = fsView.locator('#tp-hotel-bed-select').locator('..').locator('.tp-cselect-trigger');
                        if (await bedTrigger.isVisible()) {
                            await bedTrigger.click();
                            await page.keyboard.press('Escape');
                            await expect(page.locator('#tp-hotel-room-pop')).toHaveAttribute('open', '');
                        }
                    }
                    await fsView.locator('> .tp-fs-header > .tp-fs-back-btn').click();
                }

                // Custom select (Min Rating) opens full-screen on mobile with >= 44px back button
                const ratingTrigger = page.locator('#tp-hotel-rating-select').locator('..').locator('.tp-cselect-trigger');
                if (await ratingTrigger.isVisible()) {
                    await ratingTrigger.click();
                    const ratingMenu = page.locator('#tp-hotel-rating-select').locator('..').locator('.tp-cselect-menu');
                    await ratingMenu.waitFor({ state: 'visible' });
                    const selMetrics = await ratingMenu.evaluate(el => {
                        const rect = el.getBoundingClientRect();
                        const back = el.querySelector<HTMLElement>('.tp-fs-back-btn');
                        const backRect = back?.getBoundingClientRect();
                        return {
                            w: rect.width, h: rect.height,
                            scrollW: el.scrollWidth, clientW: el.clientWidth,
                            backW: backRect?.width ?? 0, backH: backRect?.height ?? 0
                        };
                    });
                    expect(selMetrics.w, 'Min Rating select opens full width on mobile').toBeGreaterThanOrEqual(vp.width - 2);
                    expect(selMetrics.h, 'Min Rating select opens full height on mobile').toBeGreaterThanOrEqual(vp.height - 2);
                    expect(selMetrics.scrollW, 'Min Rating select has zero overflow').toBeLessThanOrEqual(selMetrics.clientW + 2);
                    expect(selMetrics.backW).toBeGreaterThanOrEqual(44);
                    expect(selMetrics.backH).toBeGreaterThanOrEqual(44);
                    await ratingMenu.locator('[data-cselect-close="1"]').click();
                }
            }

            // 3. Food tab: persistent <map-panel>/<tp-trip-map> and <trip-item-card>
            await page.locator('#tp-tab-food').click();
            await page.locator('[data-keep-alive-tab="food"]:not([hidden])').waitFor({ state: 'visible' });
            await page.waitForTimeout(200);
            const foodMapHandle = await page.evaluateHandle(() => document.querySelector('#el-trip-map'));
            const subCatScope = vp.width >= 1024 ? '.tp-list-sidebar' : '.tp-cat-filters';
            const firstSubCat = page.locator(`[data-keep-alive-tab="food"] ${subCatScope} [data-step-subcat]`).nth(1);
            if (await firstSubCat.count() > 0) {
                await firstSubCat.click();
                await page.waitForTimeout(80);
                await page.locator(`[data-keep-alive-tab="food"] ${subCatScope} [data-step-subcat="all"]`).click();
                await page.waitForTimeout(80);
                const isSameFoodMap = await page.evaluate(prev => prev === document.querySelector('#el-trip-map'), foodMapHandle);
                expect(isSameFoodMap, 'Food tab map element must persist across sub-category filters').toBe(true);
            }
            await foodMapHandle.dispose();

            // Mount Play pane first so all 4 keep-alive tabs (Transport, Hotels, Food, Play) are warm
            await page.locator('#tp-tab-play').click();
            await page.locator('[data-keep-alive-tab="play"]:not([hidden])').waitFor({ state: 'visible' });
            await page.locator('#tp-tab-food').click();
            await page.locator('[data-keep-alive-tab="food"]:not([hidden])').waitFor({ state: 'visible' });
            await page.waitForTimeout(200);

            // 4. MUTATION OBSERVER TEST: Keep-Alive tab switching across all 4 tabs produces ZERO DOM add/remove
            const flightsPaneInnerHandle = await page.evaluateHandle(() => document.querySelector('[data-keep-alive-tab="flights"] .tp-gflights'));
            const hotelsPaneInnerHandle = await page.evaluateHandle(() => document.querySelector('[data-keep-alive-tab="hotels"] .tp-hotels-split'));
            const foodPaneCardHandle = await page.evaluateHandle(() => document.querySelector('[data-keep-alive-tab="food"] trip-item-card'));
            const playPaneCardHandle = await page.evaluateHandle(() => document.querySelector('[data-keep-alive-tab="play"] trip-item-card'));

            await page.evaluate(() => {
                const panel = document.querySelector('#tp-tabpanel');
                const stats = { added: 0, removed: 0, samples: [] as string[] };
                (window as unknown as { tpTabMutStats: typeof stats; tpTabMutObs: MutationObserver | null }).tpTabMutStats = stats;
                if (!panel) return;
                const obs = new MutationObserver(records => {
                    for (const rec of records) {
                        if (rec.type === 'childList') {
                            const tgtEl = rec.target instanceof Element ? rec.target : null;
                            if (tgtEl?.matches('.tp-place-thumb-frame, trip-skeleton-player, .tp-hotel-media')) continue;
                            stats.added += rec.addedNodes.length;
                            stats.removed += rec.removedNodes.length;
                            if (stats.samples.length < 8 && (rec.addedNodes.length > 0 || rec.removedNodes.length > 0)) {
                                const tgt = rec.target instanceof Element ? `${rec.target.tagName.toLowerCase()}.${rec.target.className}` : String(rec.target.nodeName);
                                const added = Array.from(rec.addedNodes).slice(0, 2).map(n => n instanceof Element ? `${n.tagName.toLowerCase()}.${n.className}` : n.nodeName).join(',');
                                stats.samples.push(`${tgt} (+${rec.addedNodes.length}:[${added}] -${rec.removedNodes.length})`);
                            }
                        }
                    }
                });
                obs.observe(panel, { childList: true, subtree: true });
                (window as unknown as { tpTabMutObs: MutationObserver | null }).tpTabMutObs = obs;
            });

            // Switch repeatedly across all 4 tabs: Transport <-> Hotels <-> Food <-> Play
            for (const targetTab of ['#tp-tab-hotels', '#tp-tab-flights', '#tp-tab-food', '#tp-tab-play', '#tp-tab-hotels', '#tp-tab-flights', '#tp-tab-play', '#tp-tab-food']) {
                await page.locator(targetTab).click();
                await page.waitForTimeout(40);
            }

            const mutStats = await page.evaluate(() => {
                const w = window as unknown as { tpTabMutStats: { added: number; removed: number; samples: string[] }; tpTabMutObs: MutationObserver | null };
                w.tpTabMutObs?.disconnect();
                return w.tpTabMutStats;
            });
            expect(mutStats.added, `Keep-alive tab switching must add 0 DOM nodes (${mutStats.samples.join(' | ')})`).toBe(0);
            expect(mutStats.removed, `Keep-alive tab switching must remove 0 DOM nodes (${mutStats.samples.join(' | ')})`).toBe(0);
            expect(await page.evaluate(prev => prev === document.querySelector('[data-keep-alive-tab="flights"] .tp-gflights'), flightsPaneInnerHandle), 'Flights pane DOM preserved').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('[data-keep-alive-tab="hotels"] .tp-hotels-split'), hotelsPaneInnerHandle), 'Hotels pane DOM preserved').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('[data-keep-alive-tab="food"] trip-item-card'), foodPaneCardHandle), 'Food pane card DOM preserved').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('[data-keep-alive-tab="play"] trip-item-card'), playPaneCardHandle), 'Play pane card DOM preserved').toBe(true);
            await Promise.all([flightsPaneInnerHandle.dispose(), hotelsPaneInnerHandle.dispose(), foodPaneCardHandle.dispose(), playPaneCardHandle.dispose()]);

            // Pick/unpick food spot still works cleanly
            const firstPickBtn = page.locator('[data-keep-alive-tab="food"] [data-place-pick]').first();
            if (await firstPickBtn.count() > 0) {
                await firstPickBtn.click();
                await page.waitForTimeout(60);
                await firstPickBtn.click();
                await page.waitForTimeout(60);
            }

            // 5. Play tab: filter pills, FAB non-overlap & Bottom Nav bounds
            await page.locator('#tp-tab-play').click();
            await page.locator('[data-keep-alive-tab="play"]:not([hidden]) #el-trip-map').waitFor({ state: 'attached' });
            expect(await page.locator('.tp-atlas-stat').count(), '.tp-atlas-stat summary must stay removed').toBe(0);

            // Verify 0 duplicate IDs across the entire document with all 4 keep-alive panes mounted
            const duplicateIds = await page.evaluate(() => {
                const counts = new Map<string, number>();
                document.querySelectorAll<HTMLElement>('[id]').forEach(el => {
                    if (!el.id) return;
                    counts.set(el.id, (counts.get(el.id) || 0) + 1);
                });
                return Array.from(counts.entries()).filter(([, c]) => c > 1).map(([id, c]) => `${id}(x${c})`);
            });
            expect(duplicateIds, `Duplicate DOM IDs across keep-alive panes: ${duplicateIds.join(', ')}`).toEqual([]);

            if (isMobileFullscreenVp) {
                // Verify docked View Map button does NOT overlap any place row
                const overlapInfo = await page.evaluate(() => {
                    const fab = document.querySelector<HTMLElement>('#btn-mobile-map-fab');
                    if (!fab) return { hasOverlap: false };
                    const fr = fab.getBoundingClientRect();
                    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-keep-alive-tab="play"] .tp-place-row'));
                    const hasIntersection = targets.some(el => {
                        const r = el.getBoundingClientRect();
                        if (r.width === 0 || r.height === 0) return false;
                        return !(fr.right <= r.left || fr.left >= r.right || fr.bottom <= r.top || fr.top >= r.bottom);
                    });
                    return { hasOverlap: hasIntersection };
                });
                expect(overlapInfo.hasOverlap, 'View Map button must never overlap place cards').toBe(false);

                // Verify trip header local clock fits within mobile header bar (no right-edge clipping)
                const isClockInsideBar = await page.evaluate(vw => {
                    const bar = document.querySelector<HTMLElement>('trip-header-bar .tp-trip-sticky-bar');
                    const clk = document.querySelector<HTMLElement>('trip-header-bar live-clock.tp-trip-local-clock');
                    if (!bar || !clk) return true;
                    const br = bar.getBoundingClientRect();
                    const cr = clk.getBoundingClientRect();
                    return cr.right <= Math.min(br.right, vw) + 1;
                }, vp.width);
                expect(isClockInsideBar, 'Trip header local clock must not clip past right edge on mobile').toBe(true);

                // Verify Bottom Navigation items lock min-width:0 / overflow:hidden and never clip past viewport right edge
                const bottomNavBounds = await page.evaluate(vw => {
                    const nav = document.querySelector('#el-bottom-nav');
                    const btns = Array.from(nav?.shadowRoot?.querySelectorAll<HTMLElement>('.nav-btn') || []);
                    return btns.map(b => ({
                        text: (b.textContent || '').trim(),
                        right: b.getBoundingClientRect().right,
                        fitsViewport: b.getBoundingClientRect().right <= vw + 1,
                        overflow: getComputedStyle(b).overflow
                    }));
                }, vp.width);
                expect(bottomNavBounds.length).toBe(4);
                for (const item of bottomNavBounds) {
                    expect(item.fitsViewport, `Bottom nav "${item.text}" overflows viewport (${item.right} > ${vp.width})`).toBe(true);
                    expect(item.overflow).toBe('hidden');
                }
            }

            // 6. Single Entry Point NotebookLM in <page-tools> (removed from planner header) + Mobile Full-Screen check
            expect(await page.locator('#btn-customize-menu').count(), '#btn-customize-menu must be removed from header').toBe(0);
            expect(await page.locator('#tp-customize-pop').count(), '#tp-customize-pop must be removed from header').toBe(0);
            expect(await page.locator('page-planner [data-open-notebook]').count(), 'Planner header must have 0 NotebookLM buttons').toBe(0);
            await page.locator(vp.width <= 920 ? '#el-bottom-nav .nav-btn[data-act="tools"]' : '#btn-nav-tools').click();
            await page.locator('page-tools:not([hidden]) #tools-btn-notebook').waitFor({ state: 'visible' });
            await expect(page.locator('page-tools #tools-btn-notebook')).toHaveAttribute('data-open-notebook', 'activities');
            await page.locator('page-tools #tools-btn-notebook').click();
            await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'visible' });
            const nbMetrics = await page.evaluate(() => {
                const dlg = document.querySelector<HTMLElement>('#tp-notebook-bridge-dialog');
                const closeBtn = document.querySelector<HTMLElement>('#btn-nb-close');
                const rect = dlg?.getBoundingClientRect();
                const closeRect = closeBtn?.getBoundingClientRect();
                return {
                    hasOverflow: dlg ? dlg.scrollWidth > dlg.clientWidth + 2 : false,
                    w: rect?.width ?? 0, h: rect?.height ?? 0,
                    closeW: closeRect?.width ?? 0, closeH: closeRect?.height ?? 0
                };
            });
            expect(nbMetrics.hasOverflow, 'NotebookLM modal must have zero horizontal overflow').toBe(false);
            if (isMobileFullscreenVp) {
                expect(nbMetrics.w, 'NotebookLM opens full width on mobile').toBeGreaterThanOrEqual(vp.width - 2);
                expect(nbMetrics.h, 'NotebookLM opens full height on mobile').toBeGreaterThanOrEqual(vp.height - 2);
                expect(nbMetrics.closeW, 'NotebookLM back button >= 44px').toBeGreaterThanOrEqual(44);
                expect(nbMetrics.closeH, 'NotebookLM back button >= 44px').toBeGreaterThanOrEqual(44);
            }
            await page.locator('#btn-nb-close').click();
            await page.waitForTimeout(120);

            // Switch between Workspace <-> Timeline <-> Tools <-> Trips cleanly (0 double-fire, 0 horizontal shift, 0 page-tools teardown, 0 scroll yank)
            const clickNav = async (target: 'home' | 'planner' | 'timeline' | 'tools') => {
                if (isMobileFullscreenVp || vp.width <= 920) {
                    await page.evaluate(act => {
                        document.querySelector('#el-bottom-nav')?.shadowRoot?.querySelector<HTMLButtonElement>(`[data-act="${act}"]`)?.click();
                    }, target);
                } else {
                    await page.locator(`#btn-nav-${target}`).click();
                }
            };

            const initialClientW = await page.evaluate(() => document.documentElement.clientWidth);
            const initialHeaderLeft = await page.evaluate(() => Math.round(document.querySelector('header.tp-header')?.getBoundingClientRect().left ?? 0));

            // Visit Tools first to capture its root DOM handle, then verify keep-alive identity across switches
            await clickNav('tools');
            await page.locator('page-tools:not([hidden]) .tp-tools-page').waitFor({ state: 'visible' });
            const toolsInnerHandle = await page.evaluateHandle(() => document.querySelector('page-tools .tp-tools-page'));
            const isQualityChipsContained = await page.evaluate(() => {
                const pageEl = document.querySelector<HTMLElement>('page-tools');
                const chips = Array.from(document.querySelectorAll<HTMLElement>('page-tools .tp-tools-chip-row.is-quality-grid .tp-tools-chip'));
                if (!pageEl || chips.length === 0) return true;
                const pageRight = pageEl.getBoundingClientRect().right;
                return chips.every(c => c.getBoundingClientRect().right <= pageRight + 2);
            });
            expect(isQualityChipsContained, 'Tools image-quality chips must fit inside page-tools without overflow').toBe(true);
            const toolsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            expect(toolsOverflow, 'Tools page has zero overflow').toBeLessThanOrEqual(2);

            // Count page:enter events across 4 rapid switches to guarantee 0 double-fire from Navigation API
            const enterCountBefore = await page.evaluate(() => {
                const entries = (window as unknown as { tpTestTelemetry?: { entries: Array<{ event: string }> } }).tpTestTelemetry?.entries || [];
                return entries.filter(e => e.event === 'page:enter').length;
            });

            // Switch Tools -> Home -> Planner -> Timeline -> Tools -> Planner and check clientWidth & header X stability
            for (const target of ['home', 'planner', 'timeline', 'tools'] as const) {
                await clickNav(target);
                await page.waitForTimeout(40);
                const snap = await page.evaluate(() => ({
                    clientW: document.documentElement.clientWidth,
                    headerLeft: Math.round(document.querySelector('header.tp-header')?.getBoundingClientRect().left ?? 0),
                    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
                }));
                expect(snap.clientW, `clientWidth must remain stable on ${target} (no scrollbar jump)`).toBe(initialClientW);
                expect(snap.headerLeft, `header X must remain stable on ${target}`).toBe(initialHeaderLeft);
                expect(snap.overflow, `zero horizontal overflow on ${target}`).toBeLessThanOrEqual(2);
            }

            const enterCountAfter = await page.evaluate(() => {
                const entries = (window as unknown as { tpTestTelemetry?: { entries: Array<{ event: string }> } }).tpTestTelemetry?.entries || [];
                return entries.filter(e => e.event === 'page:enter').length;
            });
            expect(enterCountAfter - enterCountBefore, '4 page clicks must emit exactly 4 page:enter events (0 double-fire)').toBe(4);
            expect(await page.evaluate(prev => prev === document.querySelector('page-tools .tp-tools-page'), toolsInnerHandle), 'page-tools inner DOM must persist across visits without innerHTML teardown').toBe(true);
            await toolsInnerHandle.dispose();

            // Verify Timeline weather popover & zero scroll-yank when switching from scrolled Planner -> Timeline
            await clickNav('planner');
            await page.locator('page-planner:not([hidden])').waitFor({ state: 'visible' });
            await page.evaluate(() => window.scrollTo(0, 320));
            await clickNav('timeline');
            await page.locator('page-itinerary:not([hidden])').waitFor({ state: 'visible' });
            await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
            const timelineScrollY = await page.evaluate(() => Math.round(window.scrollY));
            expect(timelineScrollY, 'Switching from scrolled Planner to Timeline must settle at top without scroll-yank').toBe(0);

            const wxTrigger = page.locator('page-itinerary trip-header-bar .tp-wx-inline-trigger');
            if (await wxTrigger.isVisible()) {
                await wxTrigger.click();
                const wxDlg = page.locator('page-itinerary #tp-wx-fs-dialog');
                await wxDlg.waitFor({ state: 'visible' });
                const wxDlgBox = await wxDlg.boundingBox();
                const docClientW = await page.evaluate(() => document.documentElement.clientWidth);
                if (wxDlgBox) {
                    expect(wxDlgBox.width).toBeGreaterThanOrEqual(docClientW - 2);
                    expect(wxDlgBox.height).toBeGreaterThanOrEqual(vp.height - 2);
                }
                await wxDlg.locator('#btn-wx-fs-close').click();
                await wxDlg.waitFor({ state: 'hidden' });
            }
            const hasTlHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
            expect(hasTlHorizontalOverflow, 'Timeline view must have zero horizontal overflow').toBe(false);
            await clickNav('planner');
            await page.waitForTimeout(100);

            // 7. Verify all standardized custom elements exist in DOM
            const hasCustomElements = await page.evaluate(() => ({
                hasShell: Boolean(document.querySelector('app-shell')),
                hasTripHeader: Boolean(document.querySelector('trip-header-bar')),
                hasClock: Boolean(document.querySelector('live-clock')),
                hasPlanTabs: Boolean(document.querySelector('trip-plan-tabs')),
                hasBudget: Boolean(document.querySelector('budget-summary')),
                hasSelectionStrip: Boolean(document.querySelector('selection-summary-strip')),
                hasItemCard: Boolean(document.querySelector('trip-item-card')),
                hasFilterBar: Boolean(document.querySelector('trip-filter-bar')),
                hasFullscreenView: Boolean(document.querySelector('trip-fullscreen-view'))
            }));
            expect(hasCustomElements.hasShell).toBe(true);
            expect(hasCustomElements.hasTripHeader).toBe(true);
            expect(hasCustomElements.hasClock).toBe(true);
            expect(hasCustomElements.hasPlanTabs).toBe(true);
            expect(hasCustomElements.hasBudget).toBe(true);
            expect(hasCustomElements.hasSelectionStrip).toBe(true);
            expect(hasCustomElements.hasItemCard).toBe(true);
            expect(hasCustomElements.hasFilterBar).toBe(true);
            expect(hasCustomElements.hasFullscreenView).toBe(true);

            // 8. Verify ALL 4 top strips preserved exact DOM identity
            expect(await page.evaluate(prev => prev === document.querySelector('app-shell'), shellHandle), 'Strip 1: app-shell must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('header.tp-header'), headerHandle), 'Strip 1: header.tp-header must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('trip-header-bar'), tripHeaderHandle), 'Strip 2: trip-header-bar must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('trip-header-bar .tp-trip-sticky-bar'), tripStickyBarHandle), 'Strip 2: .tp-trip-sticky-bar must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('trip-header-bar live-clock'), clockHandle), 'Strip 2: live-clock must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('trip-plan-tabs'), planTabsHandle), 'Strip 3: trip-plan-tabs must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('#tp-tab-flights'), tabFlightsHandle), 'Strip 3: #tp-tab-flights must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('#tp-tab-play'), tabPlayHandle), 'Strip 3: #tp-tab-play must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('trip-plan-tabs budget-summary'), budgetSummaryHandle), 'Strip 3: budget-summary must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('selection-summary-strip'), selectionStripHandle), 'Strip 4: selection-summary-strip must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('selection-summary-strip .tp-step5-summary'), selectionSummaryInnerHandle), 'Strip 4: .tp-step5-summary must persist').toBe(true);
            expect(await page.evaluate(prev => prev === document.querySelector('selection-summary-strip [data-bind="chip-food"]'), foodChipHandle), 'Strip 4: food summary chip must persist').toBe(true);

            await Promise.all([
                shellHandle.dispose(), headerHandle.dispose(), tripHeaderHandle.dispose(),
                tripStickyBarHandle.dispose(), clockHandle.dispose(), planTabsHandle.dispose(),
                tabFlightsHandle.dispose(), tabPlayHandle.dispose(), budgetSummaryHandle.dispose(),
                selectionStripHandle.dispose(), selectionSummaryInnerHandle.dispose(), foodChipHandle.dispose()
            ]);

            // 9. Check CLS and console errors
            const cls = await page.evaluate(() => (window as unknown as { tpClsScore: number }).tpClsScore || 0);
            expect(cls, `CLS should stay ~0 (got ${cls})`).toBeLessThanOrEqual(0.01);
            expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
            expect(consoleWarnings, `Console warnings: ${consoleWarnings.join(' | ')}`).toEqual([]);
        });
    }
});
