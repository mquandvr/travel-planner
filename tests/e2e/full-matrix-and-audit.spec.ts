import { expect, test, type Page } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

async function openFirstTripFromHistory(page: Page, mode: 'edit' | 'view' = 'edit'): Promise<void> {
    await page.locator(mode === 'view' ? '[data-timeline-id]' : '[data-open-id]').first().click();
    await page.locator('#tp-res-headline').waitFor({ state: 'visible' });
}

const RAW_I18N_KEY_RE = /\b(?:res|nb|food|play|hotel|flight|map|step5|tl|guide|hist|ux|cloud|visa)\.[a-z][a-zA-Z0-9]{2,}\b/;

interface ContrastIssue {
    selector: string;
    text: string;
    ratio: number;
    fg: string;
    bg: string;
}

async function checkHorizontalOverflow(page: Page, label: string): Promise<void> {
    const info = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth
    }));
    expect(info.scrollW, `${label}: overflow ${info.scrollW} > ${info.innerW}`).toBeLessThanOrEqual(info.innerW + 1);
}

async function checkNoRawI18nKeys(page: Page, label: string): Promise<void> {
    const leaked = await page.evaluate((patternSource: string) => {
        const re = new RegExp(patternSource, 'g');
        const text = document.body.innerText || '';
        return [...new Set(text.match(re) || [])];
    }, RAW_I18N_KEY_RE.source);
    expect(leaked, `${label}: raw i18n key(s) visible: ${leaked.join(', ')}`).toEqual([]);
}

async function checkPrimaryContrast(page: Page, label: string): Promise<void> {
    const issues = await page.evaluate(async (): Promise<ContrastIssue[]> => {
        const targets = Array.from(
            document.querySelectorAll<HTMLElement>('h1, h2, h3, .tp-tab.is-active, .tp-verified-badge, .tp-step5-chip.is-ready')
        ).slice(0, 12);
        const runningAnims = targets.flatMap(el => (typeof el.getAnimations === 'function' ? el.getAnimations() : []));
        if (runningAnims.length > 0) {
            await Promise.race([
                Promise.allSettled(runningAnims.map(a => a.finished)),
                new Promise(resolve => setTimeout(resolve, 260))
            ]);
        }
        const parseRgba = (raw: string): [number, number, number, number] => {
            const m = raw.match(/rgba?\(([^)]+)\)/);
            if (!m) return [255, 255, 255, 1];
            const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
            return [parts[0] || 0, parts[1] || 0, parts[2] || 0, parts.length > 3 && !Number.isNaN(parts[3]) ? parts[3] : 1];
        };
        const lum = (r: number, g: number, b: number): number => {
            const toLin = (c: number) => {
                const v = c / 255;
                return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.722 * toLin(b);
        };
        const ratio = (c1: [number, number, number], c2: [number, number, number]) => {
            const l1 = lum(c1[0], c1[1], c1[2]);
            const l2 = lum(c2[0], c2[1], c2[2]);
            return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };
        const getEffectiveBg = (el: HTMLElement): [number, number, number] => {
            let cur: HTMLElement | null = el;
            while (cur) {
                const bg = parseRgba(getComputedStyle(cur).backgroundColor);
                if (bg[3] >= 0.85) return [bg[0], bg[1], bg[2]];
                cur = cur.parentElement;
            }
            const bodyBg = parseRgba(getComputedStyle(document.body).backgroundColor);
            return [bodyBg[0], bodyBg[1], bodyBg[2]];
        };

        const bad: ContrastIssue[] = [];
        for (const el of targets) {
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            const style = getComputedStyle(el);
            const fg = parseRgba(style.color);
            const bg = getEffectiveBg(el);
            const r = Math.round(ratio([fg[0], fg[1], fg[2]], bg) * 100) / 100;
            const threshold = parseFloat(style.fontSize) >= 18 ? 3.0 : 4.5;
            if (r < threshold) {
                bad.push({ selector: el.className || el.tagName, text: (el.textContent || '').trim().slice(0, 40), ratio: r, fg: style.color, bg: `rgb(${bg.join(',')})` });
            }
        }
        return bad;
    });
    expect(issues, `${label}: contrast issue(s): ${JSON.stringify(issues)}`).toEqual([]);
}

async function applyPreferences(page: Page, lang: 'vi' | 'en', scheme: 'light' | 'dark'): Promise<void> {
    await page.evaluate(({ nextScheme }) => {
        localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({
            theme: 'default-theme',
            layout: 'topbar',
            colorScheme: nextScheme
        }));
    }, { nextScheme: scheme });
    await page.reload();
    await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });
    const curLang = await page.evaluate(() => document.documentElement.lang || 'vi');
    if (curLang !== lang) {
        await page.evaluate(() => {
            document.querySelector<HTMLButtonElement>('#btn-lang')?.click();
        });
    }
    await page.waitForFunction(expected => document.documentElement.lang === expected, lang);
}

