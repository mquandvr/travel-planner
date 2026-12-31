import { expect, test, type Page } from '@playwright/test';
import { createShanghaiTrip, mockExternalNetwork, seedTrips } from './fixtures/trip-fixtures';

const SAMPLE_CSV = [
    '### 1_LichTrinh',
    'Ngay,ThanhPho,KhungGio,HoatDong,DiChuyen,GioMoCua,ChiPhiVND,Meo',
    '2027-02-07,Thuong Hai,09:00-11:00,Check-in Khach san The Bund Promenade UltraLongUnbrokenSegmentTest1234567890,Metro Line 2,08:00-22:00,1200000,Mang ho chieu',
    '2027-02-07,Thuong Hai,12:00-14:00,An trua Gia Gia Thang Bao,Di bo 5p,11:00-20:00,350000,Den som',
    '2027-02-08,To Chau,08:30-11:30,Chuyet Chinh Vien,Tau HSR 30p,07:30-17:30,450000,Dat ve truoc',
    '2027-02-09,Hang Chau,08:00-12:00,Tay Ho Du Thuyen & Pho Co Ha Phuong,Taxi DiDi 20p,07:00-21:00,600000,Di som tranh dong'
].join('\n');

const VARIANTS: Array<{ lang: 'vi' | 'en'; scheme: 'light' | 'dark' }> = [
    { lang: 'vi', scheme: 'light' },
    { lang: 'en', scheme: 'dark' }
];

async function assertNoOverflow(page: Page, label: string): Promise<void> {
    const m = await page.evaluate(() => {
        const dlg = document.querySelector<HTMLElement>('#tp-hist-import-dialog');
        const body = dlg?.querySelector<HTMLElement>('.tp-imp-dlg-body');
        const preview = dlg?.querySelector<HTMLElement>('#tp-imp-preview-box');
        return {
            docScrollW: document.documentElement.scrollWidth,
            winW: window.innerWidth,
            bodyScrollW: body ? body.scrollWidth : 0,
            bodyClientW: body ? body.clientWidth : 0,
            previewScrollW: preview ? preview.scrollWidth : 0,
            previewClientW: preview ? preview.clientWidth : 0
        };
    });
    expect(m.docScrollW, `${label}: doc overflow ${m.docScrollW} > ${m.winW}`).toBeLessThanOrEqual(m.winW);
    expect(m.bodyScrollW, `${label}: body overflow ${m.bodyScrollW} > ${m.bodyClientW}`).toBeLessThanOrEqual(m.bodyClientW + 1);
    if (m.previewClientW > 0) {
        expect(m.previewScrollW, `${label}: preview overflow ${m.previewScrollW} > ${m.previewClientW}`).toBeLessThanOrEqual(m.previewClientW + 1);
    }
}

async function assertPinnedChromeDuringScroll(page: Page, label: string): Promise<void> {
    const res = await page.evaluate(() => {
        const dlg = document.querySelector<HTMLElement>('#tp-hist-import-dialog');
        const head = dlg?.querySelector<HTMLElement>('.tp-imp-dlg-head');
        const tabs = dlg?.querySelector<HTMLElement>('.tp-imp-tabs');
        const body = dlg?.querySelector<HTMLElement>('.tp-imp-dlg-body');
        const foot = dlg?.querySelector<HTMLElement>('#tp-imp-dlg-foot');
        if (!dlg || !head || !tabs || !body) return null;

        const before = {
            bgY: window.scrollY,
            headTop: head.getBoundingClientRect().top,
            tabsTop: tabs.getBoundingClientRect().top,
            footBottom: foot ? foot.getBoundingClientRect().bottom : null
        };
        const maxScroll = Math.max(0, body.scrollHeight - body.clientHeight);
        body.scrollTop = maxScroll;
        const touchStart = new Event('touchstart', { bubbles: true, cancelable: true });
        Object.defineProperty(touchStart, 'touches', { value: [{ clientX: 180, clientY: 320 }] });
        const touchMove = new Event('touchmove', { bubbles: true, cancelable: true });
        Object.defineProperty(touchMove, 'touches', { value: [{ clientX: 180, clientY: 220 }] });
        body.dispatchEvent(touchStart);
        body.dispatchEvent(touchMove);
        const after = {
            bgY: window.scrollY,
            headTop: head.getBoundingClientRect().top,
            tabsTop: tabs.getBoundingClientRect().top,
            footBottom: foot ? foot.getBoundingClientRect().bottom : null,
            scrollTop: body.scrollTop,
            maxScroll,
            touchChainingBlocked: touchMove.defaultPrevented
        };
        return { before, after };
    });

    expect(res, `${label}: dialog elements must exist`).not.toBeNull();
    if (!res) return;
    expect(Math.abs(res.after.headTop - res.before.headTop), `${label}: header moved during scroll`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(res.after.tabsTop - res.before.tabsTop), `${label}: tabs moved during scroll`).toBeLessThanOrEqual(0.5);
    if (res.before.footBottom !== null && res.after.footBottom !== null) {
        expect(Math.abs(res.after.footBottom - res.before.footBottom), `${label}: footer moved during scroll`).toBeLessThanOrEqual(0.5);
    }
    expect(Math.abs(res.after.bgY - res.before.bgY), `${label}: background scrollY drifted`).toBe(0);
    expect(res.after.touchChainingBlocked, `${label}: boundary touchmove must not chain`).toBe(true);
}

