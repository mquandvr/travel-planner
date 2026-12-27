import { expect, type Page } from '@playwright/test';

function formatExpectedCompactVnd(vnd: number, lang: 'vi' | 'en'): string {
    const val = Math.round(Number(vnd) || 0);
    if (val <= 0) return lang === 'en' ? '0 VND' : '0 đ';
    if (val >= 1_000_000) {
        const m = val / 1_000_000;
        const txt = m % 1 === 0 ? m.toFixed(0) : m.toFixed(1);
        return lang === 'en' ? `${txt}M VND` : `${txt.replace('.', ',')}M đ`;
    }
    if (val >= 1_000) {
        const k = Math.round(val / 1_000);
        return lang === 'en' ? `${k}K VND` : `${k}K đ`;
    }
    return lang === 'en' ? `${val} VND` : `${val} đ`;
}

interface DayAuditRow {
    day: number;
    headerAttrVnd: number;
    headerTextVnd: number;
    pillAttrVnd: number;
    pillSubText: string;
    sumBlockAttrVnd: number;
    sumBlockTextVnd: number;
    leakedIncludedPrices: string[];
}

interface ItineraryPriceSnapshot {
    lang: 'vi' | 'en';
    guests: number;
    budgetBarVnd: number;
    days: DayAuditRow[];
}

async function readItineraryPriceSnapshot(page: Page): Promise<ItineraryPriceSnapshot> {
    return page.evaluate(() => {
        const parseVnd = (txt: string | null | undefined): number => {
            const digits = String(txt || '').replace(/[^\d]/g, '');
            return digits ? Number(digits) : 0;
        };
        const root = document.querySelector<HTMLElement>('page-itinerary');
        const lang: 'vi' | 'en' = document.documentElement.lang === 'en' ? 'en' : 'vi';
        const guestsAttr = root?.querySelector('trip-header-bar')?.getAttribute('guests') || '1';
        const guests = Math.max(1, Number(guestsAttr) || 1);
        const budgetBarVnd = parseVnd(root?.querySelector('#btn-toggle-budget-rail [data-bind="budget-amount"]')?.textContent);

        const pillsByDay = new Map<number, { attrVnd: number; subText: string }>();
        root?.querySelectorAll<HTMLButtonElement>('.tp-tl-day-strip .tp-day-card-pill[data-day-filter]').forEach(btn => {
            const d = Number(btn.dataset.dayFilter || 0);
            if (d <= 0) return;
            pillsByDay.set(d, {
                attrVnd: Number(btn.dataset.dayTotalVnd || 0),
                subText: btn.querySelector('.tp-day-pill-sub')?.textContent?.trim() || ''
            });
        });

        const days: DayAuditRow[] = [];
        root?.querySelectorAll<HTMLElement>('article.tp-day-card[data-day-num]').forEach(card => {
            const day = Number(card.dataset.dayNum || 0);
            const headerEl = card.querySelector<HTMLElement>('.tp-day-cost-val[data-day-header-vnd]');
            const headerAttrVnd = headerEl ? Number(headerEl.dataset.dayHeaderVnd || 0) : 0;
            const headerTextVnd = headerEl ? parseVnd(headerEl.textContent) : 0;

            let sumBlockAttrVnd = 0;
            let sumBlockTextVnd = 0;
            card.querySelectorAll<HTMLElement>('[data-block-cost-vnd]').forEach(el => {
                sumBlockAttrVnd += Number(el.dataset.blockCostVnd || 0);
                sumBlockTextVnd += parseVnd(el.textContent);
            });

            const leakedIncludedPrices: string[] = [];
            card.querySelectorAll<HTMLElement>('[data-cost-kind="included-hotel"], [data-cost-kind="included-transport"]').forEach(el => {
                const txt = el.textContent?.trim() || '';
                if (/\d{1,3}(?:[.,]\d{3})+/.test(txt)) leakedIncludedPrices.push(txt);
            });

            const pill = pillsByDay.get(day) ?? { attrVnd: -1, subText: '' };
            days.push({
                day,
                headerAttrVnd,
                headerTextVnd,
                pillAttrVnd: pill.attrVnd,
                pillSubText: pill.subText,
                sumBlockAttrVnd,
                sumBlockTextVnd,
                leakedIncludedPrices
            });
        });

        return { lang, guests, budgetBarVnd, days };
    });
}

function assertSnapshotZeroDelta(snap: ItineraryPriceSnapshot, label: string): void {
    expect(snap.days.length, `${label}: expected at least 1 rendered itinerary day`).toBeGreaterThan(0);
    for (const d of snap.days) {
        expect(d.leakedIncludedPrices, `${label} Day ${d.day}: included hotel/transport stop leaked currency`).toEqual([]);
        expect(d.sumBlockAttrVnd, `${label} Day ${d.day}: sum(block attr) !== header attr`).toBe(d.headerAttrVnd);
        expect(d.sumBlockTextVnd, `${label} Day ${d.day}: sum(block visible text) !== header visible text`).toBe(d.headerTextVnd);
        expect(d.headerAttrVnd, `${label} Day ${d.day}: header !== pill data-day-total-vnd`).toBe(d.pillAttrVnd);
        if (d.headerAttrVnd > 0) {
            expect(d.pillSubText, `${label} Day ${d.day}: pill subtext must match compact header total`).toBe(
                formatExpectedCompactVnd(d.headerAttrVnd, snap.lang)
            );
        }
    }
}

export async function assertItineraryDailyPriceSync(page: Page, label: string): Promise<void> {
    const allDaysPill = page.locator('page-itinerary .tp-tl-day-strip button[data-day-filter="0"]');
    if (await allDaysPill.isVisible()) {
        await allDaysPill.click();
    }

    const groupBtn = page.locator('page-itinerary button[data-price-mode="group"]');
    const perPersonBtn = page.locator('page-itinerary button[data-price-mode="perPerson"]');

    await groupBtn.click();
    await expect(groupBtn).toHaveAttribute('aria-pressed', 'true');
    const groupSnap = await readItineraryPriceSnapshot(page);
    assertSnapshotZeroDelta(groupSnap, `${label}[group]`);

    await perPersonBtn.click();
    await expect(perPersonBtn).toHaveAttribute('aria-pressed', 'true');
    const perPersonSnap = await readItineraryPriceSnapshot(page);
    assertSnapshotZeroDelta(perPersonSnap, `${label}[perPerson]`);

    if (groupSnap.guests > 1 && groupSnap.budgetBarVnd > 0) {
        expect(perPersonSnap.budgetBarVnd, `${label}: budget bar perPerson must equal round(group / guests)`).toBe(
            Math.round(groupSnap.budgetBarVnd / groupSnap.guests)
        );
        for (const gDay of groupSnap.days) {
            if (gDay.headerAttrVnd <= 0) continue;
            const pDay = perPersonSnap.days.find(item => item.day === gDay.day);
            expect(pDay, `${label}: missing Day ${gDay.day} in perPerson snapshot`).toBeTruthy();
            expect(pDay!.headerAttrVnd, `${label} Day ${gDay.day}: perPerson day total must scale down for ${groupSnap.guests} guests`).toBeLessThan(gDay.headerAttrVnd);
        }
    }

    // Restore group mode for subsequent assertions
    await groupBtn.click();
    await expect(groupBtn).toHaveAttribute('aria-pressed', 'true');
}