test.describe('Full UI Matrix, NotebookLM Import, Image Timeout & Tour Spotlight', () => {
    test.beforeEach(async ({ context, page }) => {
        await context.clearCookies();
        await context.route('**/sw-register.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await page.addInitScript(() => {
            if (!sessionStorage.getItem('__tp_e2e_cleaned')) {
                localStorage.clear();
                sessionStorage.setItem('__tp_e2e_cleaned', '1');
            }
        });
        await mockExternalNetwork(page);
    });

    test('1. 4x2 UI/UX Matrix (VI/EN x Light/Dark) across all 8 screens', async ({ page, isMobile }) => {
        const viewport = page.viewportSize() ?? (isMobile ? { width: 375, height: 812 } : { width: 1440, height: 900 });
        const projectName = test.info().project.name;
        const isCompactLayout = viewport.width <= 920;
        const isShortTabLayout = viewport.width <= 900;
        const consoleErrors: string[] = [];
        const failed404s: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('response', res => {
            if (res.status() === 404 && res.url().startsWith('http://127.0.0.1:3730')) {
                failed404s.push(`${res.status()} ${res.url()}`);
            }
        });

        await page.goto('/');
        await seedTrips(page, [createShanghaiTrip({ stress: false })]);

        const combos: Array<{ lang: 'vi' | 'en'; scheme: 'light' | 'dark'; expectedTab1: string; expectedTab3: string; expectedTab4: string }> = [
            { lang: 'vi', scheme: 'light', expectedTab1: '1. Phương tiện', expectedTab3: '3. Món ăn', expectedTab4: '4. Vui chơi' },
            { lang: 'vi', scheme: 'dark', expectedTab1: '1. Phương tiện', expectedTab3: '3. Món ăn', expectedTab4: '4. Vui chơi' },
            { lang: 'en', scheme: 'light', expectedTab1: '1. Transport', expectedTab3: '3. Dining', expectedTab4: '4. Activities' },
            { lang: 'en', scheme: 'dark', expectedTab1: '1. Transport', expectedTab3: '3. Dining', expectedTab4: '4. Activities' }
        ];

        for (const combo of combos) {
            const tag = `${projectName}-${combo.lang}-${combo.scheme}`;
            await applyPreferences(page, combo.lang, combo.scheme);
            await checkHorizontalOverflow(page, `${tag}-history`);
            await checkNoRawI18nKeys(page, `${tag}-history`);
            await checkPrimaryContrast(page, `${tag}-history`);

            if (isCompactLayout) {
                const bottomNavBottom = await page.evaluate(() => {
                    const nav = document.querySelector('#el-bottom-nav');
                    return nav ? nav.getBoundingClientRect().bottom : 0;
                });
                expect(
                    Math.abs(bottomNavBottom - viewport.height),
                    `${tag}: bottom nav not pinned (${bottomNavBottom} vs ${viewport.height})`
                ).toBeLessThanOrEqual(4);
            } else {
                await expect(page.locator('#btn-nav-timeline')).toBeVisible();
                await expect(page.locator('#btn-nav-tools')).toBeVisible();
            }

            // Open workspace
            await openFirstTripFromHistory(page, 'edit');
            const tab1Text = (await page.locator('#tp-tab-flights').textContent() || '').trim();
            const tab3Text = (await page.locator('#tp-tab-food').textContent() || '').trim();
            const tab4Text = (await page.locator('#tp-tab-play').textContent() || '').trim();
            expect(tab1Text).toContain(combo.expectedTab1);
            expect(tab3Text).toContain(combo.expectedTab3);
            expect(tab4Text).toContain(isShortTabLayout && combo.lang === 'en' ? '4. Play' : combo.expectedTab4);

            for (const step of ['#tp-tab-flights', '#tp-tab-hotels', '#tp-tab-food', '#tp-tab-play']) {
                await page.locator(`page-planner ${step}`).click();
                await checkHorizontalOverflow(page, `${tag}-${step}`);
                await checkNoRawI18nKeys(page, `${tag}-${step}`);
                await checkPrimaryContrast(page, `${tag}-${step}`);
                if (step === '#tp-tab-play') {
                    const frameSel = viewport.width >= 1200
                        ? 'page-planner .tp-keep-alive-pane:not([hidden]) .tp-atlas-frame.tp-list-desktop-grid'
                        : 'page-planner .tp-keep-alive-pane:not([hidden]) .tp-atlas-frame.is-list-single-col';
                    await expect(page.locator(frameSel)).toBeVisible();
                }
            }

            // Detailed Timeline
            if (isCompactLayout) {
                await page.evaluate(() => {
                    document.querySelector('#el-bottom-nav')?.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="timeline"]')?.click();
                });
            } else {
                await page.locator('#btn-nav-timeline').click();
            }
            await page.locator('.tp-vtl-item').first().waitFor({ state: 'visible' });
            const tlPairSel = (page.viewportSize()?.width ?? 1440) >= 1200
                ? 'page-itinerary .tp-tl-main-pair.is-desktop-split'
                : 'page-itinerary .tp-tl-main-pair.is-tl-schedule';
            await expect(page.locator(tlPairSel)).toBeVisible();
            await checkHorizontalOverflow(page, `${tag}-timeline`);
            await checkNoRawI18nKeys(page, `${tag}-timeline`);

            // Tools full page
            if (isCompactLayout) {
                await page.evaluate(() => {
                    document.querySelector('#el-bottom-nav')?.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="tools"]')?.click();
                });
            } else {
                await page.locator('#btn-nav-tools').click();
            }
            await page.locator('page-tools:not([hidden]) .tp-tools-page').waitFor({ state: 'visible' });
            await checkHorizontalOverflow(page, `${tag}-tools`);

            // Back home for next combo
            if (isCompactLayout) {
                await page.evaluate(() => {
                    document.querySelector('#el-bottom-nav')?.shadowRoot?.querySelector<HTMLButtonElement>('[data-act="home"]')?.click();
                });
            } else {
                await page.locator('#btn-nav-home').click();
            }
            await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });
        }

        expect(failed404s, `404 requests: ${failed404s.join(', ')}`).toEqual([]);
        expect(consoleErrors.filter(e => !e.includes('Failed to fetch') && !e.includes('ERR_')), `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    });

    test('2. NotebookLM Import (imageUrls + imageUrl) & VI <-> EN localization', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Desktop-viewport NotebookLM import test runs on desktop project');
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/');
        await seedTrips(page, [createShanghaiTrip({ stress: false })]);
        await applyPreferences(page, 'vi', 'light');
        await openFirstTripFromHistory(page, 'edit');

        await page.locator('#btn-nav-tools').click();
        await page.locator('page-tools:not([hidden]) [data-open-notebook="flights"]').first().click();
        await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'visible' });
        await expect(page.locator('#tp-nb-prompt1-preview')).toContainText('overpass-api.de');
        await expect(page.locator('#tp-nb-prompt1-preview')).toContainText('nominatim.openstreetmap.org');
        await page.locator('.tp-nb-tab[data-nb-tab="schema"]').click();
        await expect(page.locator('#tp-nb-prompt2-preview')).toContainText('imageUrls');
        await page.locator('.tp-nb-tab[data-nb-tab="import"]').click();

        const fencedPayload = [
            'Output from NotebookLM:',
            '```json',
            JSON.stringify({
                flights: [{
                    id: 'nb-e2e-fl', leg: 'outbound', airline: 'Vietnam Airlines', flightNumber: 'VN 888',
                    route: 'SGN → PVG', departureTime: '07:05', arrivalTime: '12:00', duration: '3h 55m',
                    stops: { vi: 'Bay thẳng', en: 'Nonstop' }, cabin: { vi: 'Phổ thông', en: 'Economy' },
                    estimatedPriceVnd: 4100000, badge: { vi: 'E2E Mới', en: 'E2E New' },
                    reason: { vi: 'Vé kiểm thử.', en: 'E2E ticket.' }, verifiedSource: 'Google Flights'
                }],
                hotels: [{
                    id: 'nb-e2e-ht',
                    name: { vi: 'Khách sạn Bến Thượng Hải E2E', en: 'The Bund E2E Hotel' },
                    area: { vi: 'Hoàng Phố', en: 'Huangpu' },
                    address: { vi: '88 Bund Rd, Shanghai', en: '88 Bund Rd, Shanghai' },
                    description: { vi: 'Nhìn thẳng sông Hoàng Phố.', en: 'Facing Huangpu River.' },
                    stars: '5★', rating: 9.2, estimatedNightlyVnd: 2600000,
                    lat: 31.2397, lng: 121.4905,
                    imageUrls: ['http://127.0.0.1:3730/assets/logo.svg'],
                    verifiedSource: 'Booking & OSM'
                }],
                foods: [{
                    id: 'nb-e2e-food', category: 'food', subCategory: 'specialty',
                    name: { vi: 'Tiểu Long Bao E2E', en: 'E2E Xiaolongbao' },
                    area: { vi: 'Hoàng Phố', en: 'Huangpu' },
                    address: { vi: '100 Nanjing East Rd', en: '100 Nanjing East Rd' },
                    description: { vi: 'Đặc sản bánh bao hấp.', en: 'Steamed soup dumplings.' },
                    priceVnd: 120000, openingHours: '08:00-22:00',
                    lat: 31.2355, lng: 121.4745,
                    imageUrl: 'http://127.0.0.1:3730/assets/logo.svg',
                    verifiedSource: 'Michelin & OSM'
                }],
                activities: [{
                    id: 'nb-e2e-act', category: 'play', subCategory: 'culture',
                    name: { vi: 'Bảo tàng Thượng Hải E2E', en: 'Shanghai Museum E2E' },
                    area: { vi: 'Quảng trường Nhân Dân', en: 'People Square' },
                    address: { vi: '201 Renmin Ave', en: '201 Renmin Ave' },
                    description: { vi: 'Hiện vật cổ đại Trung Hoa.', en: 'Ancient Chinese art.' },
                    priceVnd: 0, openingHours: '09:00-17:00',
                    lat: 31.2286, lng: 121.4755,
                    imageUrls: ['http://127.0.0.1:3730/assets/logo.svg'],
                    verifiedSource: 'Wikipedia'
                }]
            }),
            '```'
        ].join('\n');

        await page.locator('#tp-nb-json-input').fill(fencedPayload);
        await expect(page.locator('#tp-nb-validation-box')).toContainText('1 chuyến bay');
        await expect(page.locator('#tp-nb-validation-box')).toContainText('1 khách sạn');
        await expect(page.locator('#tp-nb-validation-box')).toContainText('1 quán ăn');
        await expect(page.locator('#tp-nb-validation-box')).toContainText('1 điểm vui chơi');
        await page.locator('#btn-nb-import-apply').click();
        await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'hidden' });

        await page.locator('#tp-tab-food').click();
        await expect(page.locator('#tp-place-list')).toContainText('Tiểu Long Bao E2E');
        await expect(page.locator('.tp-verified-badge').first()).toBeVisible();

        await page.locator('#tp-tab-play').click();
        await expect(page.locator('#tp-place-list')).toContainText('Bảo tàng Thượng Hải E2E');

        // Switch VI -> EN and verify inline bilingual fields update
        await page.evaluate(() => {
            const btn = document.querySelector<HTMLButtonElement>('#btn-lang');
            btn?.click();
        });
        await expect(page.locator('#tp-place-list')).toContainText('Shanghai Museum E2E');
        await page.locator('#tp-tab-food').click();
        await expect(page.locator('#tp-place-list')).toContainText('E2E Xiaolongbao');
    });

    test('3. Slow/hanging image (>5s) shows blur loading state then auto-falls back to default SVG', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Desktop-viewport image timeout test runs on desktop project');
        test.setTimeout(30_000);
        await page.setViewportSize({ width: 1440, height: 900 });
        const hangUrl = 'https://slow-timeout-qa.invalid/hang-timeout-test.jpg';
        const pendingHangRoutes: Array<{ abort: () => Promise<void> }> = [];
        await page.route(hangUrl, route => {
            // Intentionally hold cross-origin request until timeout fallback triggers; aborted in finally to avoid teardown hang.
            pendingHangRoutes.push(route);
        });
        try {
            await page.goto('/');
            await seedTrips(page, [createShanghaiTrip({ stress: false })]);
            await applyPreferences(page, 'vi', 'light');
            await page.evaluate(() => {
                const raw = localStorage.getItem('tp_ui_prefs_v1');
                const prefs = raw ? JSON.parse(raw) : {};
                prefs.imageTimeoutMs = 1500;
                localStorage.setItem('tp_ui_prefs_v1', JSON.stringify(prefs));
            });
            await page.reload();
            await openFirstTripFromHistory(page, 'edit');

            // Import a food spot pointing at the hanging image URL
            await page.locator('#tp-tab-food').click();
            await page.locator('#btn-nav-tools').click();
            await page.locator('page-tools:not([hidden]) [data-open-notebook="foods"]').click();
            await page.locator('.tp-nb-tab[data-nb-tab="import"]').click();
            await page.locator('#tp-nb-json-input').fill(JSON.stringify({
                foods: [{
                    id: 'nb-hang-food', category: 'food', subCategory: 'cafe',
                    name: { vi: 'Quán Ảnh Treo', en: 'Hung Image Cafe' },
                    area: { vi: 'Trung tâm', en: 'Center' },
                    address: { vi: '1 Test St', en: '1 Test St' },
                    description: { vi: 'Kiểm thử timeout ảnh.', en: 'Image timeout test.' },
                    priceVnd: 45000, openingHours: '08:00-22:00',
                    lat: 31.236, lng: 121.476,
                    imageUrls: [hangUrl],
                    verifiedSource: 'Timeout QA'
                }]
            }));
            await page.locator('#btn-nb-import-apply').click();
            await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'hidden' });

            const targetImg = page.locator('[data-place-row-id="nb-hang-food"] img.tp-place-thumb');
            await targetImg.waitFor({ state: 'visible' });
            await expect(targetImg).toHaveClass(/is-loading/);

            // Wait past configured timeout -> auto-fallback to SVG data URI
            await expect(targetImg).toHaveClass(/is-fallback/, { timeout: 6_000 });
            await expect(targetImg).toHaveClass(/is-loaded/);
            await expect(targetImg).not.toHaveClass(/is-loading/);
            const resolvedSrc = await targetImg.getAttribute('src');
            expect(resolvedSrc || '').toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
        } finally {
            await page.unroute(hangUrl).catch(() => {});
            await Promise.all(pendingHangRoutes.map(r => r.abort().catch(() => {})));
        }
    });

    test('5. Direct Xem lich trinh navigation skips planner/pipeline, JSON file upload guards, and Mobile horizontal filter scroll', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Mixed desktop/mobile navigation & upload guard test runs on desktop project');
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/');
        await seedTrips(page, [createShanghaiTrip({ stress: false })]);
        await applyPreferences(page, 'vi', 'light');

        // Track every hash visited and whether pipeline/planner became visible
        await page.evaluate(() => {
            const tracker = { hashes: [] as string[], sawPipeline: false, sawPlannerNav: false };
            (window as unknown as Record<string, unknown>).__navTracker = tracker;
            window.addEventListener('hashchange', () => tracker.hashes.push(location.hash));
            const obs = new MutationObserver(() => {
                const pipe = document.getElementById('tp-step-pipeline');
                if (pipe && !pipe.hidden) tracker.sawPipeline = true;
                if (document.getElementById('btn-nav-planner')?.classList.contains('is-active')) tracker.sawPlannerNav = true;
            });
            obs.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
        });

        await page.locator('[data-timeline-id]').first().click();
        await page.locator('.tp-vtl-item').first().waitFor({ state: 'visible' });
        const navLog = await page.evaluate(() => (window as unknown as Record<string, unknown>).__navTracker as { hashes: string[]; sawPipeline: boolean; sawPlannerNav: boolean });
        expect(navLog.hashes.includes('#planner'), `Unexpected #planner jump: ${navLog.hashes.join(' -> ')}`).toBe(false);
        expect(navLog.sawPipeline, 'Pipeline loading step must not flash when clicking Xem lich trinh').toBe(false);
        expect(navLog.sawPlannerNav, 'Planner nav must not activate when clicking Xem lich trinh').toBe(false);
        await expect(page.locator('#btn-nav-timeline')).toHaveClass(/is-active/);

        // NotebookLM file upload guards (non-.json, >2MB, valid .json)
        await page.locator('#btn-nav-planner').click();
        await page.locator('#tp-tab-flights').waitFor({ state: 'visible' });
        await page.locator('#btn-nav-tools').click();
        await page.locator('page-tools:not([hidden]) [data-open-notebook="flights"]').first().click();
        await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'visible' });
        await page.locator('.tp-nb-tab[data-nb-tab="import"]').click();

        const fileInput = page.locator('#tp-nb-file-input');
        await fileInput.setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('{"hello":1}') });
        await expect(page.locator('#tp-nb-validation-box')).toContainText('.json');
        await expect(page.locator('#btn-nb-import-apply')).toBeDisabled();

        const oversize = Buffer.alloc(2 * 1024 * 1024 + 64, 0x20);
        await fileInput.setInputFiles({ name: 'huge.json', mimeType: 'application/json', buffer: oversize });
        await expect(page.locator('#tp-nb-validation-box')).toContainText('2 MB');
        await expect(page.locator('#btn-nb-import-apply')).toBeDisabled();

        const validJson = Buffer.from(JSON.stringify({
            flights: [{ airline: 'Vietnam Airlines', flightNumber: 'VN123', departureTime: '09:00', route: 'SGN → PVG', estimatedPriceVnd: 3500000 }]
        }));
        await fileInput.setInputFiles({ name: 'valid.json', mimeType: 'application/json', buffer: validJson });
        await expect(page.locator('#tp-nb-validation-box')).toContainText('1 chuyến bay');
        await expect(page.locator('#btn-nb-import-apply')).toBeEnabled();
        await page.locator('#btn-nb-close').click();
        await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'hidden' });

        // Mobile 375x812 horizontal filter bar scroll verification on Steps 3 & 4
        await page.setViewportSize({ width: 375, height: 812 });
        for (const tabSel of ['#tp-tab-food', '#tp-tab-play']) {
            await page.locator(tabSel).click();
            const strip = page.locator('.tp-keep-alive-pane:not([hidden]) .tp-place-filters-bar .tp-cat-filters').first();
            await strip.waitFor({ state: 'visible' });
            const metrics = await strip.evaluate(el => {
                const cs = getComputedStyle(el);
                const buttons = Array.from(el.querySelectorAll<HTMLElement>('.tp-cat-btn')).map(b => ({
                    text: (b.textContent || '').trim(),
                    whiteSpace: getComputedStyle(b).whiteSpace,
                    flexShrink: getComputedStyle(b).flexShrink,
                    isTruncatedSelf: b.scrollWidth > b.clientWidth + 2
                }));
                el.scrollLeft = el.scrollWidth;
                return {
                    flexWrap: cs.flexWrap,
                    overflowX: cs.overflowX,
                    scrollW: el.scrollWidth,
                    clientW: el.clientWidth,
                    scrolledRight: el.scrollLeft,
                    buttons
                };
            });
            expect(metrics.flexWrap, `${tabSel}: filter strip must not wrap`).toBe('nowrap');
            expect(metrics.overflowX, `${tabSel}: filter strip must scroll horizontally`).toBe('auto');
            for (const btn of metrics.buttons) {
                expect(btn.whiteSpace, `${tabSel}/${btn.text}: white-space`).toBe('nowrap');
                expect(btn.flexShrink, `${tabSel}/${btn.text}: flex-shrink`).toBe('0');
                expect(btn.isTruncatedSelf, `${tabSel}/${btn.text}: truncated inside pill`).toBe(false);
            }
            await checkHorizontalOverflow(page, `mob-filter-${tabSel}`);
        }
    });

    test('4. Quick Guide tour spotlight advances step on click and ignores backdrop clicks', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Desktop-viewport spotlight test runs on desktop project');
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/');
        await seedTrips(page, [createShanghaiTrip({ stress: false })]);
        await applyPreferences(page, 'vi', 'light');

        await page.locator('#btn-guide').click();
        await page.locator('#tp-guide-root').waitFor({ state: 'visible' });
        await page.locator('[data-guide-tab="tour"]').click();
        await expect(page.locator('#tp-guide-spotlight')).toBeVisible();

        const beforeTitle = (await page.locator('.tp-guide-step-title').textContent() || '').trim();
        // Click dark backdrop corner -> guide must stay open
        await page.mouse.click(4, 4);
        await expect(page.locator('#tp-guide-root')).toBeVisible();

        // Click spotlight -> advances to next step (or closes if single step)
        await page.locator('#tp-guide-spotlight').click();
        const isStillOpen = await page.locator('#tp-guide-root').isVisible();
        if (isStillOpen) {
            const afterTitle = (await page.locator('.tp-guide-step-title').textContent() || '').trim();
            expect(afterTitle).not.toBe(beforeTitle);
            await page.locator('.tp-guide-close[data-guide-act="close"]').click();
            await expect(page.locator('#tp-guide-root')).toBeHidden();
        }
    });

    test('6. Configurable image quality/timeout presets, NotebookLM multi-options & expandable/minimizable background import progress', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Desktop-viewport image/NotebookLM presets test runs on desktop project');
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/');
        await seedTrips(page, [createShanghaiTrip({ stress: false })]);
        await applyPreferences(page, 'vi', 'light');

        // Configure image quality = text_only & timeout = 3000 via Tools full page
        await page.locator('#btn-nav-tools').click();
        await page.locator('page-tools:not([hidden]) .tp-tools-page').waitFor({ state: 'visible' });
        await page.locator('page-tools [data-sheet-act="image-quality"][data-sheet-val="text_only"]').click();
        await page.locator('page-tools [data-sheet-act="image-timeout"][data-sheet-val="3000"]').click();
        await page.locator('page-tools [data-sheet-act="import-progress-default"][data-sheet-val="expanded"]').click();
        await expect(page.locator('body')).toHaveAttribute('data-image-quality', 'text_only');
        const storedPrefs = await page.evaluate(() => JSON.parse(localStorage.getItem('tp_ui_prefs_v1') || '{}'));
        expect(storedPrefs.imageQuality).toBe('text_only');
        expect(storedPrefs.imageTimeoutMs).toBe(3000);
        expect(storedPrefs.importProgressDefault).toBe('expanded');

        // Reset back to balanced for import check & return to home
        await page.evaluate(() => {
            const prefs = JSON.parse(localStorage.getItem('tp_ui_prefs_v1') || '{}');
            prefs.imageQuality = 'balanced';
            localStorage.setItem('tp_ui_prefs_v1', JSON.stringify(prefs));
        });
        await page.goto('/#home');
        await page.locator('.tp-hist-card').first().waitFor({ state: 'visible' });
        await openFirstTripFromHistory(page, 'edit');

        // Open NotebookLM modal and test Food & Play scope + Lite/Full/Budget presets
        await page.locator('#btn-nav-tools').click();
        await page.locator('page-tools:not([hidden]) [data-open-notebook="flights"]').first().click();
        await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'visible' });
        await page.locator('[data-nb-scope="food_play"]').click();
        await page.locator('[data-nb-detail="budget"]').click();
        await expect(page.locator('#tp-nb-prompt1-preview')).toContainText('.webp');
        await expect(page.locator('#tp-nb-prompt1-preview')).toContainText('640px');
        await expect(page.locator('#tp-nb-prompt1-preview')).toContainText('TIẾT KIỆM');

        await page.locator('.tp-nb-tab[data-nb-tab="schema"]').click();
        await page.locator('[data-nb-detail="lite"]').click();
        await expect(page.locator('#tp-nb-prompt2-preview')).toContainText('GỌN NHẸ');
        await expect(page.locator('#tp-nb-prompt2-preview')).toContainText('.webp');

        await page.locator('.tp-nb-tab[data-nb-tab="import"]').click();
        await expect(page.locator('input[name="nb-import-mode"][value="fill_missing"]')).toBeVisible();
        await expect(page.locator('input[name="nb-prog-mode"][value="auto_minimize"]')).toBeVisible();

        // Trigger background import with deferred fake geocode so we can verify expand <-> floating pill without 5s sleep
        let releaseGeocode = () => {};
        const geocodeGate = new Promise<void>(resolve => { releaseGeocode = resolve; });
        await page.route('https://nominatim.openstreetmap.org/**', async route => {
            await geocodeGate;
            try { await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); } catch { /* page closed */ }
        });
        try {
            await page.locator('#tp-nb-json-input').fill(JSON.stringify({
                foods: [{
                    id: 'nb-bg-food-1', name: { vi: 'Phở Nền Test', en: 'Bg Pho Test' },
                    priceVnd: 60000, imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pho.jpg/640px-Pho.jpg'
                }]
            }));
            await page.locator('#btn-nb-import-apply').click();

            // Modal closes immediately and floating progress card appears non-blocking
            await page.locator('#tp-notebook-bridge-dialog').waitFor({ state: 'hidden' });
            const progCard = page.locator('#el-import-progress .tp-imp-prog');
            await progCard.waitFor({ state: 'visible' });
            await page.locator('#btn-imp-minimize').dispatchEvent('click');
            await expect(page.locator('#el-import-progress .tp-imp-prog')).toHaveClass(/is-minimized/);
            await page.locator('#btn-imp-expand').dispatchEvent('click');
            await expect(page.locator('#el-import-progress .tp-imp-prog')).toHaveClass(/is-expanded/);
            await page.locator('#btn-imp-cancel').dispatchEvent('click');
            await expect(page.locator('#el-import-progress .tp-imp-prog')).toHaveClass(/is-cancelled/);
        } finally {
            releaseGeocode();
        }
    });

    test('7. Inter-provincial Train (Regular & High-Speed), filters, mixed budget, timeline, map click & non-rail Phu Quoc fallback across Desktop/Mobile x VI/EN x Light/Dark', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Train matrix already tests both Desktop 1440x900 and Mobile 375x812 on desktop project');
        test.setTimeout(60_000);
        const consoleErrors: string[] = [];
        page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
        page.on('pageerror', err => consoleErrors.push(err.message));

        const baseDnTrip = {
            ...createShanghaiTrip({ stress: false }),
            id: 'trip-vn-rail-e2e',
            headline: 'Hành trình 4 ngày Đà Nẵng',
            summary: 'TP. Hồ Chí Minh → Đà Nẵng (06/02/2027 — 09/02/2027)',
            request: {
                ...createShanghaiTrip({ stress: false }).request,
                origin: 'TP. Hồ Chí Minh',
                destination: 'Đà Nẵng',
                days: 4,
                adults: 2,
                children: 0
            },
            flights: createShanghaiTrip({ stress: false }).flights.map(f => ({ ...f, selected: false })),
            returnFlights: (createShanghaiTrip({ stress: false }).returnFlights || []).map(f => ({ ...f, selected: false })),
            trains: [],
            returnTrains: []
        };
        const pqcTrip = {
            ...baseDnTrip,
            id: 'trip-pqc-norail-e2e',
            headline: 'Hành trình 4 ngày Phú Quốc',
            summary: 'TP. Hồ Chí Minh → Phú Quốc (06/02/2027 — 09/02/2027)',
            request: { ...baseDnTrip.request, origin: 'TP. Hồ Chí Minh', destination: 'Phú Quốc' }
        };

        const combos: Array<{ name: string; width: number; height: number; lang: 'vi' | 'en'; scheme: 'light' | 'dark' }> = [
            { name: 'Desktop VI Light', width: 1440, height: 900, lang: 'vi', scheme: 'light' },
            { name: 'Desktop EN Dark', width: 1440, height: 900, lang: 'en', scheme: 'dark' },
            { name: 'Mobile VI Dark', width: 375, height: 812, lang: 'vi', scheme: 'dark' },
            { name: 'Mobile EN Light', width: 375, height: 812, lang: 'en', scheme: 'light' }
        ];

        for (let idx = 0; idx < combos.length; idx++) {
            const c = combos[idx];
            const comboDnTrip = {
                ...baseDnTrip,
                id: `trip-train-dn-${idx}`,
                updatedAt: new Date(Date.now() + 60_000 + idx * 1000).toISOString()
            };
            await page.setViewportSize({ width: c.width, height: c.height });
            await page.goto('/');
            await seedTrips(page, [comboDnTrip, pqcTrip]);
            await applyPreferences(page, c.lang, c.scheme);
            await page.locator(`[data-open-id="${comboDnTrip.id}"]`).first().click();
            await page.locator('#tp-res-headline').waitFor({ state: 'visible' });

            // 1. Train tab unlocked (no coming-soon badge), Bus stays disabled
            const trainTab = page.locator('[data-transport-mode="train"]');
            const busTab = page.locator('[data-transport-mode="bus"]');
            await expect(trainTab).toBeVisible();
            await expect(trainTab).not.toHaveClass(/is-disabled/);
            await expect(busTab).toHaveClass(/is-disabled/);

            // Switch to Train tab
            await trainTab.click();
            await expect(trainTab).toHaveClass(/is-active/);
            await expect(page.locator('.tp-gf-row.is-train').first()).toBeVisible();

            // 2. Filter High-Speed vs Regular & seat class
            await page.locator('[data-train-type="high-speed"]').click();
            const hsrRows = page.locator('.tp-gf-row.is-train');
            expect(await hsrRows.count()).toBeGreaterThanOrEqual(2);
            await expect(hsrRows.first()).toHaveClass(/is-hsr/);

            await page.locator('[data-train-type="regular"]').click();
            await expect(page.locator('.tp-gf-row.is-train').first()).toHaveClass(/is-regular/);

            await page.locator('#tp-train-seat-select').selectOption('berth_4_vip');
            expect(await page.locator('.tp-gf-row.is-train').count()).toBeGreaterThanOrEqual(1);

            await page.locator('[data-train-type="all"]').click();
            await page.locator('#tp-train-seat-select').selectOption('all');

            // 3. Click train card -> opens rail station map preview (click-only)
            await expect(page.locator('#tp-train-map-preview')).toHaveCount(0);
            await page.locator('.tp-train-row-main').first().click();
            await expect(page.locator('#tp-train-map-preview')).toBeVisible();
            await expect(page.locator('#el-train-route-map')).toBeVisible();

            // 4. Select outbound train & return train -> verify budget & timeline update
            await page.locator('[data-select-train-id]').first().click();
            await expect(page.locator('[data-flight-leg="return"]')).toHaveClass(/is-active/);
            await page.locator('[data-select-train-id]').first().click();

            // Verify budget pill / panel updated (> 0)
            const budgetBtnText = await page.locator('#btn-toggle-budget-rail').textContent();
            expect(budgetBtnText || '').not.toMatch(/:\s*0\s*₫/);

            // Verify no horizontal overflow on Mobile
            if (c.width <= 400) {
                const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
                expect(overflow, `Overflow on ${c.name}`).toBeLessThanOrEqual(2);
            }
        }

        // 5. Non-rail route (TP.HCM -> Phu Quoc) shows multimodal recommendation card
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/');
        await seedTrips(page, [pqcTrip]);
        await applyPreferences(page, 'vi', 'light');
        await page.locator(`[data-open-id="${pqcTrip.id}"]`).first().click();
        await page.locator('#tp-res-headline').waitFor({ state: 'visible' });
        await page.locator('[data-transport-mode="train"]').click();
        await expect(page.locator('.tp-train-empty-corridor')).toBeVisible();
        await expect(page.locator('.tp-train-multimodal-box')).toContainText(/phà cao tốc|Ga Sài Gòn/i);
        // Switch back to Flight from multimodal CTA
        await page.locator('.tp-train-empty-actions [data-transport-mode="flight"]').click();
        await expect(page.locator('[data-transport-mode="flight"]')).toHaveClass(/is-active/);

        expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    });
});
