import { expect, test } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

test.describe('Unified Desktop Workspace Shell (5 Surfaces)', () => {
    test.use({ serviceWorkers: 'block' });

    test('aligns Top Bar, 260px List Sidebar, 4:6 Split-Map, single-line <= 46px controls, and simultaneous #timeline on Desktop 1440x900', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'desktop', 'Unified Desktop Workspace Shell runs on Desktop viewport');
        const errors: string[] = [];
        const warnings: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') errors.push(msg.text());
            if (msg.type() === 'warning') warnings.push(msg.text());
        });
        page.on('pageerror', err => errors.push(err.message));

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

        await page.goto('/#home');
        await seedTrips(page, [createShanghaiTrip()]);
        await page.evaluate(() => {
            localStorage.setItem('tp_lang_v1', 'vi');
            localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: 'light', layout: 'topbar' }));
        });
        await page.reload();
        await page.locator('[data-open-id]').first().click();
        await page.locator('#tp-res-headline').waitFor({ state: 'visible' });

        const topBarRefs: Array<{ tab: string; left: number; right: number }> = [];

        // Steps 2, 3, 4: List Mode (260px sidebar, hidden Zone B) <-> Split-Map (4:6 ratio, visible Zone B)
        for (const tab of ['hotels', 'food', 'play'] as const) {
            await page.locator(`page-planner #tp-tab-${tab}`).click();
            const paneSel = `page-planner [data-keep-alive-tab="${tab}"]:not([hidden])`;
            await page.locator(`${paneSel} .tp-ws-top-bar`).waitFor({ state: 'visible' });

            const listMetrics = await page.evaluate(sel => {
                const pane = document.querySelector<HTMLElement>(sel)!;
                const bar = pane.querySelector<HTMLElement>('.tp-ws-top-bar')!;
                const bR = bar.getBoundingClientRect();
                const searchR = bar.querySelector<HTMLElement>('input[type="search"]')!.getBoundingClientRect();
                const sidebarR = pane.querySelector<HTMLElement>('.tp-list-sidebar')!.getBoundingClientRect();
                const maxBtnH = Math.max(...Array.from(bar.querySelectorAll<HTMLElement>('button, select, .tp-cselect-trigger')).map(el => Math.round(el.getBoundingClientRect().height)));
                const strip = pane.querySelector<HTMLElement>('.tp-ws-filter-strip');
                return {
                    left: Math.round(bR.left),
                    right: Math.round(bR.right),
                    searchLeftOffset: Math.round(searchR.left - bR.left),
                    searchW: Math.round(searchR.width),
                    sidebarW: Math.round(sidebarR.width),
                    maxBtnH,
                    hasVisibleStrip: Boolean(strip && getComputedStyle(strip).display !== 'none'),
                    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
                };
            }, paneSel);

            topBarRefs.push({ tab, left: listMetrics.left, right: listMetrics.right });
            expect(listMetrics.sidebarW, `${tab} Desktop List sidebar ~260px`).toBeGreaterThanOrEqual(250);
            expect(listMetrics.sidebarW, `${tab} Desktop List sidebar ~260px`).toBeLessThanOrEqual(270);
            expect(listMetrics.hasVisibleStrip, `${tab} List Mode hides duplicate Zone B filter strip`).toBe(false);
            expect(listMetrics.searchLeftOffset, `${tab} search input flush left`).toBeLessThanOrEqual(24);
            expect(listMetrics.searchW, `${tab} search input expands fluidly`).toBeGreaterThanOrEqual(500);
            expect(listMetrics.maxBtnH, `${tab} no wrapped toolbar button > 46px`).toBeLessThanOrEqual(46);
            expect(listMetrics.overflowX).toBeLessThanOrEqual(1);

            await page.locator(`${paneSel} .tp-ws-map-toggle[data-enter-split-map]`).click();
            await page.locator(`${paneSel} .tp-split-surface.is-split-map`).waitFor({ state: 'visible' });

            const splitMetrics = await page.evaluate(sel => {
                const pane = document.querySelector<HTMLElement>(sel)!;
                const bar = pane.querySelector<HTMLElement>('.tp-ws-top-bar')!;
                const listR = pane.querySelector<HTMLElement>('.tp-split-list-col')!.getBoundingClientRect();
                const mapR = pane.querySelector<HTMLElement>('.tp-split-map-col')!.getBoundingClientRect();
                const maxBtnH = Math.max(...Array.from(bar.querySelectorAll<HTMLElement>('button, select, .tp-cselect-trigger')).map(el => Math.round(el.getBoundingClientRect().height)));
                const strip = pane.querySelector<HTMLElement>('.tp-ws-filter-strip');
                return {
                    ratio: listR.width / (listR.width + mapR.width),
                    listW: Math.round(listR.width),
                    mapW: Math.round(mapR.width),
                    maxBtnH,
                    hasVisibleStrip: Boolean(strip && getComputedStyle(strip).display !== 'none')
                };
            }, paneSel);

            expect(splitMetrics.hasVisibleStrip, `${tab} Split-Map exposes Zone B filter strip`).toBe(true);
            expect(splitMetrics.ratio, `${tab} Split-Map ratio ~4:6`).toBeGreaterThanOrEqual(0.36);
            expect(splitMetrics.ratio, `${tab} Split-Map ratio ~4:6`).toBeLessThanOrEqual(0.45);
            expect(splitMetrics.maxBtnH, `${tab} Split-Map toolbar buttons <= 46px`).toBeLessThanOrEqual(46);

            await page.locator(`${paneSel} .tp-ws-map-toggle[data-exit-split-map]`).click();
        }

        // Verify Top Bar left/right alignment is identical across Step 2, Step 3, Step 4
        for (const ref of topBarRefs) {
            expect(Math.abs(ref.left - topBarRefs[0].left), `${ref.tab} left aligned with hotels`).toBeLessThanOrEqual(2);
            expect(Math.abs(ref.right - topBarRefs[0].right), `${ref.tab} right aligned with hotels`).toBeLessThanOrEqual(2);
        }

        // Step 5: Split-Map default 4:6 with unassigned chip + unified top bar
        await page.locator('page-planner #tp-tab-map').click();
        const step5Sel = 'page-planner [data-keep-alive-tab="map"]:not([hidden])';
        await page.locator(`${step5Sel} .tp-ws-top-bar`).waitFor({ state: 'visible' });
        await expect(page.locator(`${step5Sel} [data-place-cat="unassigned"]`)).toBeVisible();
        const step5Geo = await page.evaluate(sel => {
            const pane = document.querySelector<HTMLElement>(sel)!;
            const listR = pane.querySelector<HTMLElement>('.tp-split-list-col')!.getBoundingClientRect();
            const mapR = pane.querySelector<HTMLElement>('.tp-split-map-col')!.getBoundingClientRect();
            return { ratio: listR.width / (listR.width + mapR.width) };
        }, step5Sel);
        expect(step5Geo.ratio).toBeGreaterThanOrEqual(0.36);
        expect(step5Geo.ratio).toBeLessThanOrEqual(0.45);

        // #timeline: Simultaneous 4:6 List + Map on Desktop 1440x900
        await page.locator('page-planner #btn-map-apply').click();
        await page.locator('page-itinerary:not([hidden]) .tp-tl-main-pair.is-desktop-split').waitFor({ state: 'visible' });
        await expect(page.locator('page-itinerary .tp-tl-mobile-switcher')).toHaveCount(0);
        const tlGeo = await page.evaluate(() => {
            const bar = document.querySelector<HTMLElement>('page-itinerary .tp-ws-top-bar')!.getBoundingClientRect();
            const listR = document.querySelector<HTMLElement>('page-itinerary .tp-tl-scroll-col')!.getBoundingClientRect();
            const mapR = document.querySelector<HTMLElement>('page-itinerary .tp-tl-map-flush')!.getBoundingClientRect();
            return {
                barLeft: Math.round(bar.left),
                barRight: Math.round(bar.right),
                listW: Math.round(listR.width),
                mapW: Math.round(mapR.width),
                overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
            };
        });
        expect(tlGeo.listW, '#timeline Desktop listRect.width > 380').toBeGreaterThan(380);
        expect(tlGeo.mapW, '#timeline Desktop mapRect.width > 500').toBeGreaterThan(500);
        expect(Math.abs(tlGeo.barLeft - topBarRefs[0].left)).toBeLessThanOrEqual(2);
        expect(Math.abs(tlGeo.barRight - topBarRefs[0].right)).toBeLessThanOrEqual(2);
        expect(tlGeo.overflowX).toBeLessThanOrEqual(1);
        expect(errors).toEqual([]);
        expect(warnings).toEqual([]);
    });

    test('enforces live DOM data truthfulness & geometric hygiene across all 3 platforms (desktop, tablet, mobile)', async ({ page }) => {
        const errors: string[] = [];
        const warnings: string[] = [];
        const failedUrls: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') errors.push(msg.text());
            if (msg.type() === 'warning') warnings.push(msg.text());
        });
        page.on('pageerror', err => errors.push(err.message));
        page.on('response', res => {
            if (res.status() >= 400) failedUrls.push(`${res.status()} ${res.url()}`);
        });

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

        await page.goto('/#home');
        await seedTrips(page, [createShanghaiTrip()]);
        await page.evaluate(() => {
            localStorage.setItem('tp_lang_v1', 'vi');
            localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: 'light', layout: 'topbar' }));
        });
        await page.reload();
        await page.locator('[data-open-id]').first().click();
        await page.locator('#tp-res-headline').waitFor({ state: 'visible' });

        for (const tab of ['flights', 'hotels', 'food', 'play', 'map'] as const) {
            await page.locator(`page-planner #tp-tab-${tab}`).click();
            const audit = await page.evaluate(() => {
                const activePage = document.querySelector<HTMLElement>('app-router > :not([hidden])');
                const txt = activePage?.innerText || '';
                const addrs = Array.from(activePage?.querySelectorAll<HTMLElement>('.tp-hotel-loc, .tp-place-addr, .tp-vtl-addr-inline') || [])
                    .map(el => el.innerText || '');
                const toolbarBtns = Array.from(activePage?.querySelectorAll<HTMLElement>('.tp-ws-top-bar button, .tp-ws-top-bar select, .tp-step-search-action button') || [])
                    .map(el => Math.round(el.getBoundingClientRect().height))
                    .filter(h => h > 0);
                return {
                    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    hasNaN: /\bNaN\b/.test(txt),
                    hasUndefined: /\bundefined\b/.test(txt),
                    splitAddrDigits: addrs.filter(a => /\b\d\s+\d\s+\d\b/.test(a)),
                    maxToolbarBtnH: toolbarBtns.length > 0 ? Math.max(...toolbarBtns) : 0
                };
            });
            expect(audit.overflowX, `${tab} 0px overflow`).toBeLessThanOrEqual(1);
            expect(audit.hasNaN, `${tab} zero NaN`).toBe(false);
            expect(audit.hasUndefined, `${tab} zero undefined`).toBe(false);
            expect(audit.splitAddrDigits, `${tab} zero split address digits`).toEqual([]);
            expect(audit.maxToolbarBtnH, `${tab} toolbar button height <= 50px`).toBeLessThanOrEqual(50);
        }

        // Apply to #timeline and verify day-total math parity & zero NaN/undefined
        await page.locator('page-planner #btn-map-apply').click();
        await page.locator('page-itinerary:not([hidden]) .tp-day-card').first().waitFor({ state: 'visible' });
        const tlAudit = await page.evaluate(() => {
            const pageEl = document.querySelector<HTMLElement>('page-itinerary:not([hidden])')!;
            const txt = pageEl.innerText || '';
            const dayChecks = Array.from(pageEl.querySelectorAll<HTMLElement>('.tp-day-card')).map(card => {
                const dayNum = card.dataset.dayNum || '';
                const headerTotal = Number(card.dataset.dayTotalVnd || 0);
                const pill = pageEl.querySelector<HTMLElement>(`[data-day-filter="${dayNum}"]`);
                const pillTotal = Number(pill?.dataset.dayTotalVnd || 0);
                const blockSum = Array.from(card.querySelectorAll<HTMLElement>('[data-block-cost-vnd]'))
                    .reduce((s, el) => s + Number(el.dataset.blockCostVnd || 0), 0);
                return { dayNum, headerTotal, pillTotal, blockSum };
            });
            return {
                overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                hasNaN: /\bNaN\b/.test(txt),
                hasUndefined: /\bundefined\b/.test(txt),
                dayChecks
            };
        });
        expect(tlAudit.overflowX).toBeLessThanOrEqual(1);
        expect(tlAudit.hasNaN).toBe(false);
        expect(tlAudit.hasUndefined).toBe(false);
        expect(tlAudit.dayChecks.length).toBeGreaterThan(0);
        for (const d of tlAudit.dayChecks) {
            expect(d.headerTotal, `Day ${d.dayNum} header === pill`).toBe(d.pillTotal);
            expect(d.headerTotal, `Day ${d.dayNum} header === sum(blocks)`).toBe(d.blockSum);
        }
        expect(errors).toEqual([]);
        expect(warnings).toEqual([]);
        expect(failedUrls).toEqual([]);
    });
});
