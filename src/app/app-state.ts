import { currentLang, escapeHtml, getNetworkModeReason, isOfflineOrDataSaverMode, t, ThemeRegistry } from '../core';
import type { AppPage, PlannerStep } from '../core';
import { loadUiPreferences, type UiPreferences } from '../core/ui/ui-preferences.store';
import type { AppOfflineBanner } from '../components/app-offline-banner';
import type { AppBottomSheet } from '../components/app-bottom-sheet';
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
    uiPrefs: UiPreferences;
    cloudSyncTimer: number | null;
    isCloudDirty: boolean;
} = {
    activePage: 'home',
    activeStep: 'result',
    runToken: 0,
    uiPrefs: loadUiPreferences(),
    cloudSyncTimer: null,
    isCloudDirty: false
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
    const themeSelectElement = document.getElementById('tp-theme-select') as HTMLSelectElement | null;
    if (themeSelectElement) {
        const lang = currentLang();
        const themes = ThemeRegistry.list();
        themeSelectElement.innerHTML = '';
        for (const item of themes) {
            const optionElement = document.createElement('option');
            optionElement.value = item.id;
            optionElement.textContent = item.name[lang] || item.id;
            if (item.id === S.uiPrefs.theme) optionElement.selected = true;
            themeSelectElement.appendChild(optionElement);
        }
        const themeTriggerLabel = themeSelectElement.closest('.tp-cselect-wrap')?.querySelector<HTMLElement>('.tp-cselect-label');
        if (themeTriggerLabel && themeSelectElement.selectedOptions[0]) {
            themeTriggerLabel.textContent = themeSelectElement.selectedOptions[0].textContent || '';
        }
    }
    const syncSimpleSelect = (id: string, value: string) => {
        const selectElement = document.getElementById(id) as HTMLSelectElement | null;
        if (!selectElement) return;
        selectElement.value = value;
        const triggerLabel = selectElement.closest('.tp-cselect-wrap')?.querySelector<HTMLElement>('.tp-cselect-label');
        if (triggerLabel && selectElement.selectedOptions[0]) {
            triggerLabel.textContent = selectElement.selectedOptions[0].textContent || '';
        }
    };
    syncSimpleSelect('tp-img-quality-select', S.uiPrefs.imageQuality);
    syncSimpleSelect('tp-img-timeout-select', String(S.uiPrefs.imageTimeoutMs));
    syncSimpleSelect('tp-import-prog-select', S.uiPrefs.importProgressDefault);
}

export function updateNetworkStatus(isForcedOnline?: boolean): void {
    const badgeElement = document.getElementById('tp-net-badge');
    const saverInput = document.getElementById('btn-data-saver') as HTMLInputElement | null;
    const isOnline = typeof isForcedOnline === 'boolean'
        ? isForcedOnline
        : (typeof navigator === 'undefined' ? true : navigator.onLine);
    const reason = !isOnline ? 'offline' : getNetworkModeReason();
    const isOfflineOrSaver = reason !== 'online';
    if (saverInput) {
        const visibleLabel = t('net.offlineToggle');
        const statusLabel = t(isOfflineOrSaver ? 'net.dataSaverOn' : 'net.dataSaverOff');
        saverInput.checked = isOfflineOrSaver;
        saverInput.setAttribute('aria-checked', isOfflineOrSaver ? 'true' : 'false');
        saverInput.setAttribute('aria-label', `${visibleLabel} — ${statusLabel}`);
    }
    if (badgeElement) {
        const label = t(reason === 'online' ? 'net.online' : (reason === 'offline' ? 'net.offlineTip' : 'net.dataSaverTip'));
        badgeElement.className = `tp-net-pill ${reason === 'online' ? 'is-online' : 'is-offline'}`;
        badgeElement.setAttribute('aria-label', label);
        badgeElement.setAttribute('title', label);
        const ico = reason === 'online'
            ? '<svg class="tp-net-ico" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2.5 6.5a8 8 0 0 1 11 0"/><path d="M4.8 9.2a4.8 4.8 0 0 1 6.4 0"/><circle cx="8" cy="12" r="1" fill="currentColor" stroke="none"/></svg>'
            : '<svg class="tp-net-ico" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 2l12 12"/><path d="M4.8 9.2a4.8 4.8 0 0 1 4.2-.8"/><circle cx="8" cy="12" r="1" fill="currentColor" stroke="none"/></svg>';
        const badgeText = reason === 'online'
            ? 'Live'
            : escapeHtml(t(reason === 'offline' ? 'net.offlineBadge' : 'net.dataSaverBadge'));
        badgeElement.innerHTML = `${ico}<span>${badgeText}</span>`;
    }
    (document.getElementById('el-offline-banner') as AppOfflineBanner | null)?.setOffline(!isOnline);
    (document.getElementById('el-bottom-sheet') as AppBottomSheet | null)?.refreshIfOpen?.();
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
    const existingElement = document.getElementById('tp-env-badge');
    if (!isTestEnvironment()) {
        existingElement?.remove();
        return;
    }
    const badgeElement = existingElement || document.createElement('div');
    badgeElement.id = 'tp-env-badge';
    badgeElement.className = 'tp-env-badge';
    badgeElement.setAttribute('role', 'status');
    badgeElement.setAttribute('aria-live', 'polite');
    badgeElement.setAttribute('aria-label', t('env.testBadgeAria'));
    badgeElement.setAttribute('title', t('env.testBadgeTitle'));
    badgeElement.textContent = '[TEST ENV]';
    if (!existingElement) {
        const brandRow = document.querySelector('.tp-brand-title-row');
        (brandRow || document.body).appendChild(badgeElement);
    }
}
