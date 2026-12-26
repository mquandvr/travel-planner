import { bindDragScroll, morphElementFromHtml } from '../../common';
import { BaseElement, currentLang, defineElement, escapeHtml, getNetworkModeReason, t } from '../../core';
import type { UiPreferences } from '../../core/ui/ui-preferences.store';
import type { ActiveTripToolsContext } from '../../features/itinerary';
import { hapticTap, isWakeLockActive, isWakeLockSupported, listRegisteredThemes } from '../../services/ux.service';
import { logPerfPatch } from '../../services/test-telemetry.service';

const DEFAULT_PREFS: UiPreferences = {
    theme: 'default-theme',
    layout: 'topbar',
    colorScheme: 'light',
    imageQuality: 'balanced',
    imageTimeoutMs: 5000,
    importProgressDefault: 'expanded'
};

const DEFAULT_TRIP_CTX: ActiveTripToolsContext = {
    hasTrip: false,
    routeLabel: '',
    isEditingTripBar: false
};

export class PageToolsElement extends BaseElement {
    private _prefs: UiPreferences = DEFAULT_PREFS;
    private _tripCtx: ActiveTripToolsContext = DEFAULT_TRIP_CTX;
    private _isRendered = false;
    private _renderedLang = '';
    private _lastExportCtxSig = '';

    protected override onMount(): void {
        this.dataset.page = 'tools';
        this.renderFullPage();
        this.bindDelegatedEvents();
        this.registerCleanup(bindDragScroll(this, '.tp-tools-chip-row'));
    }

    private getExportCtxSig(): string {
        return `${this._tripCtx.hasTrip ? 1 : 0}:${this._tripCtx.routeLabel}:${this._tripCtx.isEditingTripBar ? 1 : 0}`;
    }

    private syncExportsCardIfChanged(): void {
        const nextSig = this.getExportCtxSig();
        if (nextSig === this._lastExportCtxSig) return;
        this._lastExportCtxSig = nextSig;
        const hostEl = this.querySelector<HTMLElement>('[data-tools-slot="exports"]');
        if (hostEl) morphElementFromHtml(hostEl, this.renderTripExportsCard());
    }

    public setState(prefs: UiPreferences, tripCtx?: ActiveTripToolsContext): void {
        this._prefs = prefs;
        if (tripCtx) this._tripCtx = tripCtx;
        if (!this.isMounted) return;
        if (!this._isRendered || this._renderedLang !== currentLang()) {
            this.renderFullPage();
            return;
        }
        this.syncExportsCardIfChanged();
        this.patchInteractiveState();
    }

    public refreshLanguage(): void {
        if (!this.isMounted) return;
        this.renderFullPage();
    }

    public onPageEnter(): void {
        this.setAttribute('data-page-active', '1');
        if (!this._isRendered || this._renderedLang !== currentLang()) {
            this.renderFullPage();
            return;
        }
        this.syncExportsCardIfChanged();
        this.patchInteractiveState();
    }

    public onPageLeave(): void {
        this.removeAttribute('data-page-active');
    }

    private bindDelegatedEvents(): void {
        this.listen(this, 'click', e => {
            const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-sheet-act]');
            if (!btn) return;
            hapticTap(10);
            const action = btn.dataset.sheetAct;
            const value = btn.dataset.sheetVal;
            this.dispatchEvent(new CustomEvent('app:sheet-action', {
                bubbles: true,
                composed: true,
                detail: { action, value }
            }));
        });

