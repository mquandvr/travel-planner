(function registerDuHiServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let hasReloaded = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || hasReloaded) return;
        hasReloaded = true;
        window.location.reload();
    });

    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(registration => {
            registration.update().catch(() => undefined);

            const activateWaiting = () => {
                if (registration.waiting && navigator.serviceWorker.controller) {
                    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
                }
            };
            activateWaiting();

            registration.addEventListener('updatefound', () => {
                const installing = registration.installing;
                if (!installing) return;
                installing.addEventListener('statechange', () => {
                    if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                        activateWaiting();
                        window.setTimeout(() => {
                            const banner = document.getElementById('el-offline-banner');
                            if (registration.waiting && banner && typeof banner.setWaitingWorker === 'function') {
                                banner.setWaitingWorker(registration.waiting);
                            }
                        }, 800);
                    }
                });
            });

            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    registration.update().catch(() => undefined);
                }
            });
        }).catch(() => undefined);
    });

    document.addEventListener('app:sw-update', () => {
        if (hasReloaded) return;
        hasReloaded = true;
        window.location.reload();
    });
})();
