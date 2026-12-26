import { BACK_ARROW_ICON_SVG, bindDragScroll, CLOSE_ICON_SVG } from '../common';
import { currentLang, escapeHtml, getNetworkModeReason, t } from '../core';
import type { UiPreferences } from '../core/ui/ui-preferences.store';
import { hapticTap, isWakeLockActive, isWakeLockSupported, listRegisteredThemes, prefersReducedMotion } from '../services/ux.service';
import { BOTTOM_SHEET_CSS } from './app-bottom-sheet.styles';

export interface SheetTripContext {
    hasTrip: boolean;
    routeLabel: string;
    isEditingTripBar: boolean;
}

const DEFAULT_TRIP_CTX: SheetTripContext = { hasTrip: false, routeLabel: '', isEditingTripBar: false };

export class AppBottomSheet extends HTMLElement {
    private _prefs: UiPreferences = { theme: 'default-theme', layout: 'topbar', colorScheme: 'light', imageQuality: 'balanced', imageTimeoutMs: 5000, importProgressDefault: 'expanded' };
    private _tripCtx: SheetTripContext = DEFAULT_TRIP_CTX;
    private _startY = 0;
    private _deltaY = 0;
    private _closeTimer: number | null = null;
    private _detachDragScroll: (() => void) | null = null;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [BOTTOM_SHEET_CSS];
    }

    disconnectedCallback(): void {
        this._detachDragScroll?.();
        this._detachDragScroll = null;
    }

    public openSheet(prefs: UiPreferences, _isStatic?: boolean, tripCtx?: SheetTripContext): void {
        this._prefs = prefs;
        if (tripCtx) this._tripCtx = tripCtx;
        const existingDialogElement = this.shadowRoot?.querySelector('dialog');
        if (this._closeTimer !== null) {
            window.clearTimeout(this._closeTimer);
            this._closeTimer = null;
        }
        existingDialogElement?.classList.remove('is-closing');
        if (existingDialogElement?.open) {
            this.render(existingDialogElement);
            return;
        }
        this.render();
        const dialogElement = this.shadowRoot?.querySelector('dialog');
        if (dialogElement && !dialogElement.open) {
            dialogElement.showModal();
        }
    }

    public refreshIfOpen(tripCtx?: SheetTripContext): void {
        if (tripCtx) this._tripCtx = tripCtx;
        const dialogElement = this.shadowRoot?.querySelector('dialog');
        if (dialogElement?.open) {
            this.render(dialogElement);
        }
    }

    public closeSheet(): void {
        const dialogElement = this.shadowRoot?.querySelector('dialog');
        if (!dialogElement?.open) return;
        if (prefersReducedMotion()) {
            dialogElement.classList.remove('is-closing');
            dialogElement.close();
            return;
        }
        if (this._closeTimer !== null) return;
        dialogElement.classList.add('is-closing');
        this._closeTimer = window.setTimeout(() => {
            this._closeTimer = null;
            dialogElement.classList.remove('is-closing');
            if (dialogElement.open) dialogElement.close();
        }, 180);
    }

    private renderTripToolsCardHtml(): string {
        if (!this._tripCtx.hasTrip) return '';
        const editLabel = t(this._tripCtx.isEditingTripBar ? 'res.btnCloseEdit' : 'res.btnEditTrip');
        return `
            <section class="trip-tools-card" aria-label="${escapeHtml(t('tools.tripActionsTitle'))}">
                <div class="trip-tools-head">
                    <span class="trip-tools-title">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                        <span>${escapeHtml(t('tools.tripActionsTitle'))}</span>
                    </span>
                    ${this._tripCtx.routeLabel ? `<span class="trip-route-pill">${escapeHtml(this._tripCtx.routeLabel)}</span>` : ''}
                </div>
                <div class="trip-actions-grid">
                    <button type="button" class="btn" id="btn-toggle-trip-edit" data-sheet-act="trip-edit">${escapeHtml(editLabel)}</button>
                    <button type="button" class="btn btn-accent" id="btn-res-save" data-sheet-act="trip-save">${escapeHtml(t('res.btnSave'))}</button>
                </div>
                <span class="trip-section-label">${escapeHtml(t('res.exportSection'))}</span>
                <div class="trip-actions-grid">
                    <button type="button" class="btn" id="btn-res-visa-pdf" data-sheet-act="trip-visa-pdf">${escapeHtml(t('visa.btnPdf'))}</button>
                    <button type="button" class="btn" id="btn-res-visa-docx" data-sheet-act="trip-visa-docx">${escapeHtml(t('visa.btnDocx'))}</button>
                    <button type="button" class="btn" id="btn-res-offline-pkg" data-sheet-act="trip-offline-pkg">${escapeHtml(t('io.btnOfflinePackage'))}</button>
                    <button type="button" class="btn" id="btn-res-gsheet" data-sheet-act="trip-gsheet">${escapeHtml(t('io.btnExportSheet'))}</button>
                    <button type="button" class="btn" data-res-action="md" data-sheet-act="trip-copy-md">${escapeHtml(t('res.btnCopyMd'))}</button>
                    <button type="button" class="btn" data-res-action="json" data-sheet-act="trip-export-json">${escapeHtml(t('io.btnExportJson'))}</button>
                    <button type="button" class="btn" data-res-action="print" data-sheet-act="trip-print">${escapeHtml(t('res.btnPrint'))}</button>
                </div>
            </section>
        `;
    }

    private renderNetworkCardHtml(): string {
        const reason = getNetworkModeReason();
        const isOnline = reason === 'online';
        const badgeText = isOnline
            ? 'Live'
            : escapeHtml(t(reason === 'offline' ? 'net.offlineBadge' : 'net.dataSaverBadge'));
        const descKey = reason === 'online'
            ? 'net.onlineDesc'
            : (reason === 'offline' ? 'net.offlineDesc' : 'net.dataSaverDesc');
        const wifiSvg = isOnline
            ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1" fill="currentColor" stroke="none"/></svg>'
            : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><circle cx="12" cy="20" r="1" fill="currentColor" stroke="none"/></svg>';
        const toggleLabel = `${t('net.modeLabel')}: ${t(isOnline ? 'ux.wakeLockOff' : 'net.offline')}`;

        return `
            <section class="net-card" aria-label="${escapeHtml(t('net.cardTitle'))}">
                <div class="net-head">
                    <span class="net-title-wrap">${wifiSvg}<span>${escapeHtml(t('net.cardTitle'))}</span></span>
                    <span class="net-pill ${isOnline ? 'is-online' : 'is-offline'}">${badgeText}</span>
                </div>
                <p class="net-desc">${escapeHtml(t(descKey))}</p>
                <div class="net-actions">
                    <button type="button" class="btn${isOnline ? '' : ' btn-accent'}" id="sheet-net-toggle" role="switch" aria-checked="${isOnline ? 'false' : 'true'}" data-sheet-act="network-toggle">${escapeHtml(toggleLabel)}</button>
                    <button type="button" class="btn" id="sheet-net-sync" data-sheet-act="network-sync">${escapeHtml(t('net.syncNowBtn'))}</button>
                </div>
            </section>
        `;
    }

    private renderMediaPrefsCardHtml(): string {
        const qualities: Array<{ key: UiPreferences['imageQuality']; label: string }> = [
            { key: 'balanced', label: t('pref.imgBalanced') },
            { key: 'saver', label: t('pref.imgSaver') },
            { key: 'hd', label: t('pref.imgHd') },
            { key: 'text_only', label: t('pref.imgTextOnly') }
        ];
        const timeouts: Array<{ key: UiPreferences['imageTimeoutMs']; label: string }> = [
            { key: 3000, label: '3s' }, { key: 5000, label: '5s' }, { key: 8000, label: '8s' }
        ];
        const progModes: Array<{ key: UiPreferences['importProgressDefault']; label: string }> = [
            { key: 'expanded', label: t('nb.progModeExpanded') },
            { key: 'auto_minimize', label: t('nb.progModeAutoMin') }
        ];
        const renderChips = (act: string, items: Array<{ key: string | number; label: string }>, cur: string | number) =>
            items.map(item => `<button type="button" class="chip-btn${cur === item.key ? ' is-active' : ''}" data-sheet-act="${act}" data-sheet-val="${escapeHtml(String(item.key))}" aria-pressed="${cur === item.key ? 'true' : 'false'}">${escapeHtml(item.label)}</button>`).join('');
        return `
            <section class="prefs-card" aria-label="${escapeHtml(t('pref.imgQuality'))}">
                <span class="trip-section-label">${escapeHtml(t('pref.imgQuality'))}</span>
                <div class="chip-row is-quality-grid">${renderChips('image-quality', qualities, this._prefs.imageQuality)}</div>
                <span class="trip-section-label">${escapeHtml(t('pref.imgTimeout'))}</span>
                <div class="chip-row">${renderChips('image-timeout', timeouts, this._prefs.imageTimeoutMs)}</div>
                <span class="trip-section-label">${escapeHtml(t('pref.importProgDefault'))}</span>
                <div class="chip-row is-two-col">${renderChips('import-progress-default', progModes, this._prefs.importProgressDefault)}</div>
            </section>
        `;
    }

    private render(targetDlg?: HTMLDialogElement): void {
        if (!this.shadowRoot) return;
        const themes = listRegisteredThemes(currentLang());
        const hasWakeLockSupport = isWakeLockSupported();
        const hasWakeLockActive = isWakeLockActive();

        const dialogElement = targetDlg || document.createElement('dialog');
        if (!targetDlg) {
            dialogElement.setAttribute('aria-labelledby', 'sheet-title');
            this.shadowRoot.replaceChildren(dialogElement);
        }
        dialogElement.innerHTML = `
                <div class="handle-wrap" id="sheet-handle" aria-hidden="true"><span class="handle"></span></div>
                <header class="head">
                    <h3 id="sheet-title">${escapeHtml(t('ux.sheetTitle'))}</h3>
                    <button type="button" class="btn-close" id="btn-close" aria-label="${escapeHtml(t('btn.close'))}" title="${escapeHtml(t('btn.close'))}">
                        <span class="btn-close-mobile" aria-hidden="true">${BACK_ARROW_ICON_SVG}<span>${escapeHtml(t('btn.back'))}</span></span>
                        <span class="btn-close-desktop" aria-hidden="true">${CLOSE_ICON_SVG}</span>
                    </button>
                </header>
                <div class="body">
                    ${this.renderTripToolsCardHtml()}
                    ${this.renderNetworkCardHtml()}
                    ${this.renderMediaPrefsCardHtml()}
                    <label class="field">
                        <span>${escapeHtml(t('pref.theme'))}</span>
                        <select id="sheet-theme">
                            ${themes.map(th => `<option value="${escapeHtml(th.id)}"${this._prefs.theme === th.id ? ' selected' : ''}>${escapeHtml(th.label)}</option>`).join('')}
                        </select>
                    </label>
                    <div class="row">
                        <button type="button" class="btn" data-sheet-act="scheme">${escapeHtml(t(this._prefs.colorScheme === 'dark' ? 'btn.lightMode' : 'btn.darkMode'))}</button>
                        <button type="button" class="btn" data-sheet-act="lang">${escapeHtml(currentLang() === 'vi' ? 'EN' : 'VI')}</button>
                    </div>
                    <button type="button" class="btn" data-sheet-act="layout">${escapeHtml(t(this._prefs.layout === 'sidebar' ? 'pref.layoutTop' : 'pref.layoutSide'))}</button>
                    ${hasWakeLockSupport ? `
                        <button type="button" class="btn${hasWakeLockActive ? ' btn-accent' : ''}" data-sheet-act="wakelock">
                            ${escapeHtml(t('ux.wakeLockLabel'))}: ${escapeHtml(t(hasWakeLockActive ? 'ux.wakeLockOn' : 'ux.wakeLockOff'))}
                        </button>
                    ` : ''}
                </div>
        `;

        const handleElement = this.shadowRoot.getElementById('sheet-handle');
        this.shadowRoot.getElementById('btn-close')?.addEventListener('click', () => this.closeSheet());
        if (!targetDlg) {
            dialogElement?.addEventListener('click', e => {
                if (e.target === dialogElement) this.closeSheet();
            });
        }

        handleElement?.addEventListener('pointerdown', e => {
            this._startY = e.clientY;
            this._deltaY = 0;
            handleElement.setPointerCapture(e.pointerId);
        });
        handleElement?.addEventListener('pointermove', e => {
            if (!this._startY || !dialogElement) return;
            this._deltaY = Math.max(0, e.clientY - this._startY);
            dialogElement.style.transform = `translateY(${this._deltaY}px)`;
        });
        handleElement?.addEventListener('pointerup', () => {
            if (!dialogElement) return;
            dialogElement.style.transform = '';
            if (this._deltaY > 75) {
                hapticTap(8);
                this.closeSheet();
            }
            this._startY = 0;
            this._deltaY = 0;
        });

        this.shadowRoot.getElementById('sheet-theme')?.addEventListener('change', e => {
            const theme = (e.target as HTMLSelectElement).value;
            this.dispatchEvent(new CustomEvent('app:sheet-action', { bubbles: true, composed: true, detail: { action: 'theme', value: theme } }));
        });

        this.shadowRoot.querySelectorAll<HTMLButtonElement>('[data-sheet-act]').forEach(btn => {
            btn.addEventListener('click', () => {
                hapticTap(10);
                const action = btn.dataset.sheetAct;
                const value = btn.dataset.sheetVal;
                if (action === 'apikey' || action?.startsWith('trip-')) this.closeSheet();
                this.dispatchEvent(new CustomEvent('app:sheet-action', { bubbles: true, composed: true, detail: { action, value } }));
            });
        });
        this._detachDragScroll?.();
        this._detachDragScroll = bindDragScroll(this.shadowRoot, '.chip-row');
    }
}

export function registerBottomSheet(): void {
    if (!customElements.get('app-bottom-sheet')) {
        customElements.define('app-bottom-sheet', AppBottomSheet);
    }
}
