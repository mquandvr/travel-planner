import { escapeHtml, t } from '../core';
import type { GuideTab } from '../features/guide';

export const GUIDE_DISMISSED_KEY = 'du_hi_guide_dismissed';

let _guideMod: typeof import('../features/guide') | null = null;
let _guidePromise: Promise<typeof import('../features/guide')> | null = null;

function isGuideDismissed(): boolean {
    try {
        return localStorage.getItem(GUIDE_DISMISSED_KEY) === '1';
    } catch {
        return true;
    }
}

export function markGuideDismissed(): void {
    try {
        localStorage.setItem(GUIDE_DISMISSED_KEY, '1');
    } catch {
        // Ignore storage restrictions
    }
}

export function dismissGuideHint(persist = true): void {
    if (persist) markGuideDismissed();
    document.getElementById('tp-guide-hint')?.remove();
}

export async function openUserGuideLazy(initialTab: GuideTab = 'screens'): Promise<void> {
    dismissGuideHint(true);
    if (!_guidePromise) {
        _guidePromise = import('../features/guide').then(mod => {
            _guideMod = mod;
            return mod;
        });
    }
    const mod = await _guidePromise;
    mod.openUserGuide(initialTab);
}

export function refreshGuideUiLanguage(): void {
    _guideMod?.refreshGuideLanguage();
    const hint = document.getElementById('tp-guide-hint');
    if (hint) {
        renderHintContent(hint);
    }
}

function renderHintContent(el: HTMLElement): void {
    el.setAttribute('aria-label', t('guide.hintAria'));
    el.innerHTML = `
        <div class="tp-guide-hint-head">
            <span class="tp-guide-q" aria-hidden="true">?</span>
            <p class="tp-guide-hint-title">${escapeHtml(t('guide.hintTitle'))}</p>
        </div>
        <p class="tp-guide-hint-desc">${escapeHtml(t('guide.hintDesc'))}</p>
        <div class="tp-guide-hint-actions">
            <button type="button" class="btn btn-sm" id="btn-guide-hint-later">${escapeHtml(t('guide.hintLater'))}</button>
            <button type="button" class="btn btn-sm btn-accent" id="btn-guide-hint-start">${escapeHtml(t('guide.hintStart'))}</button>
        </div>
    `;
    el.querySelector('#btn-guide-hint-later')?.addEventListener('click', () => {
        dismissGuideHint(true);
    });
    el.querySelector('#btn-guide-hint-start')?.addEventListener('click', () => {
        void openUserGuideLazy('tour');
    });
}

export function maybeShowFirstVisitGuideHint(): void {
    if (typeof document === 'undefined' || isGuideDismissed()) return;
    if (document.getElementById('tp-guide-hint')) return;

    const hint = document.createElement('aside');
    hint.id = 'tp-guide-hint';
    hint.className = 'tp-guide-hint';
    hint.setAttribute('role', 'region');
    renderHintContent(hint);
    document.body.appendChild(hint);
}
