import { expect, test } from './fixtures/v8-coverage.fixture';
import type { Page } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';
import { assertPlaceActionsInScope, installClipboardSpy } from './fixtures/place-actions-audit.helper';
import { assertItineraryDailyPriceSync } from './fixtures/itinerary-price-audit.helper';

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

async function navigateToPage(page: Page, target: 'home' | 'planner' | 'timeline' | 'tools', isCompact: boolean): Promise<void> {
    if (isCompact) {
        await page.evaluate((act) => {
            document.querySelector('#el-bottom-nav')?.shadowRoot?.querySelector<HTMLButtonElement>(`[data-act="${act}"]`)?.click();
        }, target);
    } else {
        await page.locator(`#btn-nav-${target}`).click();
    }
}

async function assertCleanLayout(page: Page, label: string): Promise<void> {
    const metrics = await page.evaluate(() => {
        const counts = new Map<string, number>();
        document.querySelectorAll<HTMLElement>('[id]').forEach(el => {
            if (!el.id) return;
            counts.set(el.id, (counts.get(el.id) || 0) + 1);
        });
        const duplicateIds = Array.from(counts.entries()).filter(([, c]) => c > 1).map(([id, c]) => `${id}(x${c})`);
        return {
            scrollW: document.documentElement.scrollWidth,
            clientW: document.documentElement.clientWidth,
            duplicateIds
        };
    });
    expect(metrics.scrollW, `${label}: horizontal overflow ${metrics.scrollW} > ${metrics.clientW}`).toBeLessThanOrEqual(metrics.clientW + 1);
    expect(metrics.duplicateIds, `${label}: duplicate DOM IDs ${metrics.duplicateIds.join(', ')}`).toEqual([]);
}

