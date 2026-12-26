import { renderVerifiedBadge } from '../../../common';
import { currentLang, escapeHtml, t } from '../../../core';
import type { FlightOption } from '../../../core';
import { formatVnd } from '../../itinerary/domain/itinerary-export';
import type { TransportLeg, TransportRenderContext } from './transport-registry';

export function formatTrainSeatClassLabel(seatClass?: string): string {
    switch (seatClass) {
        case 'soft_seat': return t('train.seatSoft');
        case 'berth_6': return t('train.seatBerth6');
        case 'berth_4_vip': return t('train.seatBerth4Vip');
        case 'business_hsr': return t('train.seatBusinessHsr');
        default: return seatClass || t('train.seatSoft');
    }
}

export function buildTrainBookingUrl(train: FlightOption, dateIso: string): string {
    if (train.bookingUrl && /^https?:\/\//i.test(train.bookingUrl)) return train.bookingUrl;
    const isVn = /vnr|đường sắt việt nam|dsvn/i.test(train.airline || '');
    if (isVn) return 'https://dsvn.vn/';
    const q = encodeURIComponent(`${train.departureStation || ''} to ${train.arrivalStation || ''} train ${dateIso}`);
    return `https://www.trip.com/trains/?q=${q}`;
}

export function renderTrainCard(
    item: FlightOption,
    leg: TransportLeg,
    ctx: TransportRenderContext & { isMapFocused?: boolean }
): string {
    const isExpanded = ctx.expandedId === item.id;
    const isHsr = item.trainType === 'high-speed';
    const isEn = currentLang() === 'en';
    const code = item.trainCode || item.flightNumber || 'SE1';
    const depStation = item.departureStation || item.originAirport || ctx.legOrigLabel;
    const arrStation = item.arrivalStation || item.destinationAirport || ctx.legDestLabel;
    const seatLabel = formatTrainSeatClassLabel(item.seatClass || item.cabin);
    const speedLabel = item.maxSpeedKmh ? `${item.maxSpeedKmh} km/h` : (isHsr ? '300–350 km/h' : '90 km/h');
    const bookingUrl = buildTrainBookingUrl(item, ctx.legDateLabel);
    const legAttr = leg === 'return' ? 'return' : 'outbound';

    return `
    <li class="tp-gf-row is-train${isHsr ? ' is-hsr' : ' is-regular'}${ctx.isSelected ? ' is-selected' : ''}${ctx.isMapFocused ? ' is-map-focused' : ''}${isExpanded ? ' is-expanded' : ''}"
        data-train-id="${escapeHtml(item.id)}"
        data-train-card-id="${escapeHtml(item.id)}"
        data-train-leg="${legAttr}">
        <trip-item-card kind="train" data-item-id="${escapeHtml(item.id)}" selected="${ctx.isSelected ? 'true' : 'false'}" focused="${ctx.isMapFocused ? 'true' : 'false'}" expanded="${isExpanded ? 'true' : 'false'}">
        <div class="tp-gf-row-main tp-train-row-main" data-train-focus-id="${escapeHtml(item.id)}" role="button" tabindex="0"
            aria-label="${escapeHtml(`${code} ${depStation} → ${arrStation} (${item.departureTime} - ${item.arrivalTime})`)}">
            <span class="tp-gf-badge-icon tp-train-code-badge tp-mono${isHsr ? ' is-hsr' : ''}" aria-hidden="true">${escapeHtml(code)}</span>
            <div class="tp-gf-col-time">
                <strong class="tp-mono">${escapeHtml(item.departureTime)} – ${escapeHtml(item.arrivalTime)}</strong>
                <span class="tp-muted">${escapeHtml(item.airline)}</span>
            </div>
            <div class="tp-gf-col-dur">
                <span class="tp-mono">${escapeHtml(item.duration)}</span>
                <span class="tp-muted tp-train-station-line">${escapeHtml(depStation)} → ${escapeHtml(arrStation)}</span>
            </div>
            <div class="tp-gf-col-stops">
                <span class="tp-train-type-badge${isHsr ? ' is-hsr' : ' is-regular'}">
                    ${isHsr ? `⚡ ${escapeHtml(t('train.badgeHighSpeed'))} · ${escapeHtml(speedLabel)}` : `🚆 ${escapeHtml(t('train.badgeRegular'))}`}
                </span>
                <small class="tp-train-seat-pill">${escapeHtml(seatLabel)}</small>
                ${renderVerifiedBadge(item.verifiedSource, t('nb.verifiedBadge'))}
            </div>
            <div class="tp-gf-col-price">
                <strong class="tp-price tp-mono">${escapeHtml(formatVnd(ctx.displayPriceVnd))}</strong>
                <small class="tp-muted">${escapeHtml(t(ctx.legUnitKey))}</small>
            </div>
            <div class="tp-gf-col-act">
                <button type="button" class="btn btn-sm${ctx.isSelected ? ' btn-accent' : ''}"
                    data-select-train-id="${escapeHtml(item.id)}" data-select-train-leg="${legAttr}"
                    aria-label="${escapeHtml(t(ctx.isSelected ? 'flight.btnSelected' : 'flight.btnSelect'))}: ${escapeHtml(code)} (${escapeHtml(item.departureTime)})">
                    ${escapeHtml(t(ctx.isSelected ? 'flight.btnSelected' : 'flight.btnSelect'))}
                </button>
                <button type="button" class="btn btn-sm tp-gf-expand-btn" data-expand-flight-id="${escapeHtml(item.id)}"
                    aria-expanded="${isExpanded ? 'true' : 'false'}"
                    aria-label="${escapeHtml(t('flight.detailsAria'))}: ${escapeHtml(code)}">
                    ${isExpanded ? '▴' : '▾'}
                </button>
            </div>
        </div>
        ${isExpanded ? `
            <div class="tp-gf-row-detail">
                <div class="tp-gf-leg-card">
                    <div class="tp-gf-leg-head">
                        <strong>${escapeHtml(t(leg === 'return' ? 'flight.returnLeg' : 'flight.departingLeg'))}${ctx.legDateLabel ? ` · ${escapeHtml(ctx.legDateLabel)}` : ''}</strong>
                        <span class="tp-mono tp-muted">${escapeHtml(code)} · ${escapeHtml(speedLabel)}</span>
                    </div>
                    <div class="tp-gf-leg-timeline">
                        <div class="tp-gf-leg-stop">
                            <strong class="tp-mono">${escapeHtml(item.departureTime)}</strong>
                            <span>🚉 ${escapeHtml(depStation)}</span>
                        </div>
                        <div class="tp-gf-leg-dur">
                            <span class="tp-gf-leg-dots" aria-hidden="true"></span>
                            <span class="tp-muted">${escapeHtml(t('flight.travelTime'))}: <strong class="tp-mono">${escapeHtml(item.duration)}</strong> · ${escapeHtml(seatLabel)}</span>
                        </div>
                        <div class="tp-gf-leg-stop">
                            <strong class="tp-mono">${escapeHtml(item.arrivalTime)}</strong>
                            <span>🚉 ${escapeHtml(arrStation)}</span>
                        </div>
                    </div>
                    ${Array.isArray(item.amenities) && item.amenities.length > 0 ? `
                        <div class="tp-train-amenities">
                            ${item.amenities.map(a => `<span class="tp-sig-chip">${escapeHtml(a)}</span>`).join('')}
                        </div>
                    ` : ''}
                    ${item.reason ? `<p class="tp-gf-leg-note">${escapeHtml(item.reason)}</p>` : ''}
                </div>
                <div class="tp-inline-actions">
                    <button type="button" class="btn btn-sm tp-btn-map-jump" data-train-focus-id="${escapeHtml(item.id)}">
                        🗺 ${escapeHtml(t('train.viewStationsOnMap'))}
                    </button>
                    <a class="btn btn-sm tp-btn-gmaps" href="${escapeHtml(bookingUrl)}" target="_blank" rel="noopener noreferrer">
                        ${escapeHtml(isEn ? 'Check train tickets' : 'Kiểm tra vé tàu')} ↗
                    </a>
                </div>
            </div>
        ` : ''}
        </trip-item-card>
    </li>`;
}
