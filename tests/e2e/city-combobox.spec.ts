import { expect, test } from './fixtures/v8-coverage.fixture';
import { mockExternalNetwork } from './fixtures/trip-fixtures';

const VARIANTS: Array<{ lang: 'vi' | 'en'; scheme: 'light' | 'dark' }> = [
    { lang: 'vi', scheme: 'light' },
    { lang: 'vi', scheme: 'dark' },
    { lang: 'en', scheme: 'light' },
    { lang: 'en', scheme: 'dark' }
];

const EXPECTED_GROUPS = {
    vi: ['Nội địa Việt Nam', 'Đông Bắc Á', 'Đông Nam Á', 'Châu Âu – Úc – Mỹ'],
    en: ['Domestic Vietnam', 'East Asia', 'Southeast Asia', 'Europe · Australia · Americas']
};

test.describe('Origin & Destination Smart Combobox (Multi-Platform × VI/EN × Light/Dark)', () => {
    test.use({ serviceWorkers: 'block' });

    test.beforeEach(async ({ page }) => {
        await page.route('**/sw-register.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
        await mockExternalNetwork(page);
    });

    for (const { lang, scheme } of VARIANTS) {
        test(`grouped dropdown, accent-free/IATA/airport search, road hub badge & 0 overflow (${lang}/${scheme})`, async ({ page, v8Coverage }) => {
            const consoleErrors: string[] = [];
            const consoleWarnings: string[] = [];
            page.on('console', msg => {
                if (msg.type() === 'error') consoleErrors.push(msg.text());
                if (msg.type() === 'warning') consoleWarnings.push(msg.text());
            });
            page.on('pageerror', err => consoleErrors.push(err.message));

            await page.goto('/#home');
            await page.evaluate(({ l, s }) => {
                localStorage.setItem('tp_lang_v1', l);
                localStorage.setItem('tp_ui_prefs_v1', JSON.stringify({ colorScheme: s, layout: 'topbar' }));
            }, { l: lang, s: scheme });
            await page.reload();
            await page.locator('#btn-hist-new').click();
            await page.locator('#tp-origin').waitFor({ state: 'visible' });

            // 1. Open Origin dropdown -> 4 region headers, <= 40 options (36), hint visible, 0 overflow
            const originInput = page.locator('#tp-origin');
            const originList = page.locator('#tp-origin-listbox');
            await originInput.click();
            await originList.waitFor({ state: 'visible' });

            const defaultMetrics = await page.evaluate(() => {
                const list = document.querySelector<HTMLElement>('#tp-origin-listbox');
                const groups = Array.from(list?.querySelectorAll<HTMLElement>('.tp-city-group-label') || [])
                    .map(el => el.textContent?.trim() || '');
                const optCount = list?.querySelectorAll('.tp-city-opt').length || 0;
                const hasHint = Boolean(list?.querySelector('.tp-city-hint'));
                const listRect = list?.getBoundingClientRect();
                return {
                    groups,
                    optCount,
                    hasHint,
                    listRight: listRect ? Math.round(listRect.right) : 0,
                    listHeight: listRect ? Math.round(listRect.height) : 0,
                    scrollW: document.documentElement.scrollWidth,
                    innerW: window.innerWidth
                };
            });

            expect(defaultMetrics.groups).toEqual(EXPECTED_GROUPS[lang]);
            expect(defaultMetrics.optCount).toBeGreaterThanOrEqual(30);
            expect(defaultMetrics.optCount).toBeLessThanOrEqual(40);
            expect(defaultMetrics.hasHint).toBe(true);
            expect(defaultMetrics.listHeight).toBeLessThanOrEqual(340);
            expect(defaultMetrics.listRight).toBeLessThanOrEqual(defaultMetrics.innerW + 1);
            expect(defaultMetrics.scrollW).toBeLessThanOrEqual(defaultMetrics.innerW + 1);

            // 2. Search by airport name without accents -> select SGN
            await originInput.fill('tan son nhat');
            const firstOriginOpt = originList.locator('.tp-city-opt').first();
            await expect(firstOriginOpt).toContainText(lang === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh');
            await expect(firstOriginOpt.locator('.tp-city-opt-code')).toHaveText('SGN');
            await firstOriginOpt.dispatchEvent('mousedown');
            await expect(originInput).toHaveValue(lang === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh');

            // 3. Open Destination -> search domestic airport DIN, non-airport Sa Pa, and intl IATA PVG
            const destInput = page.locator('#tp-destination');
            const destList = page.locator('#tp-destination-listbox');
            await destInput.click();
            await destList.waitFor({ state: 'visible' });

            await destInput.fill('dien bien');
            await expect(destList.locator('.tp-city-opt').first().locator('.tp-city-opt-code')).toHaveText('DIN');

            await destInput.fill('sa pa');
            const sapaOpt = destList.locator('.tp-city-opt').first();
            await expect(sapaOpt).toContainText('Sa Pa');
            await expect(sapaOpt.locator('.tp-city-opt-code')).toHaveText('~HAN');
            await expect(sapaOpt.locator('.tp-city-opt-code')).toHaveClass(/is-road/);
            await expect(sapaOpt).toContainText(lang === 'en' ? 'Rail/Road · near HAN' : 'Tàu/Xe · gần HAN');

            await destInput.fill('PVG');
            const shanghaiOpt = destList.locator('.tp-city-opt').first();
            await expect(shanghaiOpt).toContainText(lang === 'en' ? 'Shanghai' : 'Thượng Hải');
            await expect(shanghaiOpt.locator('.tp-city-opt-code')).toHaveText('PVG/SHA');
            await expect(shanghaiOpt).toContainText(lang === 'en' ? 'China' : 'Trung Quốc');
            await shanghaiOpt.dispatchEvent('mousedown');
            await expect(destInput).toHaveValue(lang === 'en' ? 'Shanghai' : 'Thượng Hải');

            // 4. Verify Submit enabled, badge visible, 0 horizontal overflow, 0 console errors
            await expect(page.locator('#btn-submit-trip')).toBeEnabled();
            const postMetrics = await page.evaluate(() => {
                const badge = document.querySelector<HTMLElement>('[data-city-combo="tp-destination"] [data-city-iata]');
                const toggle = document.querySelector<HTMLElement>('[data-city-combo="tp-destination"] [data-city-toggle]');
                const br = badge?.getBoundingClientRect();
                const tr = toggle?.getBoundingClientRect();
                return {
                    destBadge: badge?.textContent?.trim() || '',
                    badgeRight: br ? Math.round(br.right) : 0,
                    toggleLeft: tr ? Math.round(tr.left) : 999,
                    scrollW: document.documentElement.scrollWidth,
                    innerW: window.innerWidth
                };
            });
            expect(postMetrics.destBadge).toBe('PVG/SHA');
            expect(postMetrics.badgeRight, 'IATA badge must not overlap dropdown toggle button').toBeLessThanOrEqual(postMetrics.toggleLeft + 1);
            expect(postMetrics.scrollW).toBeLessThanOrEqual(postMetrics.innerW + 1);
            expect(consoleErrors).toEqual([]);
            expect(consoleWarnings, `Console warnings: ${consoleWarnings.join(' | ')}`).toEqual([]);

            await v8Coverage();
        });
    }
});