        this.listen(this, 'change', e => {
            const target = e.target as HTMLElement | null;
            if (target instanceof HTMLSelectElement && target.id === 'tools-theme-select') {
                this.dispatchEvent(new CustomEvent('app:sheet-action', {
                    bubbles: true,
                    composed: true,
                    detail: { action: 'theme', value: target.value }
                }));
            }
        });
    }

    private renderTripExportsCard(): string {
        const editLabel = t(this._tripCtx.isEditingTripBar ? 'res.btnCloseEdit' : 'res.btnEditTrip');
        if (!this._tripCtx.hasTrip) {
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
                ${this._tripCtx.routeLabel ? `<span class="tp-tools-route-pill">${escapeHtml(this._tripCtx.routeLabel)}</span>` : ''}
            </div>
            <div class="tp-tools-actions-grid">
                <button type="button" class="btn" id="tools-btn-edit-trip" data-sheet-act="trip-edit">${escapeHtml(editLabel)}</button>
                <button type="button" class="btn btn-accent" id="tools-btn-save-trip" data-sheet-act="trip-save">${escapeHtml(t('res.btnSave'))}</button>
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

    private renderNetworkCard(): string {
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

    private renderMediaPrefsCard(): string {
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
            <div class="tp-tools-chip-row is-quality-grid">${renderChips('image-quality', qualities, this._prefs.imageQuality)}</div>
            <span class="tp-tools-sub-label">${escapeHtml(t('pref.imgTimeout'))}</span>
            <div class="tp-tools-chip-row">${renderChips('image-timeout', timeouts, this._prefs.imageTimeoutMs)}</div>
            <span class="tp-tools-sub-label">${escapeHtml(t('pref.importProgDefault'))}</span>
            <div class="tp-tools-chip-row is-two-col">${renderChips('import-progress-default', progModes, this._prefs.importProgressDefault)}</div>
        </section>`;
    }

    private renderAppearanceCard(): string {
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
                    ${themes.map(th => `<option value="${escapeHtml(th.id)}"${this._prefs.theme === th.id ? ' selected' : ''}>${escapeHtml(th.label)}</option>`).join('')}
                </select>
            </label>
            <div class="tp-tools-actions-grid">
                <button type="button" class="btn" data-bind="tools-scheme-btn" data-sheet-act="scheme">${escapeHtml(t(this._prefs.colorScheme === 'dark' ? 'btn.lightMode' : 'btn.darkMode'))}</button>
                <button type="button" class="btn" data-bind="tools-lang-btn" data-sheet-act="lang">${escapeHtml(currentLang() === 'vi' ? 'EN' : 'VI')}</button>
                <button type="button" class="btn" data-bind="tools-layout-btn" data-sheet-act="layout">${escapeHtml(t(this._prefs.layout === 'sidebar' ? 'pref.layoutTop' : 'pref.layoutSide'))}</button>
                ${hasWakeLockSupport ? `
                    <button type="button" class="btn${hasWakeLockActive ? ' btn-accent' : ''}" data-bind="tools-wakelock-btn" data-sheet-act="wakelock">
                        ${escapeHtml(t('ux.wakeLockLabel'))}: ${escapeHtml(t(hasWakeLockActive ? 'ux.wakeLockOn' : 'ux.wakeLockOff'))}
                    </button>
                ` : ''}
            </div>
        </section>`;
    }

    private patchInteractiveState(): void {
        const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const updateChipGroup = (act: string, activeVal: string) => {
            this.querySelectorAll<HTMLButtonElement>(`[data-sheet-act="${act}"]`).forEach(btn => {
                const isAct = btn.dataset.sheetVal === activeVal;
                btn.classList.toggle('is-active', isAct);
                btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
            });
        };
        updateChipGroup('image-quality', this._prefs.imageQuality);
        updateChipGroup('image-timeout', String(this._prefs.imageTimeoutMs));
        updateChipGroup('import-progress-default', this._prefs.importProgressDefault);

        const themeSelect = this.querySelector<HTMLSelectElement>('#tools-theme-select');
        if (themeSelect && themeSelect.value !== this._prefs.theme) {
            themeSelect.value = this._prefs.theme;
        }
        this.patchText('[data-bind="tools-scheme-btn"]', t(this._prefs.colorScheme === 'dark' ? 'btn.lightMode' : 'btn.darkMode'));
        this.patchText('[data-bind="tools-lang-btn"]', currentLang() === 'vi' ? 'EN' : 'VI');
        this.patchText('[data-bind="tools-layout-btn"]', t(this._prefs.layout === 'sidebar' ? 'pref.layoutTop' : 'pref.layoutSide'));

        const reason = getNetworkModeReason();
        const isOnline = reason === 'online';
        const pill = this.querySelector<HTMLElement>('[data-bind="tools-net-pill"]');
        if (pill) {
            pill.className = `tp-net-pill ${isOnline ? 'is-online' : 'is-offline'}`;
            this.patchText(pill, isOnline ? 'Live' : t(reason === 'offline' ? 'net.offlineBadge' : 'net.dataSaverBadge'));
        }
        const descKey = reason === 'online'
            ? 'net.onlineDesc'
            : (reason === 'offline' ? 'net.offlineDesc' : 'net.dataSaverDesc');
        this.patchText('[data-bind="tools-net-desc"]', t(descKey));
        const toggleBtn = this.querySelector<HTMLButtonElement>('#tools-net-toggle');
        if (toggleBtn) {
            toggleBtn.classList.toggle('btn-accent', !isOnline);
            toggleBtn.setAttribute('aria-checked', isOnline ? 'false' : 'true');
            this.patchText(toggleBtn, `${t('net.modeLabel')}: ${t(isOnline ? 'ux.wakeLockOff' : 'net.offline')}`);
        }
        const wakeBtn = this.querySelector<HTMLButtonElement>('[data-bind="tools-wakelock-btn"]');
        if (wakeBtn) {
            const hasWakeLockActive = isWakeLockActive();
            wakeBtn.classList.toggle('btn-accent', hasWakeLockActive);
            this.patchText(wakeBtn, `${t('ux.wakeLockLabel')}: ${t(hasWakeLockActive ? 'ux.wakeLockOn' : 'ux.wakeLockOff')}`);
        }
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        logPerfPatch('page-tools:state', elapsed);
    }

    private renderFullPage(): void {
        const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this._isRendered = true;
        this._renderedLang = currentLang();
        this._lastExportCtxSig = this.getExportCtxSig();
        this.innerHTML = `
        <section class="tp-tools-page" aria-labelledby="tp-tools-page-heading">
            <header class="tp-tools-page-head">
                <span class="tp-eyebrow">${escapeHtml(t('ux.toolsBtn'))}</span>
                <h2 id="tp-tools-page-heading">${escapeHtml(t('ux.sheetTitle'))}</h2>
            </header>
            <div class="tp-tools-page-grid">
                <div class="tp-tools-slot" data-tools-slot="exports">${this.renderTripExportsCard()}</div>
                ${this.renderNetworkCard()}
                ${this.renderMediaPrefsCard()}
                ${this.renderAppearanceCard()}
            </div>
        </section>`;
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        logPerfPatch('page-tools:render', elapsed);
    }
}

export function registerPageTools(): void {
    defineElement('page-tools', PageToolsElement);
}
