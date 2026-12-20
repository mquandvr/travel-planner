import { currentLang, escapeHtml, getNetworkModeReason, isOfflineOrDataSaverMode, t, ThemeRegistry } from '../core';
import type { AppPage, PlannerStep } from '../core';
import { loadUiPrefs, type UiPrefs } from '../core/ui/ui-prefs.store';
import type { AppOfflineBanner } from '../components/app-offline-banner';
import { fetchServerHealth } from '../features/planner-pipeline';
import { isTestEnvironment } from '../services/firebase-env';

export const IS_STATIC_MODE = typeof __TP_STATIC_MODE__ !== 'undefined' && __TP_STATIC_MODE__;
const IS_PROD_BUILD = typeof __TP_PROD_BUILD__ !== 'undefined' && __TP_PROD_BUILD__;

export function isLocalApiHost(): boolean {
    if (IS_STATIC_MODE || IS_PROD_BUILD) return false;
    if (typeof location === 'undefined') return false;
    return /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
}

export const S: {
    activePage: AppPage;
    activeStep: PlannerStep;
    runToken: number;
    uiPrefs: UiPrefs;
    cloudSyncTimer: number | null;
    cloudDirty: boolean;
} = {
    activePage: 'home',
    activeStep: 'result',
    runToken: 0,
    uiPrefs: loadUiPrefs(),
    cloudSyncTimer: null,
    cloudDirty: false
};

export function updatePrefButtons(): void {
    const schemeInput = document.getElementById('btn-scheme') as HTMLInputElement | null;
    if (schemeInput) {
        const isDark = S.uiPrefs.colorScheme === 'dark';
        schemeInput.checked = isDark;
        const lbl = t(isDark ? 'btn.lightMode' : 'btn.darkMode');
        schemeInput.setAttribute('aria-label', lbl);
        schemeInput.closest('.tp-theme-switch')?.setAttribute('title', lbl);
    }
    const layoutBtn = document.getElementById('btn-layout');
    if (layoutBtn) {
        layoutBtn.textContent = t(S.uiPrefs.layout === 'sidebar' ? 'pref.layoutTop' : 'pref.layoutSide');
    }
    const themeSel = document.getElementById('tp-theme-select') as HTMLSelectElement | null;
    if (themeSel) {
        const lang = currentLang();
        const themes = ThemeRegistry.list();
        themeSel.innerHTML = '';
        for (const item of themes) {
            const opt = document.createElement('option');
            opt.value = item.id;
            opt.textContent = item.name[lang] || item.id;
            if (item.id === S.uiPrefs.theme) opt.selected = true;
            themeSel.appendChild(opt);
        }
        const themeTriggerLabel = themeSel.closest('.tp-cselect-wrap')?.querySelector<HTMLElement>('.tp-cselect-label');
        if (themeTriggerLabel && themeSel.selectedOptions[0]) {
            themeTriggerLabel.textContent = themeSel.selectedOptions[0].textContent || '';
        }
    }
}

export function updateNetworkStatus(forceOnline?: boolean): void {
    const badge = document.getElementById('tp-net-badge');
    const saverInput = document.getElementById('btn-data-saver') as HTMLInputElement | null;
    const online = typeof forceOnline === 'boolean'
        ? forceOnline
        : (typeof navigator === 'undefined' ? true : navigator.onLine);
    const reason = !online ? 'offline' : getNetworkModeReason();
    const isOfflineOrSaver = reason !== 'online';
    if (saverInput) {
        const visibleLabel = t('net.offlineToggle');
        const statusLabel = t(isOfflineOrSaver ? 'net.dataSaverOn' : 'net.dataSaverOff');
        saverInput.checked = isOfflineOrSaver;
        saverInput.setAttribute('aria-checked', isOfflineOrSaver ? 'true' : 'false');
        saverInput.setAttribute('aria-label', `${visibleLabel} — ${statusLabel}`);
        const labelEl = saverInput.closest('.tp-offline-switch')?.querySelector<HTMLLabelElement>('.tp-offline-btn');
        if (labelEl) {
            labelEl.title = statusLabel;
        }
    }
    if (badge) {
        const label = t(reason === 'online' ? 'net.online' : (reason === 'offline' ? 'net.offlineTip' : 'net.dataSaverTip'));
        badge.className = `tp-net-pill ${reason === 'online' ? 'is-online' : 'is-offline'}`;
        badge.setAttribute('aria-label', label);
        badge.setAttribute('title', label);
        const ico = reason === 'online'
            ? '<svg class="tp-net-ico" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2.5 6.5a8 8 0 0 1 11 0"/><path d="M4.8 9.2a4.8 4.8 0 0 1 6.4 0"/><circle cx="8" cy="12" r="1" fill="currentColor" stroke="none"/></svg>'
            : '<svg class="tp-net-ico" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 2l12 12"/><path d="M4.8 9.2a4.8 4.8 0 0 1 4.2-.8"/><circle cx="8" cy="12" r="1" fill="currentColor" stroke="none"/></svg>';
        const badgeText = reason === 'online'
            ? 'Live'
            : escapeHtml(t(reason === 'offline' ? 'net.offlineBadge' : 'net.dataSaverBadge'));
        badge.innerHTML = `${ico}<span>${badgeText}</span>`;
    }
    (document.getElementById('el-offline-banner') as AppOfflineBanner | null)?.setOffline(!online);
}

export async function syncServerHealth(): Promise<void> {
    if (isOfflineOrDataSaverMode()) {
        updateNetworkStatus(typeof navigator === 'undefined' ? true : navigator.onLine);
        return;
    }
    if (!isLocalApiHost()) {
        updateNetworkStatus(typeof navigator === 'undefined' ? true : navigator.onLine);
        return;
    }
    try {
        await fetchServerHealth();
        updateNetworkStatus(true);
    } catch {
        updateNetworkStatus(false);
    }
}

export function syncTestEnvBadge(): void {
    const existing = document.getElementById('tp-env-badge');
    if (!isTestEnvironment()) {
        existing?.remove();
        return;
    }
    const badge = existing || document.createElement('div');
    badge.id = 'tp-env-badge';
    badge.className = 'tp-env-badge';
    badge.setAttribute('role', 'status');
    badge.setAttribute('aria-live', 'polite');
    badge.setAttribute('aria-label', t('env.testBadgeAria'));
    badge.setAttribute('title', t('env.testBadgeTitle'));
    badge.textContent = '[TEST ENV]';
    if (!existing) {
        const brandRow = document.querySelector('.tp-brand-title-row');
        (brandRow || document.body).appendChild(badge);
    }
}