test.describe('History Import Dialog: Mobile Full-Viewport Lock & 3-Tab Panels', () => {
    for (const v of VARIANTS) {
        test(`[${v.lang}/${v.scheme}] locks full viewport on Mobile (375x812 & 390x844), isolates 3 tabs, and keeps Desktop modal intact`, async ({ page }, testInfo) => {
            const consoleErrors: string[] = [];
            const consoleWarnings: string[] = [];
            const httpFailures: string[] = [];
            page.on('console', msg => {
                if (msg.type() === 'error') consoleErrors.push(msg.text());
                if (msg.type() === 'warning') consoleWarnings.push(msg.text());
            });
            page.on('pageerror', err => consoleErrors.push(String(err)));
            page.on('response', res => {
                if (res.status() >= 400 && !res.url().includes('favicon')) {
                    httpFailures.push(`${res.status()} ${res.url()}`);
                }
            });

            await mockExternalNetwork(page);
            await page.goto('/?env=test#home', { waitUntil: 'domcontentloaded' });
            await seedTrips(page, [createShanghaiTrip()]);
            await page.evaluate(({ lang, scheme }) => {
                localStorage.setItem('tp_lang', lang);
                localStorage.setItem('tp_color_scheme', scheme);
            }, v);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await expect(page.locator('#btn-hist-excel-ai')).toBeVisible({ timeout: 15000 });

            await page.locator('#btn-hist-excel-ai').click();
            const dlg = page.locator('#tp-hist-import-dialog');
            await expect(dlg).toBeVisible({ timeout: 10000 });

            const isMobileProject = testInfo.project.name === 'mobile';
            if (isMobileProject) {
                for (const vp of [{ width: 375, height: 812 }, { width: 390, height: 844 }]) {
                    await page.setViewportSize(vp);
                    const tag = `${v.lang}/${v.scheme}/${vp.width}x${vp.height}`;

                    // Tab 1: Import — full viewport lock + tap targets >= 44px + 1 panel only
                    await page.locator('#tp-imp-tab-import').click();
                    const geom = await page.evaluate(() => {
                        const d = document.querySelector<HTMLElement>('#tp-hist-import-dialog')!;
                        const closeBtn = d.querySelector<HTMLElement>('#btn-imp-dlg-close')!;
                        const tabs = Array.from(d.querySelectorAll<HTMLElement>('[data-imp-tab]')).map(el => el.getBoundingClientRect());
                        const panels = d.querySelectorAll('[data-imp-panel]');
                        const dr = d.getBoundingClientRect();
                        const cs = getComputedStyle(d);
                        return {
                            pos: cs.position,
                            overflowX: cs.overflowX,
                            top: Math.round(dr.top),
                            left: Math.round(dr.left),
                            width: Math.round(dr.width),
                            height: Math.round(dr.height),
                            winW: window.innerWidth,
                            winH: window.innerHeight,
                            closeH: closeBtn.getBoundingClientRect().height,
                            minTabH: Math.min(...tabs.map(r => r.height)),
                            panelCount: panels.length,
                            activePanel: panels[0]?.getAttribute('data-imp-panel') || ''
                        };
                    });
                    expect(geom.pos, `${tag}: fixed position`).toBe('fixed');
                    expect(geom.top, `${tag}: top=0`).toBe(0);
                    expect(geom.left, `${tag}: left=0`).toBe(0);
                    expect(geom.width, `${tag}: full width`).toBe(vp.width);
                    expect(geom.height, `${tag}: full height 100dvh`).toBe(vp.height);
                    expect(geom.closeH, `${tag}: back button >= 44px`).toBeGreaterThanOrEqual(44);
                    expect(geom.minTabH, `${tag}: tab buttons >= 44px`).toBeGreaterThanOrEqual(44);
                    expect(geom.panelCount, `${tag}: strictly 1 tabpanel`).toBe(1);
                    expect(geom.activePanel).toBe('import');
                    await assertNoOverflow(page, `${tag}:import-initial`);

                    // Paste CSV -> Preview + Pinned Footer CTA
                    await page.locator('#tp-imp-paste-text').fill(SAMPLE_CSV);
                    await page.locator('#btn-imp-parse-paste').click();
                    await expect(page.locator('#tp-imp-preview-box')).toBeVisible();
                    await expect(page.locator('#tp-imp-dlg-foot #btn-imp-confirm-save')).toBeVisible();
                    const footRect = await page.locator('#tp-imp-dlg-foot').evaluate(el => {
                        const r = el.getBoundingClientRect();
                        return { bottom: Math.round(r.bottom), height: r.height };
                    });
                    expect(footRect.bottom, `${tag}: footer pinned within viewport`).toBeLessThanOrEqual(vp.height + 1);
                    expect(footRect.height, `${tag}: footer height >= 44px`).toBeGreaterThanOrEqual(44);
                    await assertNoOverflow(page, `${tag}:import-preview`);
                    await assertPinnedChromeDuringScroll(page, `${tag}:import-scroll`);

                    // Tab 2: Template — strictly 1 panel, footer hidden, scrollTop=0
                    await page.locator('#tp-imp-tab-template').click();
                    await expect(page.locator('[data-imp-panel="template"]')).toBeVisible();
                    expect(await page.locator('[data-imp-panel]').count()).toBe(1);
                    expect(await page.locator('#tp-imp-dlg-foot').count()).toBe(0);
                    expect(await page.locator('.tp-imp-dlg-body').evaluate(el => el.scrollTop)).toBe(0);
                    await assertNoOverflow(page, `${tag}:template`);

                    // Tab 3: AI Prompt — strictly 1 panel, pinned chrome on internal scroll
                    await page.locator('#tp-imp-tab-ai').click();
                    await expect(page.locator('[data-imp-panel="ai"]')).toBeVisible();
                    expect(await page.locator('[data-imp-panel]').count()).toBe(1);
                    await expect(page.locator('#tp-imp-dlg-foot #btn-imp-confirm-save')).toBeVisible();
                    await assertNoOverflow(page, `${tag}:ai`);
                    await assertPinnedChromeDuringScroll(page, `${tag}:ai-scroll`);
                }
            } else {
                // Desktop (1440x900): centered bounded modal, desktop close icon, 3 isolated tabs
                const desktopGeom = await page.evaluate(() => {
                    const d = document.querySelector<HTMLElement>('#tp-hist-import-dialog')!;
                    const r = d.getBoundingClientRect();
                    const deskClose = d.querySelector<HTMLElement>('.tp-fs-desktop-close')!;
                    const mobBack = d.querySelector<HTMLElement>('.tp-fs-mobile-back')!;
                    return {
                        width: Math.round(r.width),
                        winW: window.innerWidth,
                        deskCloseVisible: getComputedStyle(deskClose).display !== 'none',
                        mobBackHidden: getComputedStyle(mobBack).display === 'none',
                        panelCount: d.querySelectorAll('[data-imp-panel]').length
                    };
                });
                expect(desktopGeom.width).toBeLessThanOrEqual(745);
                expect(desktopGeom.width).toBeLessThan(desktopGeom.winW);
                expect(desktopGeom.deskCloseVisible).toBe(true);
                expect(desktopGeom.mobBackHidden).toBe(true);
                expect(desktopGeom.panelCount).toBe(1);
                await assertNoOverflow(page, `desktop/${v.lang}/${v.scheme}:import`);

                await page.locator('#tp-imp-tab-template').click();
                expect(await page.locator('[data-imp-panel]').count()).toBe(1);
                await expect(page.locator('[data-imp-panel="template"]')).toBeVisible();

                await page.locator('#tp-imp-tab-ai').click();
                expect(await page.locator('[data-imp-panel]').count()).toBe(1);
                await expect(page.locator('[data-imp-panel="ai"]')).toBeVisible();
                await assertNoOverflow(page, `desktop/${v.lang}/${v.scheme}:ai`);
            }

            expect(consoleErrors, '0 console/page errors').toEqual([]);
            expect(consoleWarnings, '0 console warnings').toEqual([]);
            expect(httpFailures, '0 HTTP >= 400').toEqual([]);
        });
    }
});
