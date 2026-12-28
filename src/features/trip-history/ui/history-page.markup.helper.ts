import { getDestinationCoverDataUri } from '../../../common';
import { currentLang, escapeHtml, formatDateDdMmYyyy, formatVnd, t } from '../../../core';
import type { TripPlan } from '../../../core';
import { getCloudSyncStatus, isCloudDbConfigured, loadCloudDbConfig } from '../../../services/cloud-db.service';

export function formatTripSavedTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const locale = currentLang() === 'vi' ? 'vi-VN' : 'en-US';
    return d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

export function renderTripHistoryCard(
    trip: TripPlan,
    idx: number,
    isConfirming: boolean
): string {
    const guests = trip.request.adults + trip.request.children;
    const candidateCover = String(trip.hotels?.[0]?.imageUrl || '').trim();
    const isExternalRealCover = /^https:\/\//i.test(candidateCover)
        && !/wikimedia\.org|wikipedia\.org/i.test(candidateCover)
        && !/^(?:https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/)?assets\/hotels\//i.test(candidateCover);
    const coverSrc = isExternalRealCover
        ? candidateCover
        : getDestinationCoverDataUri(idx % 2 === 0 ? 'shanghai' : 'danang');
    const isInlineSvgCover = coverSrc.startsWith('data:image/svg+xml');
    const imgLoadAttr = idx === 0
        ? `loading="eager" fetchpriority="high" decoding="sync"${isInlineSvgCover ? ' data-no-progressive-img="1"' : ''}`
        : (isInlineSvgCover ? 'loading="lazy" decoding="async" data-no-progressive-img="1"' : 'loading="lazy" decoding="async"');
    const corsAttr = /^https:\/\//i.test(coverSrc) ? ' crossorigin="anonymous" referrerpolicy="no-referrer"' : '';
    const dateRange = `${formatDateDdMmYyyy(trip.request.departDate)} → ${formatDateDdMmYyyy(trip.request.returnDate)}`;
    const routeTitle = `${trip.request.origin} → ${trip.request.destination}`;
    return `
    <article class="tp-hist-card" data-item-id="${escapeHtml(trip.id)}">
        <div class="tp-hist-cover-wrap">
            <img class="tp-hist-cover" src="${escapeHtml(coverSrc)}" alt="${escapeHtml(trip.request.destination)}" width="320" height="104" draggable="false" ${imgLoadAttr}${corsAttr}>
            <span class="tp-hist-cover-badge tp-mono">${escapeHtml(dateRange)}</span>
            ${trip.mode === 'manual' ? `<span class="tp-mode-chip is-manual tp-hist-cover-mode">${escapeHtml(t('mode.manual'))}</span>` : ''}
        </div>
        <div class="tp-hist-card-body">
            <h3 title="${escapeHtml(routeTitle)}">${escapeHtml(routeTitle)}</h3>
            <p class="tp-hist-headline" title="${escapeHtml(trip.headline)}">${escapeHtml(trip.headline)}</p>
            <div class="tp-hist-meta">
                <span>${trip.request.days} ${escapeHtml(t('res.metaDays'))} · ${guests} ${escapeHtml(t('res.metaGuests'))}</span>
                <strong class="tp-mono tp-price-accent">${escapeHtml(formatVnd(trip.budget.totalVnd))}</strong>
            </div>
            <div class="tp-hist-saved">${escapeHtml(t('hist.savedAt'))}: ${escapeHtml(formatTripSavedTime(trip.updatedAt || trip.createdAt))}</div>

            <div class="tp-hist-actions${isConfirming ? ' is-confirming' : ''}">
                ${isConfirming ? `
                    <span class="tp-confirm-label">${escapeHtml(t('hist.confirmDelete'))}</span>
                    <button type="button" class="btn btn-danger btn-sm" data-confirm-yes="${escapeHtml(trip.id)}">${escapeHtml(t('hist.confirmYes'))}</button>
                    <button type="button" class="btn btn-sm" data-confirm-no="${escapeHtml(trip.id)}">${escapeHtml(t('hist.confirmCancel'))}</button>
                ` : `
                    <button type="button" class="btn btn-accent btn-sm" data-timeline-id="${escapeHtml(trip.id)}">${escapeHtml(t('hist.btnViewTimeline'))}</button>
                    <button type="button" class="btn btn-sm" data-open-id="${escapeHtml(trip.id)}">${escapeHtml(t('hist.btnOpen'))}</button>
                    <button type="button" class="btn btn-sm" data-ask-delete-id="${escapeHtml(trip.id)}">${escapeHtml(t('hist.btnDelete'))}</button>
                `}
            </div>
        </div>
    </article>`;
}

