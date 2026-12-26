(function registerDuHiServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const RELOAD_GUARD_KEY = 'tp_sw_reloaded_at';
    const RELOAD_COOLDOWN_MS = 10000;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let hasReloaded = false;

    function canTriggerReload() {
        try {
            if (typeof sessionStorage === 'undefined') return true;
            const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
            if (Number.isFinite(last) && last > 0 && Date.now() - last < RELOAD_COOLDOWN_MS) {
                return false;
            }
            sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
            return true;
        } catch {
            return true;
        }
    }

    function reloadOnceSafely() {
        if (hasReloaded || !canTriggerReload()) return;
        hasReloaded = true;
        window.location.reload();
    }

    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) return;
        reloadOnceSafely();
    });

    function watchInstallingWorker(registration, installing) {
        if (!installing) return;
        installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                if (registration.waiting) {
                    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- ServiceWorker.postMessage does not accept targetOrigin
                    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
                }
                window.setTimeout(() => {
                    const banner = document.getElementById('el-offline-banner');
                    if (registration.waiting && banner && typeof banner.setWaitingWorker === 'function') {
                        banner.setWaitingWorker(registration.waiting);
                    }
                }, 800);
            }
        });
    }

    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(registration => {
            const checkForUpdate = () => registration.update().catch(() => undefined);
            checkForUpdate();

            if (registration.waiting && navigator.serviceWorker.controller) {
                // oxlint-disable-next-line unicorn/require-post-message-target-origin -- ServiceWorker.postMessage does not accept targetOrigin
                registration.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
            if (registration.installing) {
                watchInstallingWorker(registration, registration.installing);
            }

            registration.addEventListener('updatefound', () => {
                watchInstallingWorker(registration, registration.installing);
            });

            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    checkForUpdate();
                }
            });

            window.addEventListener('online', checkForUpdate);
        }).catch(() => undefined);
    });

    document.addEventListener('app:sw-update', () => {
        reloadOnceSafely();
    });
})();
