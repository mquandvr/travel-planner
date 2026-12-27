import { currentLang, escapeHtml, getNetworkModeReason, t } from '../../core';
import type { UiPreferences } from '../../core/ui/ui-preferences.store';
import type { ActiveTripToolsContext } from '../../features/itinerary';
import { isWakeLockActive, isWakeLockSupported, listRegisteredThemes } from '../../services/ux.service';

const BOOK_ICON_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>';

export function renderToolsTripExportsCard(tripCtx: ActiveTripToolsContext): string {
    const editLabel = t(tripCtx.isEditingTripBar ? 'res.btnCloseEdit' : 'res.btnEditTrip');
    if (!tripCtx.hasTrip) {
        return `
        <section class="tp-tools-card" aria-labelledby="tp-tools-export-heading">
            <div class="tp-tools-card-head">
                <h3 id="tp-tools-export-heading">${escapeHtml(t('tools.tripActionsTitle'))}</h3>
            </div>
            <p class="tp-muted">${escapeHtml(t('timeline.emptyDesc'))}</p>
        </section>`;
    }
    return `
    <section class="tp-tools-card" aria-labelledby="tp-tools-export-heading">
        <div class="tp-tools-card-head">
            <h3 id="tp-tools-export-heading">${escapeHtml(t('tools.tripActionsTitle'))}</h3>
            ${tripCtx.routeLabel ? `<span class="tp-tools-route-pill">${escapeHtml(tripCtx.routeLabel)}</span>` : ''}
        </div>
        <div class="tp-tools-actions-grid">
            <button type="button" class="btn btn-accent tp-tools-nb-btn" id="tools-btn-notebook" data-sheet-act="trip-notebook" data-sheet-val="${escapeHtml(tripCtx.notebookScope)}" data-open-notebook="${escapeHtml(tripCtx.notebookScope)}" aria-label="${escapeHtml(t('nb.modalTitle'))}">
                ${BOOK_ICON_SVG}<span>${escapeHtml(t('nb.modalTitle'))}</span>
            </button>
            <button type="button" class="btn" id="tools-btn-edit-trip" data-sheet-act="trip-edit">${escapeHtml(editLabel)}</button>
            <button type="button" class="btn" id="tools-btn-save-trip" data-sheet-act="trip-save">${escapeHtml(t('res.btnSave'))}</button>
        </div>
        <span class="tp-tools-sub-label">${escapeHtml(t('res.exportSection'))}</span>
        <div class="tp-tools-actions-grid">
            <button type="button" class="btn" id="tools-btn-visa-pdf" data-sheet-act="trip-visa-pdf">${escapeHtml(t('visa.btnPdf'))}</button>
            <button type="button" class="btn" id="tools-btn-visa-docx" data-sheet-act="trip-visa-docx">${escapeHtml(t('visa.btnDocx'))}</button>
            <button type="button" class="btn" id="tools-btn-offline-pkg" data-sheet-act="trip-offline-pkg">${escapeHtml(t('io.btnOfflinePackage'))}</button>
            <button type="button" class="btn" id="tools-btn-gsheet" data-sheet-act="trip-gsheet">${escapeHtml(t('io.btnExportSheet'))}</button>
            <button type="button" class="btn" data-sheet-act="trip-copy-md">${escapeHtml(t('res.btnCopyMd'))}</button>
            <button type="button" class="btn" data-sheet-act="trip-export-json">${escapeHtml(t('io.btnExportJson'))}</button>
            <button type="button" class="btn" data-sheet-act="trip-print">${escapeHtml(t('res.btnPrint'))}</button>
        </div>
    </section>`;
}

export function renderToolsNetworkCard(): string {
    const reason = getNetworkModeReason();
    const isOnline = reason === 'online';
    const badgeText = isOnline
        ? 'Live'
        : escapeHtml(t(reason === 'offline' ? 'net.offlineBadge' : 'net.dataSaverBadge'));
    const descKey = reason === 'online'
        ? 'net.onlineDesc'
        : (reason === 'offline' ? 'net.offlineDesc' : 'net.dataSaverDesc');
    const toggleLabel = `${t('net.modeLabel')}: ${t(isOnline ? 'ux.wakeLockOff' : 'net.offline')}`;

    return `
    <section class="tp-tools-card" aria-labelledby="tp-tools-net-heading">
        <div class="tp-tools-card-head">
            <h3 id="tp-tools-net-heading">${escapeHtml(t('net.cardTitle'))}</h3>
            <span class="tp-net-pill ${isOnline ? 'is-online' : 'is-offline'}" data-bind="tools-net-pill">${badgeText}</span>
        </div>
        <p class="tp-muted" data-bind="tools-net-desc">${escapeHtml(t(descKey))}</p>
        <div class="tp-tools-actions-grid">
            <button type="button" class="btn${isOnline ? '' : ' btn-accent'}" id="tools-net-toggle" role="switch" aria-checked="${isOnline ? 'false' : 'true'}" data-sheet-act="network-toggle">${escapeHtml(toggleLabel)}</button>
            <button type="button" class="btn" id="tools-net-sync" data-sheet-act="network-sync">${escapeHtml(t('net.syncNowBtn'))}</button>
        </div>
    </section>`;
}

