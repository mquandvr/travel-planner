import { expect, type Page } from '@playwright/test';

const VI_DIACRITIC_RE = /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i;
const CJK_RE = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/;
const BARE_COORDS_RE = /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/;

export async function installClipboardSpy(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const win = window as unknown as { tpCopiedTexts?: string[] };
        win.tpCopiedTexts = [];
        const stub = {
            writeText: async (text: string) => {
                win.tpCopiedTexts = win.tpCopiedTexts || [];
                win.tpCopiedTexts.push(String(text));
            },
            readText: async () => (win.tpCopiedTexts?.at(-1) || '')
        };
        try {
            Object.defineProperty(navigator, 'clipboard', { value: stub, configurable: true });
        } catch {
            // fallback if browser locks navigator.clipboard
        }
    });
}

export async function readLastCopiedText(page: Page): Promise<string> {
    return page.evaluate(() => {
        const win = window as unknown as { tpCopiedTexts?: string[] };
        return win.tpCopiedTexts?.at(-1) || '';
    });
}

export function assertCanonicalEnglishAddress(text: string, label: string): void {
    expect(text.trim().length, `${label}: copied address must be non-empty`).toBeGreaterThan(3);
    expect(VI_DIACRITIC_RE.test(text), `${label}: copied address "${text}" must be canonical English without VI diacritics`).toBe(false);
    expect(CJK_RE.test(text), `${label}: copied address "${text}" must not contain raw CJK`).toBe(false);
    expect(BARE_COORDS_RE.test(text.trim()), `${label}: copied address "${text}" must not be bare lat,lng`).toBe(false);
}

const HOTEL_GMAPS_RE = /^https:\/\/www\.google\.com\/maps\/search\/([^/?#]+)(?:\/@-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,16z)?\/data=!3m1!4b1!4m8!2m7!5m5!5m4!1s(\d{4}-\d{2}-\d{2})!2i(\d+)!4m1!1i(\d+)!6e3!5m1!1e4$/;

export async function assertPlaceActionsInScope(
    page: Page,
    scopeSelector: string,
    label: string,
    opts: { shouldCheckPopoverClamp?: boolean; expectHotelStayUrl?: boolean } = {}
): Promise<string> {
    const actionsRoot = page.locator(`${scopeSelector} trip-place-actions`).first();
    await actionsRoot.waitFor({ state: 'visible', timeout: 8_000 });

    const copyBtn = actionsRoot.locator('[data-copy-addr]').first();
    await expect(copyBtn, `${label}: unified Copy button must be visible`).toBeVisible();
    const expectedAttr = (await copyBtn.getAttribute('data-copy-addr')) || '';
    assertCanonicalEnglishAddress(expectedAttr, `${label} [data-copy-addr]`);

    const countBefore = await page.evaluate(() => ((window as unknown as { tpCopiedTexts?: string[] }).tpCopiedTexts || []).length);
    await copyBtn.click();
    await page.locator('#toast-stack .toast-item').first().waitFor({ state: 'visible', timeout: 4_000 });
    const spyState = await page.evaluate(() => {
        const arr = (window as unknown as { tpCopiedTexts?: string[] }).tpCopiedTexts || [];
        return { count: arr.length, last: arr.at(-1) || '' };
    });
    if (spyState.count > countBefore) {
        expect(spyState.last, `${label}: clipboard writeText must match canonical English address`).toBe(expectedAttr);
    }

    const gmapsLink = actionsRoot.locator('a[href*="google.com/maps/search/"]').first();
    await expect(gmapsLink, `${label}: Google Maps link must exist in <trip-place-actions>`).toHaveCount(1);
    const href = (await gmapsLink.getAttribute('href')) || '';
    const rel = (await gmapsLink.getAttribute('rel')) || '';
    const target = (await gmapsLink.getAttribute('target')) || '';
    expect(target, `${label}: Google Maps link must open in new tab`).toBe('_blank');
    expect(rel, `${label}: Google Maps link must include noopener noreferrer`).toContain('noopener');
    expect(rel, `${label}: Google Maps link must include noreferrer`).toContain('noreferrer');

    const hotelMatch = HOTEL_GMAPS_RE.exec(href);
    if (opts.expectHotelStayUrl === true || (opts.expectHotelStayUrl === undefined && hotelMatch)) {
        expect(hotelMatch, `${label}: hotel Google Maps href "${href}" must pin checkIn/nights/guests`).not.toBeNull();
        const query = decodeURIComponent(hotelMatch![1]);
        assertCanonicalEnglishAddress(query, `${label} Google Maps hotel query`);
        expect(Number(hotelMatch![3]), `${label}: hotel nights must be >= 1`).toBeGreaterThanOrEqual(1);
        expect(Number(hotelMatch![4]), `${label}: hotel guests must be >= 1`).toBeGreaterThanOrEqual(1);
    } else {
        expect(href, `${label}: standard place Google Maps href must use ?api=1&query=`).toContain('google.com/maps/search/?api=1&query=');
        const parsed = new URL(href);
        const query = parsed.searchParams.get('query') || '';
        assertCanonicalEnglishAddress(query, `${label} Google Maps query`);
    }

    if (opts.shouldCheckPopoverClamp) {
        const details = actionsRoot.locator('details.tp-dir-more').first();
        if (await details.count() > 0 && await details.isVisible()) {
            const summary = details.locator('> summary');
            await summary.click();
            await expect(details).toHaveAttribute('open', '');
            const popBox = await details.locator('.tp-dir-popover').boundingBox();
            const vp = page.viewportSize() ?? { width: 1440, height: 900 };
            expect(popBox, `${label}: map popover must be visible when opened`).not.toBeNull();
            if (popBox) {
                expect(popBox.x, `${label}: popover left (${popBox.x}) clipped (< 12px)`).toBeGreaterThanOrEqual(12);
                expect(popBox.x + popBox.width, `${label}: popover right (${popBox.x + popBox.width}) exceeds viewport ${vp.width} - 12`).toBeLessThanOrEqual(vp.width - 12 + 0.5);
            }
            await summary.click();
        }
    }

    return expectedAttr;
}