test.describe('Full-Site Audit Gate (4 Independent Pages, Guide 503 Guard, Clean Search, TEST ENV Telemetry)', () => {
    test.beforeEach(async ({ context, page }) => {
        await installClipboardSpy(page);
        await context.route('**/sw-register.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await mockExternalNetwork(page);
        await context.route('**/api/hotels**', route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ok: true, hotels: createShanghaiTrip().hotels })
        }));
        await context.route('**/api/map-tile/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }));
        await context.route(/^https:\/\//i, route => {
            if (route.request().resourceType() === 'image' || /\.(jpg|jpeg|png|webp)(\?|$)/i.test(route.request().url())) {
                return route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
            }
            return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
        });
    });

    for (const { lang, scheme } of VARIANTS) {
        test(`scans all 4 pages, Guide button, NotebookLM, tabs & Schedule/Map with 0 errors and 0 warnings (${lang}/${scheme})`, async ({ page, context }) => {
            const vp = page.viewportSize() ?? { width: 1440, height: 900 };
            const isCompact = vp.width <= 920;

            await page.route(/^https:\/\//i, route => {
                if (route.request().resourceType() === 'image' || /\.(jpg|jpeg|png|webp)(\?|$)/i.test(route.request().url())) {
                    return route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
                }
                return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
            });
            await page.route('**/api/hotels**', route => route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ ok: true, hotels: createShanghaiTrip().hotels })
            }));

            const consoleErrors: string[] = [];
            const consoleWarnings: string[] = [];
            const pageErrors: string[] = [];
            const webErrors: string[] = [];
            const httpErrors: string[] = [];

            page.on('console', msg => {
                if (msg.type() === 'error') consoleErrors.push(msg.text());
                if (msg.type() === 'warning') consoleWarnings.push(msg.text());
            });
            page.on('pageerror', err => pageErrors.push(err.message));
            context.on('weberror', err => webErrors.push(err.error().message));
            page.on('response', res => {
                const url = res.url();
                if (res.status() >= 400) {
                    httpErrors.push(`${res.status()} ${url}`);
                }
            });

            await page.goto('/#home');
            const seedPlan = createShanghaiTrip({ stress: false });
            if (seedPlan.hotels[0]) {
                seedPlan.hotels[0].name = 'MetropoloNanjingHotelTheBund';
                seedPlan.hotels[0].address = 'Shanghai';
                seedPlan.hotels[0].area = '';
                seedPlan.hotels.push({
                    ...seedPlan.hotels[0],
                    id: 'ht-sh-peninsula-cjk',
                    selected: false,
                    name: '王府半岛酒店',
                    address: 'Jinyu Hutong, 王府井社区, Quận Đông Thành',
                    area: '东城区',
                    estimatedNightlyVnd: 4100000,
                    totalEstimatedVnd: 12300000
                });
            }
            const firstPlay = seedPlan.places.find(p => p.category === 'play');
            if (firstPlay) {
                firstPlay.name = '荷花市场';
                firstPlay.address = 'Hehua Market, 王府井社区, Quận Đông Thành';
                firstPlay.area = '西城区';
                delete firstPlay.bilingual;
            }
            await seedTrips(page, [seedPlan]);
            await page.evaluate(async ({ l, s }) => {
                localStorage.setItem('tp_lang_v1', l);
                localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({
                    theme: 'default-theme',
                    layout: 'topbar',
                    colorScheme: s,
                    imageQuality: 'balanced',
                    imageTimeoutMs: 5000,
                    importProgressDefault: 'expanded'
                }));
                if ('serviceWorker' in navigator) {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(regs.map(r => r.unregister()));
                }
            }, { l: lang, s: scheme });
            await page.reload();
            await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });

            // 1. Verify TEST ENV telemetry is active & Trips search input is clean (zero data:image/svg+xml)
            const bootInfo = await page.evaluate(() => {
                const inp = document.querySelector<HTMLInputElement>('#tp-hist-search');
                const telemetry = (window as unknown as { tpTestTelemetry?: { isEnabled: boolean; entries: unknown[] } }).tpTestTelemetry;
                return {
                    searchVal: inp?.value ?? '',
                    hasTelemetry: Boolean(telemetry?.isEnabled),
                    telemetryCount: telemetry?.entries?.length ?? 0,
                    hasFourPages: Boolean(
                        document.querySelector('app-router')
                        && document.querySelector('page-trips')
                        && document.querySelector('page-planner')
                        && document.querySelector('page-itinerary')
                        && document.querySelector('page-tools')
                    )
                };
            });
            expect(bootInfo.hasFourPages, 'All 4 page elements + <app-router> must exist').toBe(true);
            expect(bootInfo.hasTelemetry, 'TEST ENV structured telemetry must be active').toBe(true);
            expect(bootInfo.telemetryCount).toBeGreaterThan(0);
            expect(bootInfo.searchVal).toBe('');
            expect(bootInfo.searchVal).not.toContain('data:image/svg+xml');

            // Verify Header left cluster (Du Hí / Live / [TEST ENV] / ?) has ZERO overlap & borderless '?' button
            const headerAudit = await page.evaluate(() => {
                const env = document.querySelector<HTMLElement>('#tp-env-badge')?.getBoundingClientRect();
                const guideEl = document.querySelector<HTMLElement>('#btn-guide');
                const guide = guideEl?.getBoundingClientRect();
                const guideQ = document.querySelector<HTMLElement>('#btn-guide .tp-guide-q');
                const net = document.querySelector<HTMLElement>('#tp-net-badge')?.getBoundingClientRect();
                const intersects = (a?: DOMRect, b?: DOMRect) => Boolean(a && b && a.width > 0 && b.width > 0 && !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1));
                const gcs = guideEl ? getComputedStyle(guideEl) : null;
                const qcs = guideQ ? getComputedStyle(guideQ) : null;
                return {
                    envGuide: intersects(env, guide), netGuide: intersects(net, guide), envNet: intersects(env, net),
                    guideBorderW: gcs?.borderTopWidth || '',
                    guideBg: gcs?.backgroundColor || '',
                    qBg: qcs?.backgroundColor || '',
                    guideW: Math.round(guide?.width ?? 0),
                    guideH: Math.round(guide?.height ?? 0)
                };
            });
            expect({ envGuide: headerAudit.envGuide, netGuide: headerAudit.netGuide, envNet: headerAudit.envNet }, 'Header badges and Guide button must never overlap').toEqual({ envGuide: false, netGuide: false, envNet: false });
            expect(headerAudit.guideBorderW, 'Guide button must render a visible border pill').not.toBe('0px');
            expect(headerAudit.guideBg, 'Guide button must render a visible pill surface').not.toMatch(/rgba\(0,\s*0,\s*0,\s*0\)|transparent/);
            expect(headerAudit.qBg, 'Guide ? SVG icon must have no filled inner circle').toMatch(/rgba\(0,\s*0,\s*0,\s*0\)|transparent/);
            if (isCompact) {
                expect(headerAudit.guideW).toBeGreaterThanOrEqual(44);
                expect(headerAudit.guideH).toBeGreaterThanOrEqual(44);
            }

            // Attempt injecting raw SVG data URI into search input -> must auto-sanitize to empty string
            await page.locator('#tp-hist-search').fill('data:image/svg+xml;charset=utf-8,%3Csvg%3E');
            await expect(page.locator('#tp-hist-search')).toHaveValue('');
            await assertCleanLayout(page, `page-trips-${lang}-${scheme}`);

            // 2. Click "Hướng dẫn" button -> opens cleanly with zero 503 chunk error
            await page.locator('#btn-guide').click();
            await page.locator('#tp-guide-root').waitFor({ state: 'visible' });
            await page.locator('.tp-guide-close[data-guide-act="close"]').click();
            await page.locator('#tp-guide-root').waitFor({ state: 'hidden' });

            // 3. Open <page-planner>: verify all 5 steps (Transport..Build Schedule) + | Guide & Sources
            await page.locator('[data-open-id]').first().click();
            await page.locator('page-planner:not([hidden]) #tp-tab-flights').waitFor({ state: 'visible' });
            const plannerTabs = await page.locator('page-planner trip-plan-tabs button[data-tab]').evaluateAll(els =>
                els.map(el => el.getAttribute('data-tab'))
            );
            expect(plannerTabs).toEqual(['flights', 'hotels', 'food', 'play', 'map', 'sources']);
            await expect(page.locator('page-planner trip-plan-tabs .tp-tabs-divider')).toBeVisible();

            for (const tabSel of ['#tp-tab-flights', '#tp-tab-hotels', '#tp-tab-food', '#tp-tab-play', '#tp-tab-map', '#tp-tab-sources']) {
                await page.locator(`page-planner ${tabSel}`).click();
                await page.waitForTimeout(40);
                await assertCleanLayout(page, `page-planner-${tabSel}-${lang}-${scheme}`);
            }

            // Verify zero double horizontal borders below step tabs 1..4 & Budget trigger works on all viewports
            const tabBorderWidth = await page.evaluate(() => getComputedStyle(document.querySelector('page-planner .tp-tabs')!).borderBottomWidth);
            expect(tabBorderWidth, 'Step tabs must not render a duplicate second horizontal border').toBe('0px');
            const budgetBtn = page.locator('page-planner #btn-toggle-budget-rail');
            await expect(budgetBtn).toBeVisible();
            await expect(page.locator('page-planner #tp-budget-rail')).toBeHidden();
            await budgetBtn.click();
            await page.locator('page-planner #tp-budget-fs-dialog .tp-budget-detail-card').waitFor({ state: 'visible' });
            await page.locator('page-planner #btn-budget-fs-close').click();
            await page.locator('page-planner #tp-budget-fs-dialog').waitFor({ state: 'hidden' });

            // 3b. Verify flight time-slot counts match rendered cards and "All times" resets cleanly
            await page.locator('page-planner #tp-tab-flights').click();
            await page.locator('page-planner .tp-flight-search-bar').waitFor({ state: 'visible' });
            const flightTimeCheck = await page.evaluate(() => {
                const sel = document.querySelector<HTMLSelectElement>('page-planner #tp-flight-time-select');
                const opts = sel ? Array.from(sel.options).map(o => ({ value: o.value, text: o.textContent || '' })) : [];
                const totalCards = document.querySelectorAll('page-planner .tp-gf-list > li').length;
                return { opts, totalCards };
            });
            expect(flightTimeCheck.opts.some(o => o.value === 'all'), 'Flight time filter must offer "all" option').toBe(true);
            if (vp.width >= 1024 && flightTimeCheck.totalCards > 0) {
                const nonZeroOpt = flightTimeCheck.opts.find(o => o.value !== 'all' && /\(([1-9]\d*)\)/.test(o.text));
                if (nonZeroOpt) {
                    const expectedCount = Number((/\((\d+)\)/.exec(nonZeroOpt.text) || [0, 0])[1]);
                    const trigger = page.locator('page-planner #tp-flight-time-select').locator('xpath=ancestor::div[contains(@class,"tp-cselect-wrap")]//button[contains(@class,"tp-cselect-trigger")]');
                    await trigger.click();
                    await page.locator(`page-planner .tp-cselect-menu:not([hidden]) .tp-cselect-opt[data-cval="${nonZeroOpt.value}"]`).click();
                    const filteredCards = await page.locator('page-planner .tp-gf-list > li').count();
                    expect(filteredCards, `Time slot ${nonZeroOpt.value} count must match rendered flight cards`).toBe(Math.min(expectedCount, 8));
                    await trigger.click();
                    await page.locator('page-planner .tp-cselect-menu:not([hidden]) .tp-cselect-opt[data-cval="all"]').click();
                    const resetCards = await page.locator('page-planner .tp-gf-list > li').count();
                    expect(resetCards, 'Selecting "all" (Mọi khung giờ) must restore all flight cards').toBe(flightTimeCheck.totalCards);
                }
            }

            // Verify Hotel tab splits PascalCase, localizes CJK names/areas, enriches address, Copy works, and filters preserve header stability
            await page.locator('page-planner #tp-tab-hotels').click();
            await page.locator('page-planner .tp-hotel-card').first().waitFor({ state: 'visible' });
            const hotelCheck = await page.evaluate(() => {
                const titles = Array.from(document.querySelectorAll<HTMLElement>('page-planner .tp-hotel-name-h')).map(el => el.textContent?.trim() || '');
                const locs = Array.from(document.querySelectorAll<HTMLElement>('page-planner .tp-hotel-loc')).map(el => el.textContent?.replace(/^📍\s*/, '').trim() || '');
                const copyAttrs = Array.from(document.querySelectorAll<HTMLButtonElement>('page-planner .tp-hotel-card [data-copy-addr]')).map(b => b.dataset.copyAddr || '');
                return {
                    hasConcatenatedTitle: titles.some(t => /[a-z][A-Z][a-z]+[A-Z]/.test(t)),
                    hasSpacedMetropolo: titles.some(t => t.includes('Metropolo Nanjing Hotel The Bund')),
                    hasLocalizedPeninsula: titles.some(t => t.includes('The Peninsula')),
                    hasLocalizedCommunity: locs.some(l => l.includes('Vương Phủ Tỉnh') || l.includes('Wangfujing Community')),
                    firstLoc: locs[0] || '',
                    firstCopy: copyAttrs[0] || ''
                };
            });
            expect(hotelCheck.hasConcatenatedTitle, 'Hotel titles must not remain concatenated PascalCase').toBe(false);
            expect(hotelCheck.hasSpacedMetropolo, 'MetropoloNanjingHotelTheBund must be split with spaces').toBe(true);
            expect(hotelCheck.hasLocalizedPeninsula, 'CJK hotel 王府半岛酒店 must be localized').toBe(true);
            expect(hotelCheck.hasLocalizedCommunity, 'CJK district 王府井社区 must be localized').toBe(true);
            expect(hotelCheck.firstLoc.toLowerCase(), 'Hotel address must be enriched beyond bare city').not.toBe('shanghai');
            expect(hotelCheck.firstCopy).toContain('Metropolo Nanjing Hotel The Bund');
            await assertPlaceActionsInScope(page, 'page-planner [data-keep-alive-tab="hotels"] .tp-hotel-card', `hotels-${lang}-${scheme}`, { shouldCheckPopoverClamp: true, expectHotelStayUrl: true });

            // Verify clicking Hotel filter keeps header visible and stable without clipping/overflow
            await page.evaluate(() => window.scrollTo(0, 0));
            const headerBeforeFilter = await page.locator('page-planner trip-header-bar .tp-trip-sticky-bar').boundingBox();
            if (vp.width >= 1200) {
                const sidebarStarBtn = page.locator('page-planner [data-keep-alive-tab="hotels"] .tp-list-sidebar [data-hotel-star]').first();
                await sidebarStarBtn.click();
                await sidebarStarBtn.click();
            } else if (vp.width >= 744) {
                const tabletDrawerSummary = page.locator('page-planner #tp-hotel-tablet-filter-drawer > summary');
                await tabletDrawerSummary.scrollIntoViewIfNeeded();
                await tabletDrawerSummary.click();
                await expect(page.locator('page-planner #tp-hotel-tablet-filter-drawer')).toHaveAttribute('open', '');
                await page.locator('page-planner #tp-hotel-tablet-filter-drawer .tp-fs-done-btn').click();
            } else {
                const budgetPopSummary = page.locator('page-planner #tp-hotel-budget-pop > summary');
                await budgetPopSummary.scrollIntoViewIfNeeded();
                await budgetPopSummary.click();
                await expect(page.locator('page-planner #tp-hotel-budget-pop')).toHaveAttribute('open', '');
                await page.locator('page-planner #tp-hotel-budget-pop .tp-fs-back-btn').click();
            }
            const headerAfterFilter = await page.locator('page-planner trip-header-bar .tp-trip-sticky-bar').boundingBox();
            expect(headerAfterFilter && headerBeforeFilter && Math.abs(headerAfterFilter.y - headerBeforeFilter.y) <= 2, `Header bar must stay at stable Y after opening/closing hotel filter (before=${headerBeforeFilter?.y}, after=${headerAfterFilter?.y})`).toBe(true);
            await assertCleanLayout(page, `page-planner-hotel-filter-${lang}-${scheme}`);

            // Verify NotebookLM trigger moved out of planner header into <page-tools> first group
            expect(await page.locator('page-planner [data-open-notebook]').count(), 'Planner header must not duplicate NotebookLM button').toBe(0);
            await navigateToPage(page, 'tools', isCompact);
            await page.locator('page-tools:not([hidden]) #tools-btn-notebook').waitFor({ state: 'visible' });
            await page.locator('page-tools #tools-btn-notebook').click();
            await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'visible' });
            await page.locator('#btn-nb-close').click();
            await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'hidden' });
            await navigateToPage(page, 'planner', isCompact);
            await page.locator('page-planner:not([hidden])').waitFor({ state: 'visible' });

            // Verify Food tab uses <trip-place-card> + <trip-place-actions> with canonical English Copy & Google Maps URL
            await page.locator('page-planner #tp-tab-food').click();
            await page.locator('page-planner [data-keep-alive-tab="food"] trip-place-card').first().waitFor({ state: 'visible' });
            if (vp.width <= 900) {
                const foodFrame = await page.locator('page-planner [data-keep-alive-tab="food"] .tp-atlas-frame').boundingBox();
                const foodSidebar = await page.locator('page-planner [data-keep-alive-tab="food"] .tp-atlas-sidebar').boundingBox();
                expect(foodFrame && foodSidebar && foodSidebar.width >= foodFrame.width * 0.85, `Tablet/Mobile Food list must span full width (got ${Math.round(foodSidebar?.width ?? 0)}/${Math.round(foodFrame?.width ?? 0)})`).toBe(true);
            }
            await assertPlaceActionsInScope(page, 'page-planner [data-keep-alive-tab="food"] trip-place-card', `food-${lang}-${scheme}`, { shouldCheckPopoverClamp: true, expectHotelStayUrl: false });

            // Verify Play tab localized name + selected button active teal color (not gray/disabled) + map lang attribute
            await page.locator('page-planner #tp-tab-play').click();
            const playPickBtn = page.locator('page-planner [data-keep-alive-tab="play"] [data-place-pick]').first();
            await playPickBtn.waitFor({ state: 'visible' });
            await assertPlaceActionsInScope(page, 'page-planner [data-keep-alive-tab="play"] trip-place-card', `play-${lang}-${scheme}`, { expectHotelStayUrl: false });
            if ((await playPickBtn.getAttribute('aria-pressed')) !== 'true') await playPickBtn.click();
            await playPickBtn.hover().catch(() => {});
            const playCheck = await page.evaluate(() => {
                const btn = document.querySelector<HTMLButtonElement>('page-planner [data-keep-alive-tab="play"] [data-place-pick][aria-pressed="true"]');
                const cs = btn ? getComputedStyle(btn) : null;
                const names = Array.from(document.querySelectorAll<HTMLElement>('page-planner [data-keep-alive-tab="play"] .tp-place-name')).map(el => el.textContent?.trim() || '');
                const mapLang = document.querySelector<HTMLElement>('page-planner [data-keep-alive-tab="play"] .tp-map-stage')?.dataset.mapLang || '';
                return {
                    hasSelectedClass: Boolean(btn?.classList.contains('is-selected') && btn?.classList.contains('btn-accent')),
                    bg: cs?.backgroundColor || '',
                    color: cs?.color || '',
                    hasLocalizedHehua: names.some(n => n.includes('Chợ Hà Hoa') || n.includes('Hehua Market')),
                    mapLang
                };
            });
            expect(playCheck.hasSelectedClass, 'Play picked button must have btn-accent + is-selected classes').toBe(true);
            expect(playCheck.bg, 'Play picked button must render active teal background, not light gray').not.toMatch(/rgb\(238,\s*234,\s*225\)|rgb\(255,\s*255,\s*255\)|rgba\(0,\s*0,\s*0,\s*0\)/);
            expect(playCheck.hasLocalizedHehua, 'CJK play place 荷花市场 must be localized').toBe(true);
            expect(playCheck.mapLang, 'Map stage must reflect active language').toBe(lang);

            // Live VI <-> EN language switch updates both localized place labels and map language immediately
            const toggledLang = lang === 'vi' ? 'en' : 'vi';
            await page.evaluate(() => { document.getElementById('btn-lang')?.click(); });
            await page.waitForTimeout(80);
            const toggledCheck = await page.evaluate(() => {
                const names = Array.from(document.querySelectorAll<HTMLElement>('page-planner [data-keep-alive-tab="play"] .tp-place-name')).map(el => el.textContent?.trim() || '');
                const mapLang = document.querySelector<HTMLElement>('page-planner [data-keep-alive-tab="play"] .tp-map-stage')?.dataset.mapLang || '';
                return { names, mapLang };
            });
            expect(toggledCheck.mapLang, 'Live language switch must update map stage language').toBe(toggledLang);
            if (toggledLang === 'vi') {
                expect(toggledCheck.names.some(n => n.includes('Chợ Hà Hoa')), 'Switching to VI must render Vietnamese place title').toBe(true);
            } else {
                expect(toggledCheck.names.some(n => n.includes('Hehua Market') && !n.includes('Chợ Hà Hoa')), 'Switching to EN must render English place title').toBe(true);
            }
            // Restore variant language before continuing
            await page.evaluate(() => { document.getElementById('btn-lang')?.click(); });
            await page.waitForTimeout(80);

            await page.locator('page-planner [data-next-tab="map"]').click();
            await page.locator('page-planner [data-keep-alive-tab="map"]:not([hidden]) #btn-map-apply').waitFor({ state: 'visible' });
            await expect(page.locator('page-planner selection-summary-strip')).toBeVisible();
            await assertPlaceActionsInScope(page, 'page-planner [data-keep-alive-tab="map"] trip-place-card', `step5-map-${lang}-${scheme}`);
            await page.locator('page-planner #btn-map-apply').click();
            await page.locator('page-itinerary:not([hidden])').waitFor({ state: 'visible' });

            // 4. Verify <page-itinerary> has 2 full-width tabs (Days / Sources) + full-width Budget & Checklist bar + single-row day pills
            const itineraryTabs = await page.locator('page-itinerary trip-plan-tabs button[data-tab]').evaluateAll(els =>
                els.map(el => el.getAttribute('data-tab'))
            );
            expect(itineraryTabs).toEqual(['days', 'sources']);
            const tabsAndBudgetGeometry = await page.evaluate(() => {
                const group = document.querySelector<HTMLElement>('page-itinerary trip-plan-tabs .tp-tabs-group-main');
                const budgetBar = document.querySelector<HTMLElement>('page-itinerary #btn-toggle-budget-rail');
                const gRect = group?.getBoundingClientRect();
                const bRect = budgetBar?.getBoundingClientRect();
                return {
                    groupW: Math.round(gRect?.width ?? 0),
                    vpW: window.innerWidth,
                    topDelta: Math.abs((gRect?.top ?? 0) - (bRect?.top ?? 0)),
                    visibleBudgetBtns: Array.from(document.querySelectorAll<HTMLElement>('page-itinerary #btn-toggle-budget-rail')).filter(el => el.offsetParent !== null).length
                };
            });
            expect(tabsAndBudgetGeometry.visibleBudgetBtns, 'Strictly 1 visible Budget & Checklist button on #timeline').toBe(1);
            if (vp.width >= 768) {
                expect(tabsAndBudgetGeometry.groupW, 'Timeline tab group must stay compact (< 50% viewport width)').toBeLessThan(tabsAndBudgetGeometry.vpW * 0.5);
                expect(tabsAndBudgetGeometry.topDelta, 'Timeline tabs and Budget pill must sit on the same row').toBeLessThanOrEqual(6);
            }

            const isDayStripSingleRow = await page.evaluate(() => {
                const pills = Array.from(document.querySelectorAll<HTMLElement>('page-itinerary .tp-tl-day-strip .tp-day-card-pill'));
                if (pills.length < 2) return true;
                const firstTop = Math.round(pills[0].getBoundingClientRect().top);
                return pills.every(p => Math.abs(Math.round(p.getBoundingClientRect().top) - firstTop) <= 2);
            });
            expect(isDayStripSingleRow, 'Itinerary day pills must stay aligned on a single horizontal row').toBe(true);

            // 4a. Verify 0 VND delta between visible block costs, day header total, and day pills in group & perPerson modes
            await assertItineraryDailyPriceSync(page, `full-site-audit-${lang}-${scheme}`);

            // 4b. Verify inline Weather badge sits inside .tp-trip-summary-meta after local clock with underline and opens 100dvh <trip-fullscreen-view>
            const wxTrigger = page.locator('page-itinerary trip-header-bar .tp-wx-inline-trigger');
            await expect(wxTrigger).toBeVisible();
            const wxMetaInfo = await page.evaluate(() => {
                const btn = document.querySelector<HTMLElement>('page-itinerary trip-header-bar .tp-wx-inline-trigger');
                const meta = btn?.closest('.tp-trip-summary-meta');
                const textEl = btn?.querySelector<HTMLElement>('.tp-wx-inline-text');
                const guideBtn = document.querySelector<HTMLElement>('#btn-guide');
                return {
                    isInMetaRow: Boolean(meta),
                    hasUnderline: textEl ? getComputedStyle(textEl).textDecorationLine.includes('underline') : false,
                    guideBorderW: guideBtn ? getComputedStyle(guideBtn).borderTopWidth : '0px',
                    hasKeylessCartoTile: Array.from(document.querySelectorAll<HTMLImageElement>('img.tp-map-tile')).some(img => {
                        const s = `${img.src || ''} ${img.dataset.tileSrc || ''} ${img.dataset.tileFallback || ''}`;
                        return s.includes('cartocdn.com') && !s.includes('key=');
                    })
                };
            });
            expect(wxMetaInfo.isInMetaRow, 'Weather trigger must sit inside .tp-trip-summary-meta after local clock').toBe(true);
            expect(wxMetaInfo.hasUnderline, 'Inline weather text must be underlined as an interactive button').toBe(true);
            expect(wxMetaInfo.guideBorderW, 'Guide button must render a visible border').not.toBe('0px');
            expect(wxMetaInfo.hasKeylessCartoTile, 'Map tiles must never reference keyless cartocdn.com').toBe(false);
            const wxTriggerBox = await wxTrigger.boundingBox();
            expect(wxTriggerBox && wxTriggerBox.x >= 0 && wxTriggerBox.x + wxTriggerBox.width <= vp.width + 1, 'Weather trigger must stay fully inside viewport width').toBe(true);
            await wxTrigger.click();
            const wxDialog = page.locator('page-itinerary #tp-wx-fs-dialog');
            await expect(wxDialog).toBeVisible();
            const wxDlgBox = await wxDialog.boundingBox();
            const docClientW = await page.evaluate(() => document.documentElement.clientWidth);
            expect(wxDlgBox?.width ?? 0, 'Fullscreen weather view must span full layout width').toBeGreaterThanOrEqual(docClientW - 2);
            expect(wxDlgBox?.height ?? 0, 'Fullscreen weather view must span full viewport height').toBeGreaterThanOrEqual(vp.height - 2);
            await expect(wxDialog.locator('.tp-wx-fs-cities')).toBeVisible();
            await expect(wxDialog.locator('.tp-wx-bar-track').first()).toBeVisible();
            await expect(wxDialog.locator('.tp-wx-packing-box')).toBeVisible();
            await wxDialog.locator('#btn-wx-fs-close').click();
            await expect(wxDialog).toBeHidden();

            const dayWxTrigger = page.locator('page-itinerary .tp-day-wx-trigger').first();
            await expect(dayWxTrigger).toBeVisible();
            await dayWxTrigger.click();
            await expect(page.locator('page-itinerary .tp-day-wx-slot').first()).toBeVisible();
            await dayWxTrigger.click();

            if (vp.width <= 430) {
                const itineraryChrome = await page.evaluate(() => {
                    const hdr = document.querySelector<HTMLElement>('page-itinerary .tp-itinerary-sticky-header');
                    return { h: hdr ? Math.round(hdr.getBoundingClientRect().height) : 0, innerH: window.innerHeight };
                });
                expect(itineraryChrome.h, `Itinerary sticky header (${itineraryChrome.h}px) must stay <= 42% of ${itineraryChrome.innerH}px`).toBeLessThanOrEqual(Math.round(itineraryChrome.innerH * 0.42));
            }

            // Verify no bottom Save button on <page-itinerary>; on Desktop #timeline opens in simultaneous 4:6 Split-Map (clicking item focuses map, List Mode opens Detail Drawer); on Tablet/Mobile clicking title opens Detail Drawer without jumping map
            expect(await page.locator('page-itinerary [data-tl-save-plan]').count(), 'Timeline must not show bottom Save button').toBe(0);
            const isDesktopTl = vp.width >= 1200;
            const tlTitle = page.locator('page-itinerary .tp-vtl-item[data-tl-place-id] .tp-slot-title-static').first();
            const tlDrawer = page.locator('page-itinerary #tp-place-detail-drawer');
            if (isDesktopTl) {
                await expect(page.locator('page-itinerary .tp-tl-main-pair.is-desktop-split')).toBeVisible();
                await tlTitle.click();
                await page.locator('page-itinerary #el-timeline-map .tp-map-popup').first().waitFor({ state: 'visible', timeout: 5_000 });
                await assertPlaceActionsInScope(page, 'page-itinerary .tp-map-popup', `map-popup-${lang}-${scheme}`);
                await page.locator('page-itinerary [data-exit-split-map="days"]').click();
                await expect(page.locator('page-itinerary .tp-tl-main-pair.is-desktop-list')).toBeVisible();
                await tlTitle.click();
                await expect(tlDrawer).toBeVisible();
                await tlDrawer.locator('#btn-detail-drawer-close').click();
                await expect(tlDrawer).toBeHidden();
                await assertPlaceActionsInScope(page, 'page-itinerary .tp-vtl-item[data-tl-place-id]', `timeline-${lang}-${scheme}`, { shouldCheckPopoverClamp: true, expectHotelStayUrl: false });
                await page.locator('page-itinerary .tp-vtl-item[data-tl-place-id] .tp-btn-locate-map[data-tl-focus-id]').first().click();
                await page.locator('page-itinerary .tp-map-popup').first().waitFor({ state: 'visible', timeout: 5_000 });
            } else {
                await tlTitle.click();
                await expect(tlDrawer).toBeVisible();
                if (isCompact) {
                    await expect(page.locator('page-itinerary [data-tl-pane="schedule"]')).toHaveAttribute('aria-selected', 'true');
                } else {
                    await expect(page.locator('page-itinerary .tp-map-popup')).toHaveCount(0);
                }
                await tlDrawer.locator('#btn-detail-drawer-close').click();
                await expect(tlDrawer).toBeHidden();
                await assertPlaceActionsInScope(page, 'page-itinerary .tp-vtl-item[data-tl-place-id]', `timeline-${lang}-${scheme}`, { shouldCheckPopoverClamp: true, expectHotelStayUrl: false });
                const tlFocusBtn = page.locator('page-itinerary .tp-vtl-item[data-tl-place-id] .tp-btn-locate-map[data-tl-focus-id]').first();
                await tlFocusBtn.click();
                const popupCard = page.locator('page-itinerary .tp-map-popup');
                await popupCard.first().waitFor({ state: 'visible', timeout: 5_000 });
                await assertPlaceActionsInScope(page, 'page-itinerary .tp-map-popup', `map-popup-${lang}-${scheme}`);
                if (isCompact) {
                    await page.locator('page-itinerary [data-tl-pane="schedule"]').click();
                }
            }
            for (const tlTab of ['#tp-tab-days', '#tp-tab-sources']) {
                await page.locator(`page-itinerary ${tlTab}`).click();
                await page.waitForTimeout(40);
                await assertCleanLayout(page, `page-itinerary-${tlTab}-${lang}-${scheme}`);
            }
            const budgetToggleBtn = page.locator('page-itinerary #btn-toggle-budget-rail');
            await expect(budgetToggleBtn).toBeVisible();
            await budgetToggleBtn.click();
            await page.locator('#tp-budget-fs-dialog').waitFor({ state: 'visible' });
            await assertCleanLayout(page, `page-itinerary-budget-dialog-${lang}-${scheme}`);
            await page.locator('#btn-budget-fs-close').click();
            await page.locator('#tp-budget-fs-dialog').waitFor({ state: 'hidden' });

            // 5. Navigate to <page-tools> full-page screen & verify controls
            await navigateToPage(page, 'tools', isCompact);
            await page.locator('page-tools:not([hidden]) .tp-tools-page').waitFor({ state: 'visible' });
            await assertCleanLayout(page, `page-tools-${lang}-${scheme}`);

            // Toggle image timeout inside <page-tools>
            await page.locator('page-tools [data-sheet-act="image-timeout"][data-sheet-val="3000"]').click();
            await expect(page.locator('page-tools [data-sheet-act="image-timeout"][data-sheet-val="3000"]')).toHaveClass(/is-active/);

            // Return to <page-trips> and confirm Keep-Alive & telemetry events recorded
            await navigateToPage(page, 'home', isCompact);
            await page.locator('page-trips:not([hidden]) .tp-hist-card').first().waitFor({ state: 'visible' });
            await assertCleanLayout(page, `page-trips-return-${lang}-${scheme}`);

            const telemetrySnap = await page.evaluate(() => {
                const snap = (window as unknown as { tpTestTelemetry?: { entries: Array<{ event: string }>; warnings: string[]; errors: string[] } }).tpTestTelemetry;
                return {
                    events: [...new Set((snap?.entries || []).map(e => e.event))],
                    warnings: [...(snap?.warnings || [])],
                    errors: [...(snap?.errors || [])]
                };
            });
            expect(telemetrySnap.events).toContain('page:enter');
            expect(telemetrySnap.events).toContain('tab:switch');
            expect(telemetrySnap.events).toContain('net:chunk');
            expect(telemetrySnap.events).toContain('perf:patch');
            expect(telemetrySnap.warnings, `[TEST-TELEMETRY] warnings: ${telemetrySnap.warnings.join(' | ')}`).toEqual([]);
            expect(telemetrySnap.errors, `[TEST-TELEMETRY] errors: ${telemetrySnap.errors.join(' | ')}`).toEqual([]);

            expect(httpErrors, `HTTP >= 400 errors: ${httpErrors.join(' | ')}`).toEqual([]);
            expect(pageErrors, `Uncaught pageerrors: ${pageErrors.join(' | ')}`).toEqual([]);
            expect(webErrors, `Context weberrors: ${webErrors.join(' | ')}`).toEqual([]);
            expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
            expect(consoleWarnings, `Console warnings: ${consoleWarnings.join(' | ')}`).toEqual([]);
        });
    }
});
