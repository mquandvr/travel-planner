import { bindDragScroll, morphElementFromHtml } from '../../common';
import { BaseElement, currentLang, defineElement, getNetworkModeReason, t } from '../../core';
import type { UiPreferences } from '../../core/ui/ui-preferences.store';
import type { ActiveTripToolsContext } from '../../features/itinerary';
import { hapticTap, isWakeLockActive } from '../../services/ux.service';
import { logPerfPatch } from '../../services/test-telemetry.service';
import { renderToolsFullPage, renderToolsTripExportsCard } from './page-tools.markup';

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
    isEditingTripBar: false,
    notebookScope: 'all'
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
        return `${this._tripCtx.hasTrip ? 1 : 0}:${this._tripCtx.routeLabel}:${this._tripCtx.isEditingTripBar ? 1 : 0}:${this._tripCtx.notebookScope}`;
    }

    private syncExportsCardIfChanged(): void {
        const nextSig = this.getExportCtxSig();
        if (nextSig === this._lastExportCtxSig) return;
        this._lastExportCtxSig = nextSig;
        const hostEl = this.querySelector<HTMLElement>('[data-tools-slot="exports"]');
        if (hostEl) morphElementFromHtml(hostEl, renderToolsTripExportsCard(this._tripCtx));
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
            this.dispatchEvent(new CustomEvent('app:sheet-action', {
                bubbles: true,
                composed: true,
                detail: { action: btn.dataset.sheetAct, value: btn.dataset.sheetVal }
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
        this.innerHTML = renderToolsFullPage(this._prefs, this._tripCtx);
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        logPerfPatch('page-tools:render', elapsed);
    }
}

export function registerPageTools(): void {
    defineElement('page-tools', PageToolsElement);
}
