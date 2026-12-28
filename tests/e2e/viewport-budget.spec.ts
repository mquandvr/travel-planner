import { expect, test } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const TINY_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
);

const VARIANTS: Array<{ lang: 'vi' | 'en'; scheme: 'light' | 'dark' }> = [
    { lang: 'vi', scheme: 'light' },
    { lang: 'vi', scheme: 'dark' },
    { lang: 'en', scheme: 'light' },
    { lang: 'en', scheme: 'dark' }
];

interface TabBudgetSpec {
    label: string;
    tabSelector: string;
    paneSelector: string;
    filterSelector: string;
    cardSelector: string;
}

const TAB_BUDGET_SPECS: TabBudgetSpec[] = [
    {
        label: 'Transport',
        tabSelector: '#tp-tab-flights',
        paneSelector: '[data-keep-alive-tab="flights"]',
        filterSelector: '.tp-gf-filters, .tp-gf-toolbar, trip-filter-bar',
        cardSelector: '.tp-gf-row, .tp-gf-card, .tp-flight-card, trip-item-card'
    },
    {
        label: 'Hotels',
        tabSelector: '#tp-tab-hotels',
        paneSelector: '[data-keep-alive-tab="hotels"]',
        filterSelector: '.tp-hotel-filters, trip-filter-bar',
        cardSelector: '.tp-hotel-card, trip-item-card'
    },
    {
        label: 'Food',
        tabSelector: '#tp-tab-food',
        paneSelector: '[data-keep-alive-tab="food"]',
        filterSelector: 'trip-filter-bar, .tp-atlas-filters, .tp-cat-filters',
        cardSelector: 'trip-item-card, .tp-place-row'
    },
    {
        label: 'Play',
        tabSelector: '#tp-tab-play',
        paneSelector: '[data-keep-alive-tab="play"]',
        filterSelector: 'trip-filter-bar, .tp-atlas-filters, .tp-cat-filters',
        cardSelector: 'trip-item-card, .tp-place-row'
    }
];