export function renderToolsMediaPrefsCard(prefs: UiPreferences): string {
    const qualities: Array<{ key: UiPreferences['imageQuality']; label: string }> = [
        { key: 'balanced', label: t('pref.imgBalanced') },
        { key: 'saver', label: t('pref.imgSaver') },
        { key: 'hd', label: t('pref.imgHd') },
        { key: 'text_only', label: t('pref.imgTextOnly') }
    ];
    const timeouts: Array<{ key: UiPreferences['imageTimeoutMs']; label: string }> = [
        { key: 3000, label: '3s' },
        { key: 5000, label: '5s' },
        { key: 8000, label: '8s' }
    ];
    const progModes: Array<{ key: UiPreferences['importProgressDefault']; label: string }> = [
        { key: 'expanded', label: t('nb.progModeExpanded') },
        { key: 'auto_minimize', label: t('nb.progModeAutoMin') }
    ];
    const renderChips = (act: string, items: Array<{ key: string | number; label: string }>, cur: string | number) =>
        items.map(item => `<button type="button" class="tp-tools-chip${cur === item.key ? ' is-active' : ''}" data-sheet-act="${act}" data-sheet-val="${escapeHtml(String(item.key))}" aria-pressed="${cur === item.key ? 'true' : 'false'}">${escapeHtml(item.label)}</button>`).join('');

    return `
    <section class="tp-tools-card" aria-labelledby="tp-tools-media-heading">
        <div class="tp-tools-card-head">
            <h3 id="tp-tools-media-heading">${escapeHtml(t('pref.imgQuality'))}</h3>
        </div>
        <div class="tp-tools-chip-row is-quality-grid">${renderChips('image-quality', qualities, prefs.imageQuality)}</div>
        <span class="tp-tools-sub-label">${escapeHtml(t('pref.imgTimeout'))}</span>
        <div class="tp-tools-chip-row">${renderChips('image-timeout', timeouts, prefs.imageTimeoutMs)}</div>
        <span class="tp-tools-sub-label">${escapeHtml(t('pref.importProgDefault'))}</span>
        <div class="tp-tools-chip-row is-two-col">${renderChips('import-progress-default', progModes, prefs.importProgressDefault)}</div>
    </section>`;
}

export function renderToolsAppearanceCard(prefs: UiPreferences): string {
    const themes = listRegisteredThemes(currentLang());
    const hasWakeLockSupport = isWakeLockSupported();
    const hasWakeLockActive = isWakeLockActive();
    return `
    <section class="tp-tools-card" aria-labelledby="tp-tools-ui-heading">
        <div class="tp-tools-card-head">
            <h3 id="tp-tools-ui-heading">${escapeHtml(t('header.prefsAria'))}</h3>
        </div>
        <label class="tp-tools-field">
            <span>${escapeHtml(t('pref.theme'))}</span>
            <select id="tools-theme-select" class="tp-tools-select">
                ${themes.map(th => `<option value="${escapeHtml(th.id)}"${prefs.theme === th.id ? ' selected' : ''}>${escapeHtml(th.label)}</option>`).join('')}
            </select>
        </label>
        <div class="tp-tools-actions-grid">
            <button type="button" class="btn" data-bind="tools-scheme-btn" data-sheet-act="scheme">${escapeHtml(t(prefs.colorScheme === 'dark' ? 'btn.lightMode' : 'btn.darkMode'))}</button>
            <button type="button" class="btn" data-bind="tools-lang-btn" data-sheet-act="lang">${escapeHtml(currentLang() === 'vi' ? 'EN' : 'VI')}</button>
            <button type="button" class="btn" data-bind="tools-layout-btn" data-sheet-act="layout">${escapeHtml(t(prefs.layout === 'sidebar' ? 'pref.layoutTop' : 'pref.layoutSide'))}</button>
            ${hasWakeLockSupport ? `
                <button type="button" class="btn${hasWakeLockActive ? ' btn-accent' : ''}" data-bind="tools-wakelock-btn" data-sheet-act="wakelock">
                    ${escapeHtml(t('ux.wakeLockLabel'))}: ${escapeHtml(t(hasWakeLockActive ? 'ux.wakeLockOn' : 'ux.wakeLockOff'))}
                </button>
            ` : ''}
        </div>
    </section>`;
}

export function renderToolsFullPage(prefs: UiPreferences, tripCtx: ActiveTripToolsContext): string {
    return `
    <section class="tp-tools-page" aria-labelledby="tp-tools-page-heading">
        <header class="tp-tools-page-head">
            <span class="tp-eyebrow">${escapeHtml(t('ux.toolsBtn'))}</span>
            <h2 id="tp-tools-page-heading">${escapeHtml(t('ux.sheetTitle'))}</h2>
        </header>
        <div class="tp-tools-page-grid">
            <div class="tp-tools-slot" data-tools-slot="exports">${renderToolsTripExportsCard(tripCtx)}</div>
            ${renderToolsNetworkCard()}
            ${renderToolsMediaPrefsCard(prefs)}
            ${renderToolsAppearanceCard(prefs)}
        </div>
    </section>`;
}
