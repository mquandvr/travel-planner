import { escapeHtml, formatDateDdMmYyyy, t } from '../../../core';
import type { TripPlan } from '../../../core';
import { formatVnd } from '../domain/itinerary-export';
import { renderFlightsSection, type FlightFilterState, type FlightLegTab, type PriceDisplayMode } from './itinerary-flights.renderer';
import { renderHotelsSection, type HotelFilterState } from './itinerary-hotels.renderer';
import { renderWeatherPanel } from './itinerary-weather.renderer';
import { DAY_COLORS } from './trip-map.element';

function sanitizeHttpUrl(raw: string): string {
    const trimmed = String(raw || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : '#';
}

function dayColorFor(day: number): string {
    return DAY_COLORS[(Math.max(1, day || 1) - 1) % DAY_COLORS.length];
}
import { findDayWeather, findHourlyWeather } from '../infrastructure/weather.api';

const DEFAULT_HOTEL_FILTER: HotelFilterState = { star: 'all', propType: 'all', quick: 'all', sort: 'recommended' };
const DEFAULT_FLIGHT_FILTER: FlightFilterState = { sort: 'best', stops: 'all', airline: 'all', timeWindow: 'all' };

export type StaySubTab = 'flights' | 'hotels';

export interface StayTabViewOpts {
    subTab: StaySubTab;
    flightFilter: FlightFilterState;
    expandedFlightId: string | null;
    flightPage: number;
    flightsLoading: boolean;
    hotelFilter: HotelFilterState;
    activePhotoByHotel: Record<string, number>;
    hotelPage: number;
    hotelsLoading: boolean;
    focusedHotelId: string | null;
    showHotelMap: boolean;
    priceMode: PriceDisplayMode;
    activeFlightLeg: FlightLegTab;
}

export function renderFlightsStep(
    plan: TripPlan,
    opts: Partial<StayTabViewOpts> = {}
): string {
    const chosenFlight = plan.flights.find(f => f.selected) || plan.flights[0];
    return `
    <div class="tp-tab-stack">
        ${renderFlightsSection(
            plan,
            opts.flightFilter || DEFAULT_FLIGHT_FILTER,
            opts.expandedFlightId ?? null,
            opts.flightPage || 1,
            Boolean(opts.flightsLoading),
            opts.priceMode || 'group',
            opts.activeFlightLeg || 'outbound'
        )}
        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked">
                ${chosenFlight ? `✈ ${escapeHtml(chosenFlight.airline)} (${escapeHtml(chosenFlight.departureTime)})` : ''}
            </span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="hotels">
                ${escapeHtml(t('stay.btnNextHotels'))}
            </button>
        </div>
    </div>`;
}

export function renderHotelsStep(
    plan: TripPlan,
    opts: Partial<StayTabViewOpts> = {}
): string {
    const chosenHotel = plan.hotels.find(h => h.selected) || plan.hotels[0];
    return `
    <div class="tp-tab-stack">
        ${renderHotelsSection(
            plan,
            opts.hotelFilter || DEFAULT_HOTEL_FILTER,
            opts.activePhotoByHotel || {},
            opts.hotelPage || 1,
            Boolean(opts.hotelsLoading),
            opts.focusedHotelId ?? null,
            opts.showHotelMap !== false,
            opts.priceMode || 'group'
        )}
        <div class="tp-step-footer-cta">
            <span class="tp-muted tp-stay-picked">
                ${chosenHotel ? `🏨 ${escapeHtml(chosenHotel.name)}` : ''}
            </span>
            <button type="button" class="btn btn-accent btn-sm" data-next-tab="map">
                ${escapeHtml(t('stay.btnNextMap'))}
            </button>
        </div>
    </div>`;
}

export function renderStayTab(
    plan: TripPlan,
    opts: Partial<StayTabViewOpts> = {}
): string {
    const subTab: StaySubTab = opts.subTab || 'flights';
    const chosenFlight = plan.flights.find(f => f.selected) || plan.flights[0];
    const chosenHotel = plan.hotels.find(h => h.selected) || plan.hotels[0];

    return `
    <div class="tp-tab-stack">
        <div class="tp-stay-bar-row">
            <div class="tp-stay-subtabs" role="tablist" aria-label="${escapeHtml(t('stay.subTabAria'))}">
                <button type="button" role="tab" class="tp-stay-subtab${subTab === 'flights' ? ' is-active' : ''}"
                    aria-selected="${subTab === 'flights' ? 'true' : 'false'}" data-stay-sub="flights">
                    <span>✈ ${escapeHtml(t('stay.subFlights'))}</span>
                    <span class="tp-cat-count tp-mono">${plan.flights.length}</span>
                </button>
                <button type="button" role="tab" class="tp-stay-subtab${subTab === 'hotels' ? ' is-active' : ''}"
                    aria-selected="${subTab === 'hotels' ? 'true' : 'false'}" data-stay-sub="hotels">
                    <span>🏨 ${escapeHtml(t('stay.subHotels'))}</span>
                    <span class="tp-cat-count tp-mono">${plan.hotels.length}</span>
                </button>
            </div>
            <div class="tp-stay-bar-right">
                <span class="tp-muted tp-stay-picked">
                    ${chosenFlight ? `${escapeHtml(chosenFlight.airline)} (${escapeHtml(chosenFlight.departureTime)})` : ''}
                    ${chosenFlight && chosenHotel ? ' · ' : ''}
                    ${chosenHotel ? escapeHtml(chosenHotel.name) : ''}
                </span>
                <button type="button" class="btn btn-accent btn-sm" data-next-tab="map">
                    ${escapeHtml(t('stay.btnNextMap'))}
                </button>
            </div>
        </div>

        ${subTab === 'flights'
            ? renderFlightsSection(
                plan,
                opts.flightFilter || DEFAULT_FLIGHT_FILTER,
                opts.expandedFlightId ?? null,
                opts.flightPage || 1,
                Boolean(opts.flightsLoading),
                opts.priceMode || 'group',
                opts.activeFlightLeg || 'outbound'
            )
            : renderHotelsSection(
                plan,
                opts.hotelFilter || DEFAULT_HOTEL_FILTER,
                opts.activePhotoByHotel || {},
                opts.hotelPage || 1,
                Boolean(opts.hotelsLoading),
                opts.focusedHotelId ?? null,
                opts.showHotelMap !== false,
                opts.priceMode || 'group'
            )}
    </div>`;
}

export function renderDaysTab(plan: TripPlan, activeDay: number, weatherLoading = false): string {
    const visibleDays = activeDay === 0
        ? plan.itinerary
        : plan.itinerary.filter(d => d.day === activeDay);

    return `
    <div class="tp-tab-stack">
        ${renderWeatherPanel(plan, weatherLoading)}

        <div class="tp-day-pills" role="group" aria-label="${escapeHtml(t('res.tabDays'))}">
            <button type="button" class="tp-pill${activeDay === 0 ? ' is-active' : ''}" data-day-filter="0">${escapeHtml(t('res.allDays'))}</button>
            ${plan.itinerary.map(d => {
                const dc = dayColorFor(d.day);
                return `
                <button type="button" class="tp-pill has-day-color${activeDay === d.day ? ' is-active' : ''}" data-day-filter="${d.day}" style="--day-color:${dc};">
                    ${escapeHtml(t('res.dayPrefix'))} ${d.day} (${d.blocks.length})
                </button>`;
            }).join('')}
        </div>
        <p class="tp-muted tp-days-hint">${escapeHtml(t('res.dragHint'))}</p>

        <div class="tp-days-list">
            ${visibleDays.map(day => {
                const dayWx = findDayWeather(plan.weather, day.date);
                const dc = dayColorFor(day.day);
                return `
                <article class="tp-day-card has-day-color" style="--day-color:${dc};">
                    <header class="tp-day-head">
                        <span class="tp-day-num tp-mono">${escapeHtml(t('res.dayPrefix'))} ${day.day}</span>
                        <div class="tp-day-head-main">
                            <h4>${escapeHtml(day.title)}</h4>
                            <div class="tp-day-submeta">
                                <span class="tp-muted tp-mono">${escapeHtml(formatDateDdMmYyyy(day.date))}</span>
                                ${dayWx ? `<span class="tp-day-wx tp-mono">${escapeHtml(dayWx.icon)} ${dayWx.minC}–${dayWx.maxC}°C · ${dayWx.rainProb}% ${escapeHtml(t('wx.rainShort'))}</span>` : ''}
                                ${typeof day.totalDistanceKm === 'number' && day.totalDistanceKm > 0
                                    ? `<span class="tp-day-stat tp-mono">${escapeHtml(t('res.dayDistance'))}: ${day.totalDistanceKm} km</span>` : ''}
                                ${typeof day.estimatedDayCostVnd === 'number' && day.estimatedDayCostVnd > 0
                                    ? `<span class="tp-day-stat tp-mono">${escapeHtml(t('res.dayEstCost'))}: ${escapeHtml(formatVnd(day.estimatedDayCostVnd))}</span>` : ''}
                            </div>
                        </div>
                    </header>
                    <ol class="tp-timeline">
                        ${day.blocks.map((b, bIdx) => {
                            const hrWx = findHourlyWeather(dayWx, b.time);
                            const cleanCost = b.costNote && !/chưa có giá|chưa nêu|tùy món/i.test(b.costNote)
                                ? b.costNote
                                : (typeof b.estimatedCostVnd === 'number' && b.estimatedCostVnd > 0 ? formatVnd(b.estimatedCostVnd) : (b.costNote || ''));
                            const cleanAddr = (b.address || '').replace(/\s*\(nguồn không ghi số nhà\)\s*/gi, '').trim();
                            const addrText = cleanAddr ? `${b.place}, ${cleanAddr}` : `${b.place}, ${plan.request.destination}`;
                            const qEnc = encodeURIComponent(addrText);
                            const facts: Array<{ label: string; value: string; mono?: boolean }> = [];
                            if (b.openHours) facts.push({ label: t('place.openHoursLabel'), value: b.openHours, mono: true });
                            if (cleanCost) facts.push({ label: t('res.metaCost'), value: cleanCost, mono: true });
                            if (b.transport) facts.push({ label: t('res.metaTransport'), value: b.transport });

                            return `
                            <li class="tp-slot" draggable="true" data-slot-day="${day.day}" data-slot-idx="${bIdx}">
                                <div class="tp-slot-time">
                                    <div class="tp-slot-time-top">
                                        <span class="tp-slot-drag-handle" aria-label="${escapeHtml(t('res.dragAria'))}" title="${escapeHtml(t('res.dragAria'))}">⋮⋮</span>
                                        <input type="time" name="slot-time-${day.day}-${bIdx}" class="tp-slot-time-input tp-mono"
                                            data-block-time-day="${day.day}"
                                            data-block-time-idx="${bIdx}"
                                            value="${escapeHtml(b.time)}"
                                            aria-label="${escapeHtml(t('res.editTimeAria'))}: ${escapeHtml(b.place)}">
                                    </div>
                                    <div class="tp-slot-time-badges">
                                        <small>${escapeHtml(b.period)}</small>
                                        ${b.category ? `<span class="tp-cat-pill is-${b.category}">${escapeHtml(t(`map.cat.${b.category}`))}</span>` : ''}
                                    </div>
                                    ${hrWx ? `<span class="tp-slot-wx tp-mono" title="${escapeHtml(hrWx.condition)}">${escapeHtml(hrWx.icon)} ${hrWx.tempC}°C · ${hrWx.rainProb}%</span>` : ''}
                                </div>
                                <div class="tp-slot-body">
                                    <div class="tp-slot-title-row">
                                        <strong>${escapeHtml(b.place)}</strong>
                                        <div class="tp-slot-actions">
                                            ${bIdx > 0 ? `<button type="button" class="btn btn-sm tp-slot-order-btn" data-block-move-day="${day.day}" data-block-move-idx="${bIdx}" data-block-move-dir="-1" aria-label="${escapeHtml(t('res.moveUpAria'))}">↑</button>` : ''}
                                            ${bIdx < day.blocks.length - 1 ? `<button type="button" class="btn btn-sm tp-slot-order-btn" data-block-move-day="${day.day}" data-block-move-idx="${bIdx}" data-block-move-dir="1" aria-label="${escapeHtml(t('res.moveDownAria'))}">↓</button>` : ''}
                                            ${b.placeId ? `<button type="button" class="btn btn-sm tp-slot-map-btn tp-btn-map-jump" data-jump-map-id="${escapeHtml(b.placeId)}" data-jump-map-day="${day.day}">${escapeHtml(t('res.btnViewOnMap'))}</button>` : ''}
                                        </div>
                                    </div>
                                    ${(b.dishOrActivity || b.detail) ? `<p class="tp-slot-desc">${escapeHtml(b.dishOrActivity || b.detail)}</p>` : ''}
                                    ${Array.isArray(b.signatureItems) && b.signatureItems.length > 0 ? `
                                        <div class="tp-sig-row tp-slot-sigs">
                                            <span class="tp-sig-label">${escapeHtml(t('place.signatureLabel'))}:</span>
                                            ${b.signatureItems.slice(0, 3).map(sig => `<span class="tp-sig-chip">${escapeHtml(sig)}</span>`).join('')}
                                        </div>
                                    ` : ''}
                                    ${facts.length > 0 ? `
                                        <dl class="tp-slot-facts is-compact">
                                            ${facts.map(f => `
                                                <div class="tp-fact">
                                                    <dt>${escapeHtml(f.label)}</dt>
                                                    <dd${f.mono ? ' class="tp-mono"' : ''}>${escapeHtml(f.value)}</dd>
                                                </div>
                                            `).join('')}
                                        </dl>
                                    ` : ''}
                                    <div class="tp-slot-addr-bar">
                                        <span class="tp-slot-addr-text" title="${escapeHtml(addrText)}">${escapeHtml(addrText)}</span>
                                        <div class="tp-slot-addr-actions">
                                            <button type="button" class="btn btn-sm tp-btn-copy-addr" data-copy-addr="${escapeHtml(addrText)}">${escapeHtml(t('res.btnCopyAddr'))}</button>
                                            <a class="btn btn-sm tp-btn-gmaps" href="https://www.google.com/maps/search/?api=1&amp;query=${qEnc}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('res.btnGoogleMaps'))} ↗</a>
                                            <a class="btn btn-sm tp-btn-amap" href="https://ditu.amap.com/search?query=${qEnc}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('res.btnAmap'))} ↗</a>
                                        </div>
                                    </div>
                                    ${b.tip && b.tip !== b.transport ? `<p class="tp-slot-tip"><span>${escapeHtml(t('res.tipLabel'))}:</span> ${escapeHtml(b.tip)}</p>` : ''}
                                </div>
                            </li>`;
                        }).join('')}
                    </ol>
                </article>`;
            }).join('')}
        </div>
    </div>`;
}

export function renderBudgetTab(plan: TripPlan, priceMode: PriceDisplayMode = 'group'): string {
    const guests = Math.max(1, Number(plan.request.adults || 1) + Number(plan.request.children || 0));
    const chosenOut = plan.flights.find(f => f.selected) || plan.flights[0] || null;
    const chosenRet = (plan.returnFlights || []).find(f => f.selected) || (plan.returnFlights || [])[0] || null;
    const chosenHotel = plan.hotels.find(h => h.selected) || plan.hotels[0] || null;
    const nights = Math.max(1, (plan.request.days || 2) - 1);
    const rooms = Math.max(1, plan.request.hotelRooms || Math.ceil(guests / 2));

    const roundTransportUp = (vnd: number) => {
        const step = priceMode === 'perPerson' ? 50000 : 100000;
        return vnd > 0 ? Math.ceil(vnd / step) * step : 0;
    };
    const scale = (vnd: number, isTransport = false) => {
        const raw = priceMode === 'perPerson' ? Math.round(vnd / guests) : vnd;
        return isTransport ? roundTransportUp(raw) : raw;
    };

    const computedItems = plan.budget.items.map(item => {
        const isFlight = /máy bay|flight|vé bay/i.test(item.label);
        const isHotel = /khách sạn|hotel|lưu trú|stay/i.test(item.label);
        const isTransport = /di chuyển|transport/i.test(item.label);
        let subItems = item.subItems;
        if (isFlight && (!subItems || subItems.length === 0) && chosenOut) {
            subItems = [
                { label: `${t('flight.departingLeg')}: ${chosenOut.airline} (${chosenOut.departureTime})`, amountVnd: chosenOut.estimatedPriceVnd },
                ...(chosenRet ? [{ label: `${t('flight.returnLeg')}: ${chosenRet.airline} (${chosenRet.departureTime})`, amountVnd: chosenRet.estimatedPriceVnd }] : [])
            ];
        } else if (isHotel && (!subItems || subItems.length === 0) && chosenHotel) {
            subItems = [
                { label: `${chosenHotel.name} (${nights} đêm × ${rooms} phòng)`, amountVnd: item.amountVnd }
            ];
        }
        const amount = scale(item.amountVnd, isTransport);
        return {
            label: item.label,
            amountVnd: amount,
            isTransport,
            subItems: subItems ? subItems.map(s => ({ label: s.label, amountVnd: scale(s.amountVnd, false) })) : []
        };
    });

    const displayedPrimaryTotal = computedItems.reduce((sum, it) => sum + it.amountVnd, 0);
    const displayedSecondaryTotal = priceMode === 'perPerson'
        ? plan.budget.items.reduce((sum, it) => sum + (/di chuyển|transport/i.test(it.label) ? Math.ceil(it.amountVnd / 100000) * 100000 : it.amountVnd), 0)
        : Math.round(displayedPrimaryTotal / guests);

    return `
    <div class="tp-budget-grid">
        <section class="tp-option-card" aria-labelledby="tp-budget-title">
            <h3 id="tp-budget-title">${escapeHtml(t('res.budgetTitle'))}${priceMode === 'perPerson' ? ` (${escapeHtml(t('price.modePerPerson'))})` : ''}</h3>
            <dl class="tp-budget-list">
                ${computedItems.map(item => `
                    <div class="tp-budget-row">
                        <dt>${escapeHtml(item.label)}${item.isTransport ? ` <small class="tp-muted">(${escapeHtml(t('budget.roundedUpNote'))})</small>` : ''}</dt>
                        <dd class="tp-mono">${escapeHtml(formatVnd(item.amountVnd))}</dd>
                    </div>
                    ${item.subItems.map(sub => `
                        <div class="tp-budget-subrow">
                            <dt>↳ ${escapeHtml(sub.label)}</dt>
                            <dd class="tp-mono">${escapeHtml(formatVnd(sub.amountVnd))}</dd>
                        </div>
                    `).join('')}
                `).join('')}
            </dl>
            <div class="tp-budget-totals">
                <div class="tp-budget-row is-total">
                    <span>${escapeHtml(t(priceMode === 'perPerson' ? 'res.budgetPerPerson' : 'res.budgetTotal'))}</span>
                    <strong class="tp-mono">${escapeHtml(formatVnd(displayedPrimaryTotal))}</strong>
                </div>
                <div class="tp-budget-row">
                    <span class="tp-muted">${escapeHtml(t(priceMode === 'perPerson' ? 'res.budgetTotal' : 'res.budgetPerPerson'))}</span>
                    <span class="tp-mono">${escapeHtml(formatVnd(displayedSecondaryTotal))}</span>
                </div>
            </div>
        </section>

        <section class="tp-option-card" aria-labelledby="tp-checklist-title">
            <h3 id="tp-checklist-title">${escapeHtml(t('res.checklistTitle'))}</h3>
            <ul class="tp-checklist">
                ${plan.checklist.map(item => `
                    <li>
                        <label class="tp-check">
                            <input type="checkbox" data-check-id="${escapeHtml(item.id)}"${item.done ? ' checked' : ''}>
                            <span class="${item.done ? 'is-done-text' : ''}">${escapeHtml(item.text)}</span>
                        </label>
                    </li>
                `).join('')}
            </ul>
        </section>
    </div>`;
}

export function renderSourcesTab(plan: TripPlan): string {
    const guide = plan.guide;
    const guideHtml = guide ? `
        <div class="tp-guide-grid">
            <section class="tp-option-card" aria-labelledby="tp-guide-clothes-title">
                <h3 id="tp-guide-clothes-title">${escapeHtml(t('guide.clothesTitle'))}</h3>
                <p class="tp-guide-weather">${escapeHtml(guide.weatherSummary)}</p>
                <ul class="tp-guide-list">
                    ${guide.clothingTips.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
            </section>

            <section class="tp-option-card" aria-labelledby="tp-guide-tips-title">
                <h3 id="tp-guide-tips-title">${escapeHtml(t('guide.localTipsTitle'))}</h3>
                <ul class="tp-guide-list">
                    ${guide.localTips.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
            </section>
        </div>

        <section class="tp-option-card tp-emergency-card" aria-labelledby="tp-guide-emg-title">
            <div class="tp-option-top">
                <h3 id="tp-guide-emg-title">${escapeHtml(t(guide.isInternational ? 'guide.embassyTitle' : 'guide.emergencyTitle'))}</h3>
                <span class="tp-tag ${guide.isInternational ? 'tp-tag-warm' : ''}">
                    ${escapeHtml(t(guide.isInternational ? 'guide.badgeIntl' : 'guide.badgeDomestic'))}
                </span>
            </div>

            ${guide.embassy ? `
                <div class="tp-embassy-box">
                    <strong>${escapeHtml(guide.embassy.name)}</strong>
                    <p class="tp-muted">${escapeHtml(guide.embassy.address)}</p>
                    <div class="tp-embassy-phones">
                        <a class="btn btn-sm btn-accent tp-mono" href="tel:${escapeHtml(guide.embassy.phone.split('/')[0].replace(/[^\d+]/g, ''))}">
                            ${escapeHtml(t('guide.embassyPhone'))}: ${escapeHtml(guide.embassy.phone)}
                        </a>
                        <a class="btn btn-sm tp-mono" href="tel:${escapeHtml(guide.embassy.hotline.split('/')[0].replace(/[^\d+]/g, ''))}">
                            ${escapeHtml(t('guide.embassyHotline'))}: ${escapeHtml(guide.embassy.hotline)}
                        </a>
                    </div>
                </div>
            ` : ''}

            <ul class="tp-emergency-list">
                ${guide.emergencyContacts.map(c => `
                    <li class="tp-emergency-row">
                        <div>
                            <strong>${escapeHtml(c.label)}</strong>
                            <div class="tp-muted">${escapeHtml(c.note)}</div>
                        </div>
                        <a class="btn btn-sm tp-mono" href="tel:${escapeHtml(c.phone.replace(/[^\d+]/g, ''))}">${escapeHtml(c.phone)}</a>
                    </li>
                `).join('')}
            </ul>
        </section>
    ` : '';

    return `
    <div class="tp-tab-stack">
        ${guideHtml}

        <section class="tp-option-card" aria-labelledby="tp-sources-title">
            <h3 id="tp-sources-title">${escapeHtml(t('res.sourcesTitle'))}</h3>
            <ul class="tp-source-list">
                ${plan.sources.map(src => `
                    <li>
                        <a href="${escapeHtml(sanitizeHttpUrl(src.url))}" target="_blank" rel="noopener noreferrer">
                            <span class="tp-source-title">${escapeHtml(src.title)}</span>
                            <span class="tp-source-host">${escapeHtml(src.source)} ↗</span>
                        </a>
                    </li>
                `).join('')}
            </ul>
        </section>
    </div>`;
}