export function renderCloudCard(isCloudOpen: boolean): string {
    const cfg = loadCloudDbConfig();
    const isReady = isCloudDbConfigured(cfg);
    const runtimeStatus = getCloudSyncStatus();
    const statusKey = !isReady
        ? 'cloud.statusOff'
        : (runtimeStatus === 'ok'
            ? 'cloud.statusReady'
            : (runtimeStatus === 'error' ? 'cloud.statusError' : 'cloud.statusConfigured'));
    const statusCls = isReady && runtimeStatus === 'ok'
        ? ' is-ready'
        : (isReady && runtimeStatus === 'error' ? ' is-error' : '');
    return `
    <details class="tp-cloud-card"${isCloudOpen ? ' open' : ''}>
        <summary class="tp-cloud-summary">
            <strong>${escapeHtml(t('cloud.title'))}</strong>
            <span class="tp-cloud-status${statusCls}">${escapeHtml(t(statusKey))}</span>
        </summary>
        <div class="tp-cloud-body">
            <p class="tp-muted">${escapeHtml(t('cloud.desc'))}</p>
            <div class="tp-cloud-fields">
                <label class="tp-cloud-field">
                    <span>${escapeHtml(t('cloud.urlLabel'))}</span>
                    <input type="url" id="tp-cloud-url" value="${escapeHtml(cfg.isUsingDefault ? '' : cfg.databaseUrl)}" placeholder="${escapeHtml(cfg.databaseUrl)}">
                </label>
            </div>
            <div class="tp-cloud-actions">
                <button type="button" class="btn btn-sm btn-accent" id="btn-cloud-save">${escapeHtml(t('cloud.btnSaveCfg'))}</button>
                <button type="button" class="btn btn-sm" id="btn-cloud-push"${isReady ? '' : ' disabled'}>${escapeHtml(t('cloud.btnPush'))}</button>
                <button type="button" class="btn btn-sm" id="btn-cloud-pull"${isReady ? '' : ' disabled'}>${escapeHtml(t('cloud.btnPull'))}</button>
            </div>
        </div>
    </details>`;
}

export function renderEmptyHistory(): string {
    const isEn = currentLang() === 'en';
    return `
        <div class="tp-empty-card">
            <h3>${escapeHtml(t('hist.emptyTitle'))}</h3>
            <p class="tp-muted">${escapeHtml(t('hist.emptyDesc'))}</p>
            <div class="tp-demo-section">
                <p class="tp-demo-heading">${escapeHtml(t('hist.demoHeading'))}</p>
                <div class="tp-demo-grid">
                    <article class="tp-demo-card">
                        <div class="tp-hist-cover is-cover-shanghai" aria-hidden="true"></div>
                        <div class="tp-demo-card-body">
                            <strong>${escapeHtml(isEn ? 'Ho Chi Minh City → Shanghai' : 'TP. Hồ Chí Minh → Thượng Hải')}</strong>
                            <span class="tp-muted tp-mono">5 ${escapeHtml(t('res.metaDays'))} · 2 ${escapeHtml(t('res.metaGuests'))}</span>
                            <button type="button" class="btn btn-sm" data-demo-dest="shanghai">${escapeHtml(t('hist.demoOpen'))}</button>
                        </div>
                    </article>
                    <article class="tp-demo-card">
                        <div class="tp-hist-cover is-cover-danang" aria-hidden="true"></div>
                        <div class="tp-demo-card-body">
                            <strong>${escapeHtml(isEn ? 'Ho Chi Minh City → Da Nang' : 'TP. Hồ Chí Minh → Đà Nẵng')}</strong>
                            <span class="tp-muted tp-mono">4 ${escapeHtml(t('res.metaDays'))} · 2 ${escapeHtml(t('res.metaGuests'))}</span>
                            <button type="button" class="btn btn-sm" data-demo-dest="danang">${escapeHtml(t('hist.demoOpen'))}</button>
                        </div>
                    </article>
                </div>
            </div>
        </div>
    `;
}
