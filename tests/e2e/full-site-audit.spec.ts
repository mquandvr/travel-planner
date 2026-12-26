import { expect, test } from './fixtures/v8-coverage.fixture';
import type { Page } from '@playwright/test';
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

            // Verify Header left cluster (Du Hí / Live / [TEST ENV] / ?) has ZERO boundingBox overlap
            const headerOverlap = await page.evaluate(() => {
                const env = document.querySelector<HTMLElement>('#tp-env-badge')?.getBoundingClientRect();
                const guide = document.querySelector<HTMLElement>('#btn-guide')?.getBoundingClientRect();
                const net = document.querySelector<HTMLElement>('#tp-net-badge')?.getBoundingClientRect();
                const intersects = (a?: DOMRect, b?: DOMRect) => Boolean(a && b && a.width > 0 && b.width > 0 && !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1));
                return { envGuide: intersects(env, guide), netGuide: intersects(net, guide), envNet: intersects(env, net) };
            });
            expect(headerOverlap, 'Header badges and Guide button must never overlap').toEqual({ envGuide: false, netGuide: false, envNet: false });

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
            if (vp.width < 1280) {
                await budgetBtn.click();
                await page.locator('page-planner #tp-budget-fs-dialog .tp-budget-detail-card').waitFor({ state: 'visible' });
                await page.locator('page-planner #btn-budget-fs-close').click();
                await page.locator('page-planner #tp-budget-fs-dialog').waitFor({ state: 'hidden' });
            } else {
                await expect(page.locator('page-planner #tp-budget-rail .tp-budget-detail-card')).toBeVisible();
            }

            // Verify Hotel tab splits concatenated PascalCase titles, enriches bare address, and Copy button works
            await page.locator('page-planner #tp-tab-hotels').click();
            await page.locator('page-planner .tp-hotel-card').first().waitFor({ state: 'visible' });
            const hotelCheck = await page.evaluate(() => {
                const titles = Array.from(document.querySelectorAll<HTMLElement>('page-planner .tp-hotel-name-h')).map(el => el.textContent?.trim() || '');
                const locs = Array.from(document.querySelectorAll<HTMLElement>('page-planner .tp-hotel-loc')).map(el => el.textContent?.replace(/^📍\s*/, '').trim() || '');
                const copyAttrs = Array.from(document.querySelectorAll<HTMLButtonElement>('page-planner .tp-hotel-card [data-copy-addr]')).map(b => b.dataset.copyAddr || '');
                return {
                    hasConcatenatedTitle: titles.some(t => /[a-z][A-Z][a-z]+[A-Z]/.test(t)),
                    hasSpacedMetropolo: titles.some(t => t.includes('Metropolo Nanjing Hotel The Bund')),
                    firstLoc: locs[0] || '',
                    firstCopy: copyAttrs[0] || ''
                };
            });
            expect(hotelCheck.hasConcatenatedTitle, 'Hotel titles must not remain concatenated PascalCase').toBe(false);
            expect(hotelCheck.hasSpacedMetropolo, 'MetropoloNanjingHotelTheBund must be split with spaces').toBe(true);
            expect(hotelCheck.firstLoc.toLowerCase(), 'Hotel address must be enriched beyond bare city').not.toBe('shanghai');
            expect(hotelCheck.firstCopy).toContain('Metropolo Nanjing Hotel The Bund');
            await page.locator('page-planner .tp-hotel-card [data-copy-addr]').first().click();
            await page.locator('#toast-stack .toast-item').first().waitFor({ state: 'visible' });

            // Open NotebookLM modal from planner header & close cleanly
            await page.locator('page-planner #btn-header-notebook').click();
            await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'visible' });
            await page.locator('#btn-nb-close').click();
            await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'hidden' });

            // Click Step 4 CTA "Tiếp tục: Lập lịch trình" -> Step 5 -> Apply to Itinerary -> <page-itinerary>
            await page.locator('page-planner #tp-tab-play').click();
            await page.locator('page-planner [data-next-tab="map"]').click();
            await page.locator('page-planner [data-keep-alive-tab="map"]:not([hidden]) #btn-map-apply').waitFor({ state: 'visible' });
            await expect(page.locator('page-planner selection-summary-strip')).toBeVisible();
            await page.locator('page-planner #btn-map-apply').click();
            await page.locator('page-itinerary:not([hidden])').waitFor({ state: 'visible' });

            // 4. Verify <page-itinerary> has 3 independent sections (Days / Budget / Sources) + single-row day pills + Schedule/Map
            const itineraryTabs = await page.locator('page-itinerary trip-plan-tabs button[data-tab]').evaluateAll(els =>
                els.map(el => el.getAttribute('data-tab'))
            );
            expect(itineraryTabs).toEqual(['days', 'budget', 'sources']);

            const isDayStripSingleRow = await page.evaluate(() => {
                const pills = Array.from(document.querySelectorAll<HTMLElement>('page-itinerary .tp-tl-day-strip .tp-day-card-pill'));
                if (pills.length < 2) return true;
                const firstTop = Math.round(pills[0].getBoundingClientRect().top);
                return pills.every(p => Math.abs(Math.round(p.getBoundingClientRect().top) - firstTop) <= 2);
            });
            expect(isDayStripSingleRow, 'Itinerary day pills must stay aligned on a single horizontal row').toBe(true);

            // 4b. Verify compact Weather pill on <page-itinerary>: compact width <= 160px, interactive drawer, & compact per-day accordion
            const wxTrigger = page.locator('page-itinerary .tp-wx-inline-trigger');
            await expect(wxTrigger).toBeVisible();
            const wxTriggerBox = await wxTrigger.boundingBox();
            expect(wxTriggerBox && wxTriggerBox.x >= 0 && wxTriggerBox.x + wxTriggerBox.width <= vp.width + 1, 'Weather trigger must stay fully inside viewport width').toBe(true);
            expect(wxTriggerBox?.width ?? 999, `Compact weather pill width (${Math.round(wxTriggerBox?.width ?? 0)}px) must be <= 160px`).toBeLessThanOrEqual(160);
            await wxTrigger.click();
            const wxPopover = page.locator('page-itinerary .tp-wx-popover');
            await expect(wxPopover).toBeVisible();
            const wxPopBox = await wxPopover.boundingBox();
            expect(wxPopBox && wxPopBox.x >= 0 && wxPopBox.x + wxPopBox.width <= vp.width + 1 && wxPopBox.y >= 0 && wxPopBox.y < vp.height, 'Weather popover must open inside visible viewport').toBe(true);
            await expect(page.locator('page-itinerary .tp-wx-bar-track').first()).toBeVisible();
            await expect(page.locator('page-itinerary .tp-wx-packing-box')).toBeVisible();
            await wxTrigger.click();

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

            // Click a place item in schedule & toggle Schedule <-> Map on compact viewports
            await page.locator('page-itinerary .tp-vtl-item[data-tl-place-id]').first().click();
            if (isCompact) {
                await page.locator('page-itinerary [data-tl-pane="map"]').click();
                await page.locator('page-itinerary [data-tl-pane="schedule"]').click();
            }
            for (const tlTab of ['#tp-tab-days', '#tp-tab-budget', '#tp-tab-sources']) {
                await page.locator(`page-itinerary ${tlTab}`).click();
                await page.waitForTimeout(40);
                await assertCleanLayout(page, `page-itinerary-${tlTab}-${lang}-${scheme}`);
            }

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

            const telemetryEvents = await page.evaluate(() => {
                const snap = (window as unknown as { tpTestTelemetry?: { entries: Array<{ event: string }> } }).tpTestTelemetry;
                return [...new Set((snap?.entries || []).map(e => e.event))];
            });
            expect(telemetryEvents).toContain('page:enter');
            expect(telemetryEvents).toContain('tab:switch');
            expect(telemetryEvents).toContain('net:chunk');
            expect(telemetryEvents).toContain('perf:patch');

            expect(httpErrors, `HTTP >= 400 errors: ${httpErrors.join(' | ')}`).toEqual([]);
            expect(pageErrors, `Uncaught pageerrors: ${pageErrors.join(' | ')}`).toEqual([]);
            expect(webErrors, `Context weberrors: ${webErrors.join(' | ')}`).toEqual([]);
            expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
            expect(consoleWarnings, `Console warnings: ${consoleWarnings.join(' | ')}`).toEqual([]);
        });
    }
});
