import { lsGet, lsSet } from '../common';
import { escapeHtml, t } from '../core';
import type { GuideTab } from '../features/guide';

export const GUIDE_DISMISSED_KEY = 'du_hi_guide_dismissed';

let _guideMod: typeof import('../features/guide') | null = null;
let _guidePromise: Promise<typeof import('../features/guide')> | null = null;

function isGuideDismissed(): boolean {
    if (typeof localStorage === 'undefined') return true;
    return lsGet(GUIDE_DISMISSED_KEY) === '1';
}

export function markGuideDismissed(): void {
    lsSet(GUIDE_DISMISSED_KEY, '1');
}

export function dismissGuideHint(shouldPersist = true): void {
    if (shouldPersist) markGuideDismissed();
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
    const hintElement = document.getElementById('tp-guide-hint');
    if (hintElement) {
        renderHintContent(hintElement);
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

    const hintElement = document.createElement('aside');
    hintElement.id = 'tp-guide-hint';
    hintElement.className = 'tp-guide-hint';
    hintElement.setAttribute('role', 'region');
    renderHintContent(hintElement);
    document.body.appendChild(hintElement);
}
