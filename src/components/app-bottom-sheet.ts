import { currentLang, escapeHtml, t } from '../core';
import type { UiPreferences } from '../core/ui/ui-preferences.store';
import { hapticTap, isWakeLockActive, isWakeLockSupported, listRegisteredThemes } from '../services/ux.service';

const sheetCss = new CSSStyleSheet();
sheetCss.replaceSync(`
dialog {
    margin: auto auto 0;
    width: min(34rem, 100vw);
    max-width: 100vw;
    padding: 0;
    border: 1px solid var(--surface-300, #d6d0c4);
    border-radius: var(--radius-lg, 1rem) var(--radius-lg, 1rem) 0 0;
    background: var(--card-bg, #fcfbf8);
    color: var(--surface-900, #181816);
    box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.25);
    font-family: var(--font-sans, system-ui, sans-serif);
    overscroll-behavior: contain;
    touch-action: pan-y;
}
dialog::backdrop {
    background: rgba(12, 16, 15, 0.56);
    backdrop-filter: blur(4px);
}
.handle-wrap {
    display: flex;
    justify-content: center;
    padding: 0.6rem 0 0.2rem;
    cursor: grab;
    touch-action: none;
}
.handle {
    width: 2.75rem;
    height: 0.28rem;
    border-radius: 9999px;
    background: var(--surface-300, #d6d0c4);
}
.head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.5rem 1.125rem 0.75rem;
    border-bottom: 1px solid var(--surface-200, #e5e1d8);
}
.head h3 {
    margin: 0;
    font-size: 1rem;
    font-family: var(--font-serif, serif);
}
.body {
    padding: 0.9rem 1.125rem calc(1.25rem + env(safe-area-inset-bottom, 0px));
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
}
.row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
}
.field {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--surface-700, #45433e);
}
select, .btn {
    min-height: 2.5rem;
    padding: 0 0.75rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--surface-300, #d6d0c4);
    background: var(--white, #ffffff);
    color: var(--surface-900, #181816);
    font-family: inherit;
    font-size: 0.86rem;
    font-weight: 600;
    cursor: pointer;
}
.btn-accent {
    background: var(--brand-600, #0f5f58);
    border-color: var(--brand-600, #0f5f58);
    color: var(--on-brand, #ffffff);
}
.btn-close {
    min-height: 2.5rem;
    min-width: 2.5rem;
    padding: 0 0.55rem;
}
select:focus-visible, .btn:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow: var(--focus-ring);
}
`);

export class AppBottomSheet extends HTMLElement {
    private _prefs: UiPreferences = { theme: 'default-theme', layout: 'topbar', colorScheme: 'light' };
    private _startY = 0;
    private _deltaY = 0;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [sheetCss];
    }

    public openSheet(prefs: UiPreferences, _isStatic?: boolean): void {
        this._prefs = prefs;
        const existingDialogElement = this.shadowRoot?.querySelector('dialog');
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

    public closeSheet(): void {
        const dialogElement = this.shadowRoot?.querySelector('dialog');
        if (dialogElement?.open) dialogElement.close();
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
                    <button type="button" class="btn btn-close" id="btn-close" aria-label="${escapeHtml(t('btn.close'))}">×</button>
                </header>
                <div class="body">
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
                if (action === 'apikey') this.closeSheet();
                this.dispatchEvent(new CustomEvent('app:sheet-action', { bubbles: true, composed: true, detail: { action } }));
            });
        });
    }
}

export function registerBottomSheet(): void {
    if (!customElements.get('app-bottom-sheet')) {
        customElements.define('app-bottom-sheet', AppBottomSheet);
    }
}
