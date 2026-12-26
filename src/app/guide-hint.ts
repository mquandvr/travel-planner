import { CLOSE_ICON_SVG, lsGet, lsSet } from '../common';
import { escapeHtml, t } from '../core';
import type { GuideTab } from '../features/guide';
import { logNetChunk } from '../services/test-telemetry.service';

export const GUIDE_DISMISSED_KEY = 'du_hi_guide_dismissed';

type GuideModule = typeof import('../features/guide');

let _guideMod: GuideModule | null = null;
let _guidePromise: Promise<GuideModule> | null = null;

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

async function recoverGuideFromManifest(): Promise<GuideModule | null> {
    if (typeof fetch !== 'function') return null;
    try {
        const res = await fetch('./chunk-manifest.json', { cache: 'no-store' });
        if (!res.ok) return null;
        const manifest = await res.json() as { chunks?: Record<string, string> };
        const guideUrl = manifest?.chunks?.guide;
        if (typeof guideUrl !== 'string' || !guideUrl.startsWith('./chunks/')) return null;
        const resolvedUrl = new URL(guideUrl, window.location.href).href;
        const recovered = await (import(/* @vite-ignore */ resolvedUrl) as Promise<GuideModule>);
        if (recovered && typeof recovered.openUserGuide === 'function') {
            _guideMod = recovered;
            return recovered;
        }
    } catch {
        // Fall through to inline built-in fallback guide dialog
    }
    return null;
}

function closeFallbackGuideDialog(): void {
    document.getElementById('tp-guide-root')?.remove();
}

export function openFallbackGuideDialog(): void {
    if (typeof document === 'undefined') return;
    closeFallbackGuideDialog();
    const rootDiv = document.createElement('div');
    rootDiv.id = 'tp-guide-root';
    rootDiv.className = 'tp-guide-root tp-guide-fallback';
    rootDiv.setAttribute('data-guide-fallback', '1');
    rootDiv.innerHTML = `
        <div class="tp-guide-backdrop" data-guide-act="close"></div>
        <section id="tp-guide-card" class="tp-guide-card" role="dialog" aria-modal="true" aria-labelledby="tp-guide-title" tabindex="-1">
            <header class="tp-guide-head">
                <h2 id="tp-guide-title">${escapeHtml(t('guide.btnLabel'))}</h2>
                <button type="button" class="tp-close-btn tp-guide-close" data-guide-act="close" aria-label="${escapeHtml(t('btn.close'))}">${CLOSE_ICON_SVG}</button>
            </header>
            <div class="tp-guide-body">
                <p class="tp-muted">${escapeHtml(t('guide.hintDesc'))}</p>
                <ol class="tp-guide-fallback-list">
                    <li><strong>${escapeHtml(t('nav.home'))}:</strong> ${escapeHtml(t('guide.scr1Purpose'))}</li>
                    <li><strong>${escapeHtml(t('nav.planner'))}:</strong> ${escapeHtml(t('guide.scr3Purpose'))}</li>
                    <li><strong>${escapeHtml(t('nav.timeline'))}:</strong> ${escapeHtml(t('guide.scr6Purpose'))}</li>
                    <li><strong>${escapeHtml(t('ux.toolsBtn'))}:</strong> ${escapeHtml(t('ux.sheetTitle'))}</li>
                </ol>
            </div>
        </section>
    `;
    const handleKey = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
            window.removeEventListener('keydown', handleKey);
            closeFallbackGuideDialog();
        }
    };
    window.addEventListener('keydown', handleKey);
    rootDiv.addEventListener('click', ev => {
        const tgt = ev.target as HTMLElement | null;
        if (tgt?.closest('[data-guide-act="close"]')) {
            window.removeEventListener('keydown', handleKey);
            closeFallbackGuideDialog();
        }
    });
    document.body.appendChild(rootDiv);
    rootDiv.querySelector<HTMLElement>('#tp-guide-card')?.focus();
}

export async function openUserGuideLazy(
    initialTab: GuideTab = 'screens',
    loader?: () => Promise<GuideModule>
): Promise<boolean> {
    dismissGuideHint(true);
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const loadFn = loader ?? (() => import('../features/guide'));
    try {
        if (!_guidePromise || loader) {
            _guidePromise = loadFn().then(mod => {
                _guideMod = mod;
                return mod;
            });
        }
        const mod = await _guidePromise;
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        logNetChunk('guide', 'ok', elapsed);
        mod.openUserGuide(initialTab);
        return true;
    } catch {
        _guidePromise = null;
        const recovered = await recoverGuideFromManifest();
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        if (recovered) {
            logNetChunk('guide', 'recovered', elapsed);
            recovered.openUserGuide(initialTab);
            return true;
        }
        logNetChunk('guide', 'fallback', elapsed);
        openFallbackGuideDialog();
        return false;
    }
}

export function resetGuideLoaderForTests(): void {
    _guideMod = null;
    _guidePromise = null;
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
