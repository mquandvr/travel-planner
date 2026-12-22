import { currentLang, escapeHtml, t } from '../../../core';
import { getCloudSyncStatus, isCloudDbConfigured, loadCloudDbConfig } from '../../../services/cloud-db.service';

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
                        <img class="tp-hist-cover" src="assets/hotels/hotel-city-design.webp" alt="" width="320" height="128" fetchpriority="high" decoding="async">
                        <div class="tp-demo-card-body">
                            <strong>${escapeHtml(isEn ? 'Ho Chi Minh City → Shanghai' : 'TP. Hồ Chí Minh → Thượng Hải')}</strong>
                            <span class="tp-muted tp-mono">5 ${escapeHtml(t('res.metaDays'))} · 2 ${escapeHtml(t('res.metaGuests'))}</span>
                            <button type="button" class="btn btn-sm" data-demo-dest="shanghai">${escapeHtml(t('hist.demoOpen'))}</button>
                        </div>
                    </article>
                    <article class="tp-demo-card">
                        <img class="tp-hist-cover" src="assets/hotels/hotel-beach-infinity.webp" alt="" width="320" height="128" decoding="async">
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
