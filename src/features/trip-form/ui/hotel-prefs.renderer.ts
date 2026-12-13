import { escapeHtml, t } from '../../../core';
import type { TripRequest } from '../../../core';

export const HOTEL_PERK_GROUPS: ReadonlyArray<{
    titleKey: string;
    options: ReadonlyArray<{ id: string; key: string }>;
}> = [
    {
        titleKey: 'form.perkGroupRoom',
        options: [
            { id: 'bidet', key: 'form.perkBidet' },
            { id: 'balcony', key: 'form.perkBalcony' },
            { id: 'bathtub', key: 'form.perkBathtub' },
            { id: 'family', key: 'form.perkFamily' }
        ]
    },
    {
        titleKey: 'form.perkGroupPolicy',
        options: [
            { id: 'breakfast', key: 'form.perkBreakfast' },
            { id: 'free_cancel', key: 'form.perkFreeCancel' }
        ]
    },
    {
        titleKey: 'form.perkGroupFacility',
        options: [
            { id: 'pool', key: 'form.perkPool' },
            { id: 'near_beach', key: 'form.perkNearBeach' },
            { id: 'airport_shuttle', key: 'form.perkShuttle' },
            { id: 'parking', key: 'form.perkParking' },
            { id: 'gym_spa', key: 'form.perkGymSpa' }
        ]
    }
];

export const HOTEL_PERK_OPTIONS = HOTEL_PERK_GROUPS.flatMap(g => [...g.options]);

export const HOTEL_PROPERTY_TYPES: ReadonlyArray<{
    id: 'hotels' | 'homes' | 'hostels';
    titleKey: string;
    descKey: string;
}> = [
    { id: 'hotels', titleKey: 'form.hotelTypeHotels', descKey: 'form.hotelTypeHotelsDesc' },
    { id: 'homes', titleKey: 'form.hotelTypeHomes', descKey: 'form.hotelTypeHomesDesc' },
    { id: 'hostels', titleKey: 'form.hotelTypeHostels', descKey: 'form.hotelTypeHostelsDesc' }
];

export const HOTEL_BUDGET_PRESETS = [
    { value: '< 1.000.000 đ/đêm', key: 'form.budgetUnder1m' },
    { value: '1.000.000 – 2.000.000 đ/đêm', key: 'form.budget1to2m' },
    { value: '2.000.000 – 3.500.000 đ/đêm', key: 'form.budget2to35m' },
    { value: '> 3.500.000 đ/đêm', key: 'form.budgetOver35m' }
] as const;

