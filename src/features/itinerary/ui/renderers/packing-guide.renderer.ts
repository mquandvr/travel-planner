import { currentLang, escapeHtml, t } from '../../../../core';
import type { PackingItem, TripPlan } from '../../../../core';
import { detectHolidayPeakAdvisory } from '../../domain/lunar-calendar.helper';
import { buildLuggageConstraintAdvisory, buildSmartPackingList } from '../../domain/packing-advisor.helper';

const GROUP_LABELS: Record<PackingItem['group'], { vi: string; en: string }> = {
    clothing: { vi: 'Trang phục & Giày dép', en: 'Clothing & Footwear' },
    toiletries: { vi: 'Đồ vệ sinh & Chăm sóc da', en: 'Toiletries & Skincare' },
    electronics: { vi: 'Thiết bị điện tử', en: 'Electronics' },
    documents: { vi: 'Giấy tờ & Thanh toán', en: 'Documents & Payment' },
    essentials: { vi: 'Thuốc & Tiện ích', en: 'Meds & Essentials' }
};

function renderLuggageZoneBadge(zone: PackingItem['luggageZone'], isEn: boolean): string {
    if (zone === 'carry_on') return `<span class="tp-pack-zone is-carry">${escapeHtml(isEn ? 'Carry-on' : 'Xách tay')}</span>`;
    if (zone === 'checked') return `<span class="tp-pack-zone is-checked">${escapeHtml(isEn ? 'Checked' : 'Ký gửi')}</span>`;
    return '';
}

export function renderHolidayPeakBanner(plan: TripPlan): string {
    const lang = currentLang();
    const isEn = lang === 'en';
    const adv = detectHolidayPeakAdvisory(
        plan.request.departDate,
        plan.request.returnDate,
        plan.request.destination,
        lang
    );
    if (!adv.isPeak) return '';
    const tips = isEn ? adv.tipsEn : adv.tipsVi;
    return `
    <section class="tp-option-card tp-holiday-peak-card" aria-label="${escapeHtml(isEn ? adv.badgeEn : adv.badgeVi)}">
        <div class="tp-option-top">
            <h3>${escapeHtml(isEn ? adv.badgeEn : adv.badgeVi)}</h3>
            <span class="tp-tag tp-tag-warm">${escapeHtml(isEn ? 'Peak Alert' : 'Mùa cao điểm')}</span>
        </div>
        <ul class="tp-guide-list">
            ${tips.map(tip => `<li>${escapeHtml(tip)}</li>`).join('')}
        </ul>
    </section>`;
}

export function renderPackingAndLuggageSection(plan: TripPlan): string {
    const lang = currentLang();
    const isEn = lang === 'en';
    const advisory = buildLuggageConstraintAdvisory(plan, lang);
    const items = buildSmartPackingList(plan, lang);
    const packedCount = items.filter(it => it.packed).length;
    const destWx = plan.weather?.destination;
    const tempBadge = destWx ? `${destWx.avgMinC}–${destWx.avgMaxC}°C` : '';

    const groups: PackingItem['group'][] = ['clothing', 'toiletries', 'electronics', 'documents', 'essentials'];
    const groupedHtml = groups.map(grp => {
        const list = items.filter(it => it.group === grp);
        const grpLabel = isEn ? GROUP_LABELS[grp].en : GROUP_LABELS[grp].vi;
        return `
        <div class="tp-pack-group">
            <h4 class="tp-pack-group-title">${escapeHtml(grpLabel)}</h4>
            <ul class="tp-checklist tp-packing-list">
                ${list.map(it => `
                    <li class="tp-pack-item">
                        <label class="tp-check">
                            <input type="checkbox" data-pack-id="${escapeHtml(it.id)}"${it.packed ? ' checked' : ''}>
                            <span class="tp-pack-main${it.packed ? ' is-done-text' : ''}">
                                <span class="tp-pack-line-head">
                                    <strong>${escapeHtml(it.label)}</strong>
                                    <span class="tp-pack-qty tp-mono">${escapeHtml(it.qty)}</span>
                                    ${renderLuggageZoneBadge(it.luggageZone, isEn)}
                                </span>
                                ${it.note ? `<small class="tp-muted">${escapeHtml(it.note)}</small>` : ''}
                            </span>
                        </label>
                    </li>
                `).join('')}
            </ul>
        </div>`;
    }).join('');

    return `
    ${renderHolidayPeakBanner(plan)}
    <section class="tp-option-card tp-luggage-card${advisory.hasConflict ? ' is-conflict' : ''}" aria-labelledby="tp-luggage-title">
        <div class="tp-option-top">
            <h3 id="tp-luggage-title">${escapeHtml(t('guide.luggageLimitsTitle'))}</h3>
            ${advisory.hasConflict ? `<span class="tp-tag tp-tag-warm">${escapeHtml(t('guide.luggageConflictBadge'))}</span>` : ''}
        </div>
        <ul class="tp-guide-list tp-luggage-rules">
            <li>${escapeHtml(advisory.airlineSummary)}</li>
            ${advisory.railSummary ? `<li><strong>${escapeHtml(advisory.railSummary)}</strong></li>` : ''}
            <li>${escapeHtml(advisory.recommendation)}</li>
            <li><strong>${escapeHtml(advisory.powerbankRule)}</strong></li>
        </ul>
    </section>
    <section class="tp-option-card tp-packing-card" aria-labelledby="tp-packing-title">
        <details class="tp-packing-details" open>
            <summary class="tp-budget-card-head tp-packing-summary">
                <h3 id="tp-packing-title">${escapeHtml(t('guide.packingListTitle'))}${tempBadge ? ` <span class="tp-tag tp-mono">${escapeHtml(tempBadge)}</span>` : ''}</h3>
                <span class="tp-checklist-count tp-mono">${packedCount}/${items.length}</span>
            </summary>
            <div class="tp-packing-groups">${groupedHtml}</div>
        </details>
    </section>`;
}