test.describe('Mobile Viewport Space Budget & Auto-Collapse Filter (375x812)', () => {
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
        await page.route('**/api/hotels**', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ok: true, hotels: createShanghaiTrip().hotels })
        }));
        await page.route('**/api/map-tile/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }));
    });

    for (const { lang, scheme } of VARIANTS) {
        test(`enforces <=42% chrome, post-search auto-collapse <=96px, fullscreen modal & 0 fixed overlap (${lang}/${scheme})`, async ({ page }) => {
            const vp = page.viewportSize() ?? { width: 1440, height: 900 };
            test.skip(vp.width > 430, 'Viewport budget guard runs on mobile project (375x812)');

            await page.goto('/#home');
            await seedTrips(page, [createShanghaiTrip()]);
            await page.evaluate(({ l, s }) => {
                localStorage.setItem('tp_lang_v1', l);
                localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: s, layout: 'topbar' }));
            }, { l: lang, s: scheme });
            await page.reload();
            await page.locator('[data-open-id]').first().click();
            await page.locator('#tp-res-headline').waitFor({ state: 'visible' });
            await page.evaluate(() => {
                (window as unknown as { tpBudgetCls: number }).tpBudgetCls = 0;
                if (typeof PerformanceObserver === 'undefined') return;
                const obs = new PerformanceObserver(list => {
                    for (const entry of list.getEntries()) {
                        const sh = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
                        if (!sh.hadRecentInput && typeof sh.value === 'number') {
                            (window as unknown as { tpBudgetCls: number }).tpBudgetCls += sh.value;
                        }
                    }
                });
                try { obs.observe({ type: 'layout-shift', buffered: true }); } catch { /* unsupported */ }
            });

            for (const spec of TAB_BUDGET_SPECS) {
                await page.locator(spec.tabSelector).click();
                await page.locator(`${spec.paneSelector}:not([hidden])`).waitFor({ state: 'visible' });
                await page.waitForTimeout(80);
                await page.evaluate(() => window.scrollTo(0, 0));

                const report = await page.evaluate(({ paneSel, filterSel, cardSel }) => {
                    const pane = document.querySelector<HTMLElement>(paneSel);
                    if (!pane) return { missing: true };
                    const filterEl = pane.querySelector<HTMLElement>(filterSel);
                    const cards = Array.from(pane.querySelectorAll<HTMLElement>(cardSel)).filter(el => {
                        const r = el.getBoundingClientRect();
                        return r.width > 0 && r.height > 0;
                    });
                    const firstCard = cards[0] || null;
                    const fr = firstCard ? firstCard.getBoundingClientRect() : null;
                    const filterRect = filterEl ? filterEl.getBoundingClientRect() : null;

                    const fixedEls = Array.from(document.querySelectorAll<HTMLElement>('body *')).filter(el => {
                        const cs = getComputedStyle(el);
                        if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
                        const r = el.getBoundingClientRect();
                        if (r.width === 0 || r.height === 0) return false;
                        if (el.closest('header, trip-header-bar, #el-bottom-nav, #toast-stack, .tp-fs-header, .tp-fs-footer')) return false;
                        return r.bottom > 0 && r.top < window.innerHeight;
                    });

                    const overlappingFixed: string[] = [];
                    for (const fx of fixedEls) {
                        const fxr = fx.getBoundingClientRect();
                        for (const card of cards.slice(0, 3)) {
                            const cr = card.getBoundingClientRect();
                            const hasOverlap = !(fxr.right <= cr.left + 1 || fxr.left >= cr.right - 1 || fxr.bottom <= cr.top + 1 || fxr.top >= cr.bottom - 1);
                            if (hasOverlap) overlappingFixed.push(fx.id || fx.className || fx.tagName);
                        }
                    }

                    return {
                        missing: false,
                        innerH: window.innerHeight,
                        filterHeight: filterRect ? Math.round(filterRect.height) : 0,
                        firstCardTop: fr ? Math.round(fr.top) : -1,
                        hasCard: Boolean(firstCard),
                        overlappingFixed
                    };
                }, { paneSel: spec.paneSelector, filterSel: spec.filterSelector, cardSel: spec.cardSelector });

                expect(report.missing, `${spec.label}: pane missing`).toBe(false);
                expect(report.filterHeight, `${spec.label}: filterContainer.height (${report.filterHeight}px) <= 180px`).toBeLessThanOrEqual(180);
                if (spec.label === 'Transport') {
                    const flightClipAudit = await page.evaluate(() => {
                        const bar = document.querySelector<HTMLElement>('.tp-flight-search-bar');
                        const row = document.querySelector<HTMLElement>('.tp-flight-filter-row');
                        if (!bar || !row) return { barH: 0, isClipped: false };
                        const rowRect = row.getBoundingClientRect();
                        const items = Array.from(row.querySelectorAll<HTMLElement>('.tp-cat-btn, .tp-cselect-trigger, .tp-pop-trigger'));
                        const isClipped = items.some(el => {
                            const r = el.getBoundingClientRect();
                            return r.height > 0 && (r.top < rowRect.top - 1 || r.bottom > rowRect.bottom + 1);
                        });
                        return { barH: Math.round(bar.getBoundingClientRect().height), isClipped };
                    });
                    expect(flightClipAudit.barH, `Flight filter bar (${flightClipAudit.barH}px) must stay <= 96px`).toBeLessThanOrEqual(96);
                    expect(flightClipAudit.isClipped, 'Flight filter row controls must not be vertically clipped').toBe(false);
                }
                if (report.hasCard) {
                    const maxTop = Math.round((report.innerH ?? 812) * 0.65);
                    expect(report.firstCardTop, `${spec.label}: firstResultCard.top (${report.firstCardTop}px) < ${maxTop}px`).toBeLessThan(maxTop);
                }
                expect(report.overlappingFixed, `${spec.label}: fixed element(s) overlap card`).toEqual([]);
            }

            // Verify Play tab search submit auto-collapses filter to 1-line summary bar & keeps results in viewport
            await page.locator('#tp-tab-play').click();
            await page.locator('[data-keep-alive-tab="play"]:not([hidden])').waitFor({ state: 'visible' });
            await page.locator('[data-keep-alive-tab="play"] [data-place-search-submit]').click();
            await page.waitForTimeout(160);
            const playCollapse = await page.evaluate(() => {
                const pane = document.querySelector<HTMLElement>('[data-keep-alive-tab="play"]');
                const summary = pane?.querySelector<HTMLElement>('[data-filter-summary="play"]');
                const firstRow = pane?.querySelector<HTMLElement>('.tp-place-row');
                return {
                    isCollapsed: Boolean(pane?.classList.contains('is-filter-collapsed')),
                    summaryH: summary ? Math.round(summary.getBoundingClientRect().height) : 0,
                    firstRowTop: firstRow ? Math.round(firstRow.getBoundingClientRect().top) : 999,
                    innerH: window.innerHeight
                };
            });
            expect(playCollapse.isCollapsed, 'Play pane should auto-collapse filter after search').toBe(true);
            expect(playCollapse.summaryH, 'Collapsed Play summary bar must be visible & <= 48px').toBeGreaterThan(20);
            expect(playCollapse.summaryH).toBeLessThanOrEqual(48);
            expect(playCollapse.firstRowTop, 'First Play result card must sit in first fold').toBeLessThan(Math.round(playCollapse.innerH * 0.65));
            await page.locator('[data-expand-filters="play"]').click();
            await expect(page.locator('[data-keep-alive-tab="play"]')).not.toHaveClass(/is-filter-collapsed/);

            // Verify Hotel search row has wide search input (>= 200px) with zero overlap against Search button, then auto-collapses
            await page.locator('#tp-tab-hotels').click();
            await page.locator('[data-keep-alive-tab="hotels"]:not([hidden])').waitFor({ state: 'visible' });
            const hotelSearchRow = await page.evaluate(() => {
                const inp = document.querySelector<HTMLElement>('#tp-hotel-search')?.getBoundingClientRect();
                const btn = document.querySelector<HTMLElement>('#btn-search-hotels')?.getBoundingClientRect();
                return {
                    inputW: inp ? Math.round(inp.width) : 0,
                    btnLeft: btn ? Math.round(btn.left) : 0,
                    inputRight: inp ? Math.round(inp.right) : 999
                };
            });
            expect(hotelSearchRow.inputW, `Hotel search input width (${hotelSearchRow.inputW}px) must be >= 200px on 375px mobile`).toBeGreaterThanOrEqual(200);
            expect(hotelSearchRow.inputRight, 'Hotel search input must not overlap Search button').toBeLessThanOrEqual(hotelSearchRow.btnLeft + 1);

            // Verify Hotel filter popovers & selects never hide/shift Header or clip "Xem bản đồ"
            const preFilterHeader = await page.evaluate(() => ({
                hdrY: Math.round(document.querySelector<HTMLElement>('page-planner .tp-itinerary-sticky-header')?.getBoundingClientRect().y ?? -1),
                fabH: Math.round(document.querySelector<HTMLElement>('page-planner #btn-mobile-map-fab')?.getBoundingClientRect().height ?? 0)
            }));
            await page.locator('page-planner #tp-hotel-budget-pop > summary').click();
            await page.locator('page-planner #tp-hotel-budget-pop > trip-fullscreen-view').waitFor({ state: 'visible' });
            const openFilterState = await page.evaluate(() => ({
                hdrVisibility: getComputedStyle(document.querySelector<HTMLElement>('.tp-header')!).visibility,
                stickyVisibility: getComputedStyle(document.querySelector<HTMLElement>('page-planner .tp-itinerary-sticky-header')!).visibility,
                overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
            }));
            expect(openFilterState.hdrVisibility, 'Main header must never be set to visibility:hidden').toBe('visible');
            expect(openFilterState.stickyVisibility, 'Trip sticky header must never be set to visibility:hidden').toBe('visible');
            expect(openFilterState.overflowX, 'Opening hotel filter must not cause horizontal overflow').toBeLessThanOrEqual(1);
            await page.locator('page-planner #tp-hotel-budget-pop .tp-fs-back-btn').click();
            const postFilterHeader = await page.evaluate(() => ({
                hdrY: Math.round(document.querySelector<HTMLElement>('page-planner .tp-itinerary-sticky-header')?.getBoundingClientRect().y ?? -1),
                fabH: Math.round(document.querySelector<HTMLElement>('page-planner #btn-mobile-map-fab')?.getBoundingClientRect().height ?? 0)
            }));
            expect(Math.abs(postFilterHeader.hdrY - preFilterHeader.hdrY), 'Sticky header Y must stay stable after closing hotel filter').toBeLessThanOrEqual(2);
            expect(postFilterHeader.fabH, 'View Map button must not be clipped').toBeGreaterThanOrEqual(28);

            await page.locator('#btn-search-hotels').click();
            await page.locator('[data-keep-alive-tab="hotels"] .tp-results-region[aria-busy="false"]').waitFor({ state: 'visible' });
            await page.waitForTimeout(180);

            const postSearch = await page.evaluate(() => {
                const pane = document.querySelector<HTMLElement>('[data-keep-alive-tab="hotels"]');
                const toolbar = pane?.querySelector<HTMLElement>('.tp-hotels-toolbar');
                const chips = pane?.querySelector<HTMLElement>('.tp-hotel-filters');
                const summary = pane?.querySelector<HTMLElement>('[data-filter-summary="hotels"]');
                const firstCard = pane?.querySelector<HTMLElement>('.tp-hotel-card');
                const stickyHeader = document.querySelector<HTMLElement>('.tp-itinerary-sticky-header');
                const toolbarH = toolbar ? Math.round(toolbar.getBoundingClientRect().height) : 0;
                const chipsH = chips ? Math.round(chips.getBoundingClientRect().height) : 0;
                const headerH = stickyHeader ? Math.round(stickyHeader.getBoundingClientRect().height) : 0;
                const filterH = toolbarH + chipsH;
                const totalChromeH = headerH + filterH;
                return {
                    isCollapsed: Boolean(pane?.classList.contains('is-filter-collapsed')),
                    summaryVisible: Boolean(summary && summary.getBoundingClientRect().height > 20),
                    firstCardTop: firstCard ? Math.round(firstCard.getBoundingClientRect().top) : 999,
                    filterH,
                    headerH,
                    totalChromeH,
                    innerH: window.innerHeight
                };
            });

            expect(postSearch.isCollapsed, 'Hotels pane should auto-collapse filter after clicking Search on mobile').toBe(true);
            expect(postSearch.summaryVisible, 'Collapsed hotel summary bar must be visible').toBe(true);
            expect(postSearch.filterH, `Collapsed filter height (${postSearch.filterH}px) must be <= 96px`).toBeLessThanOrEqual(96);
            expect(postSearch.totalChromeH, `Header+filter chrome (${postSearch.totalChromeH}px) must be <= 42% of ${postSearch.innerH}px`).toBeLessThanOrEqual(Math.round(postSearch.innerH * 0.42));
            expect(postSearch.firstCardTop, 'First hotel card must be immediately visible in first fold').toBeLessThan(Math.round(postSearch.innerH * 0.65));
            await page.locator('[data-expand-filters="hotels"]').click();
            await expect(page.locator('[data-keep-alive-tab="hotels"]')).not.toHaveClass(/is-filter-collapsed/);

            // Verify left-edge Hotel 📍 direction popover & right-edge anchored popover stay 100% inside [12, 363] viewport
            const leftDirTrigger = page.locator('[data-keep-alive-tab="hotels"] .tp-hotel-card .tp-dir-more > summary').first();
            await leftDirTrigger.click();
            const leftDirPop = page.locator('[data-keep-alive-tab="hotels"] .tp-hotel-card .tp-dir-more[open] > .tp-dir-popover').first();
            await leftDirPop.waitFor({ state: 'visible' });
            const leftPopBox = await leftDirPop.boundingBox();
            expect(leftPopBox, 'Left-edge hotel 📍 popover must have boundingBox').not.toBeNull();
            expect(leftPopBox!.x, `Left-edge popover x (${leftPopBox!.x}) must be >= 12`).toBeGreaterThanOrEqual(12);
            expect(leftPopBox!.x + leftPopBox!.width, `Left-edge popover right (${leftPopBox!.x + leftPopBox!.width}) must be <= 363`).toBeLessThanOrEqual(vp.width - 12 + 0.5);
            expect(leftPopBox!.y, `Left-edge popover y (${leftPopBox!.y}) must be >= 12`).toBeGreaterThanOrEqual(12);
            expect(leftPopBox!.y + leftPopBox!.height, 'Left-edge popover must not overflow bottom').toBeLessThanOrEqual(vp.height - 12 + 0.5);
            const isLeftPopClipped = await leftDirPop.evaluate(el => el.scrollWidth > el.clientWidth + 1);
            expect(isLeftPopClipped, 'Left-edge popover must not clip link text').toBe(false);
            await page.keyboard.press('Escape');
            await expect(leftDirPop).toBeHidden();

            // Verify right-edge anchored popover clamps cleanly inside [12, 363] & flips when near viewport edges
            const rightEdgePopMetrics = await page.evaluate(() => {
                const details = document.querySelector<HTMLDetailsElement>('[data-keep-alive-tab="hotels"] .tp-hotel-card .tp-dir-more');
                const grp = details?.closest<HTMLElement>('.tp-hotel-compact-actions');
                if (!details || !grp) return null;
                const prevJustify = grp.style.justifyContent;
                grp.style.justifyContent = 'flex-end';
                details.open = true;
                details.dispatchEvent(new Event('toggle'));
                const pop = details.querySelector<HTMLElement>('.tp-dir-popover');
                const rect = pop?.getBoundingClientRect();
                const isClamped = Boolean(pop?.classList.contains('is-clamped'));
                details.open = false;
                details.dispatchEvent(new Event('toggle'));
                grp.style.justifyContent = prevJustify;
                return rect ? { x: rect.left, right: rect.right, y: rect.top, bottom: rect.bottom, isClamped } : null;
            });
            expect(rightEdgePopMetrics, 'Right-edge popover metrics must exist').not.toBeNull();
            expect(rightEdgePopMetrics!.isClamped, 'Right-edge popover must apply fixed viewport clamping').toBe(true);
            expect(rightEdgePopMetrics!.x, `Right-edge popover x (${rightEdgePopMetrics!.x}) must be >= 12`).toBeGreaterThanOrEqual(12);
            expect(rightEdgePopMetrics!.right, `Right-edge popover right (${rightEdgePopMetrics!.right}) must be <= 363`).toBeLessThanOrEqual(vp.width - 12 + 0.5);

            // Verify <trip-media-gallery> renders locked aspect-ratio topic placeholder with zero CLS on map detail popup
            await page.locator('#tp-tab-play').click();
            await page.locator('#btn-mobile-map-fab').click();
            await page.locator('[data-keep-alive-tab="play"] [data-pin-id]').first().waitFor({ state: 'visible' });
            await page.evaluate(() => {
                document.querySelector<HTMLButtonElement>('[data-keep-alive-tab="play"] [data-pin-id]')?.click();
            });
            const mgInfo = await page.evaluate(() => {
                const mg = document.querySelector<HTMLElement>('.tp-map-popup trip-media-gallery');
                const stage = mg?.querySelector<HTMLElement>('[data-mg-stage]');
                const sr = stage?.getBoundingClientRect();
                return {
                    exists: Boolean(mg),
                    state: mg?.getAttribute('state') || '',
                    stageW: sr ? Math.round(sr.width) : 0,
                    stageH: sr ? Math.round(sr.height) : 0,
                    cls: (window as unknown as { tpBudgetCls: number }).tpBudgetCls || 0
                };
            });
            expect(mgInfo.exists, 'Map detail popup must render <trip-media-gallery>').toBe(true);
            expect(['loading', 'loaded', 'fallback']).toContain(mgInfo.state);
            expect(mgInfo.stageW).toBeGreaterThan(180);
            expect(mgInfo.stageH).toBeGreaterThan(95);
            expect(mgInfo.cls, `CLS must stay ~0.00 (got ${mgInfo.cls})`).toBeLessThanOrEqual(0.005);
            await page.locator('#btn-map-close-popup').click();
            await page.locator('#btn-mobile-map-fab').click();

            // Verify Budget pill is visible and full-width on 375x812 and opens full-screen detailed budget breakdown
            const mobBudgetBtn = page.locator('#btn-toggle-budget-rail');
            await expect(mobBudgetBtn).toBeVisible();
            const isMobBudgetFullWidth = await page.evaluate(() => {
                const btn = document.querySelector<HTMLElement>('#btn-toggle-budget-rail');
                const parent = btn?.closest<HTMLElement>('.tp-tabs-right-cluster');
                if (!btn || !parent) return false;
                return btn.getBoundingClientRect().width >= parent.getBoundingClientRect().width * 0.9;
            });
            expect(isMobBudgetFullWidth, 'Budget & Checklist button must span full width on mobile < 768px').toBe(true);
            await mobBudgetBtn.click();
            await page.locator('#tp-budget-fs-dialog .tp-budget-detail-card').waitFor({ state: 'visible' });
            const budgetBox = await page.locator('#tp-budget-fs-dialog').boundingBox();
            expect(budgetBox?.width ?? 0).toBeGreaterThanOrEqual(vp.width - 2);
            expect(budgetBox?.height ?? 0).toBeGreaterThanOrEqual(vp.height - 2);
            await page.locator('#btn-budget-fs-close').click();
            await page.locator('#tp-budget-fs-dialog').waitFor({ state: 'hidden' });

            // Verify NotebookLM modal opens full-screen on 375x812 via <page-tools>
            await page.locator('#el-bottom-nav .nav-btn[data-act="tools"]').click();
            await page.locator('page-tools:not([hidden]) #tools-btn-notebook').waitFor({ state: 'visible' });
            await page.locator('#tools-btn-notebook').click();
            await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'visible' });
            const nbBox = await page.locator('#tp-notebook-bridge-dialog').boundingBox();
            expect(nbBox?.width ?? 0).toBeGreaterThanOrEqual(vp.width - 2);
            expect(nbBox?.height ?? 0).toBeGreaterThanOrEqual(vp.height - 2);
            await page.locator('#btn-nb-close').click();
        });
    }
});