export function renderHotelPrefsFieldset(s: TripRequest): string {
    const selectedPerks = new Set(s.hotelPerks || []);
    const selectedTypes = new Set(s.hotelPropertyTypes || []);
    const minRating = s.hotelMinRating || 'any';
    const bedType = s.hotelBedType || 'any';
    const rooms = Math.max(1, s.hotelRooms || 1);

    return `
    <fieldset class="tp-fieldset tp-hotel-fieldset">
        <legend>${escapeHtml(t('form.sectionHotel'))}</legend>
        <div class="tp-grid tp-grid-3">
            <label class="tp-field">
                <span>${escapeHtml(t('form.hotelStars'))}</span>
                <select id="tp-hotel-stars" name="hotelStars">
                    <option value="any"${s.hotelStars === 'any' ? ' selected' : ''}>${escapeHtml(t('form.starsAny'))}</option>
                    <option value="3★"${s.hotelStars === '3★' ? ' selected' : ''}>${escapeHtml(t('form.stars3'))}</option>
                    <option value="4★"${s.hotelStars === '4★' ? ' selected' : ''}>${escapeHtml(t('form.stars4'))}</option>
                    <option value="5★"${s.hotelStars === '5★' ? ' selected' : ''}>${escapeHtml(t('form.stars5'))}</option>
                </select>
            </label>
            <label class="tp-field">
                <span>${escapeHtml(t('form.hotelMinRating'))}</span>
                <select id="tp-hotel-rating" name="hotelMinRating">
                    <option value="any"${minRating === 'any' ? ' selected' : ''}>${escapeHtml(t('form.ratingAny'))}</option>
                    <option value="8.0"${minRating === '8.0' ? ' selected' : ''}>${escapeHtml(t('form.rating80'))}</option>
                    <option value="8.5"${minRating === '8.5' ? ' selected' : ''}>${escapeHtml(t('form.rating85'))}</option>
                    <option value="9.0"${minRating === '9.0' ? ' selected' : ''}>${escapeHtml(t('form.rating90'))}</option>
                </select>
            </label>
            <label class="tp-field">
                <span>${escapeHtml(t('form.hotelRooms'))}</span>
                <input type="number" id="tp-hotel-rooms" name="hotelRooms" min="1" max="10" value="${rooms}">
            </label>
        </div>

        <div class="tp-field">
            <span>${escapeHtml(t('form.hotelType'))}</span>
            <div class="tp-prop-types" role="group" aria-label="${escapeHtml(t('form.hotelType'))}">
                ${HOTEL_PROPERTY_TYPES.map(pt => {
                    const active = selectedTypes.has(pt.id);
                    return `
                    <label class="tp-prop-type-card${active ? ' is-active' : ''}">
                        <input type="checkbox" name="hotelPropertyTypes" value="${pt.id}"${active ? ' checked' : ''}>
                        <div class="tp-prop-type-copy">
                            <strong>${escapeHtml(t(pt.titleKey))}</strong>
                            <span>${escapeHtml(t(pt.descKey))}</span>
                        </div>
                    </label>`;
                }).join('')}
            </div>
        </div>

        <div class="tp-grid tp-grid-3">
            <label class="tp-field">
                <span>${escapeHtml(t('form.hotelBedType'))}</span>
                <select id="tp-hotel-bed" name="hotelBedType">
                    <option value="any"${bedType === 'any' ? ' selected' : ''}>${escapeHtml(t('form.bedAny'))}</option>
                    <option value="king"${bedType === 'king' ? ' selected' : ''}>${escapeHtml(t('form.bedKing'))}</option>
                    <option value="twin"${bedType === 'twin' ? ' selected' : ''}>${escapeHtml(t('form.bedTwin'))}</option>
                    <option value="family"${bedType === 'family' ? ' selected' : ''}>${escapeHtml(t('form.bedFamily'))}</option>
                </select>
            </label>
            <label class="tp-field">
                <span>${escapeHtml(t('form.hotelArea'))}</span>
                <input type="text" id="tp-hotel-area" name="hotelArea"
                    value="${escapeHtml(s.hotelArea)}"
                    placeholder="${escapeHtml(t('form.hotelAreaPh'))}">
            </label>
            <div class="tp-field">
                <span>${escapeHtml(t('form.hotelBudget'))}</span>
                <input type="text" id="tp-hotel-budget" name="hotelBudget"
                    value="${escapeHtml(s.hotelBudget)}"
                    placeholder="${escapeHtml(t('form.hotelBudgetPh'))}"
                    aria-label="${escapeHtml(t('form.hotelBudget'))}">
                <div class="tp-budget-chips">
                    ${HOTEL_BUDGET_PRESETS.map(p => `<button type="button" class="tp-mini-chip${s.hotelBudget === p.value ? ' is-active' : ''}" data-budget-preset="${escapeHtml(p.value)}">${escapeHtml(t(p.key))}</button>`).join('')}
                </div>
            </div>
        </div>

        <div class="tp-field">
            <span>${escapeHtml(t('form.hotelPerksLabel'))}</span>
            <div class="tp-perk-groups" role="group" aria-label="${escapeHtml(t('form.hotelPerksLabel'))}">
                ${HOTEL_PERK_GROUPS.map(group => `
                    <div class="tp-perk-group">
                        <span class="tp-perk-group-title">${escapeHtml(t(group.titleKey))}</span>
                        <div class="tp-perk-chips">
                            ${group.options.map(opt => {
                                const active = selectedPerks.has(opt.id);
                                return `
                                <label class="tp-perk-chip${active ? ' is-active' : ''}">
                                    <input type="checkbox" name="hotelPerks" value="${opt.id}"${active ? ' checked' : ''}>
                                    <span>${escapeHtml(t(opt.key))}</span>
                                </label>`;
                            }).join('')}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>

        <label class="tp-field">
            <span>${escapeHtml(t('form.hotelAmenities'))}</span>
            <input type="text" id="tp-hotel-amenities" name="hotelAmenities"
                value="${escapeHtml(s.hotelAmenities)}"
                placeholder="${escapeHtml(t('form.hotelAmenitiesPh'))}">
        </label>
    </fieldset>`;
}
