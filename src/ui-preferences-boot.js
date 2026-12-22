(function () {
    'use strict';
    try {
        var raw = localStorage.getItem('tp_ui_prefs_v1');
        if (!raw) return;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return;
        if (parsed.layout === 'sidebar' || parsed.layout === 'topbar') {
            document.body.dataset.layout = parsed.layout;
        }
        if (parsed.colorScheme === 'dark' || parsed.colorScheme === 'light') {
            document.body.dataset.colorScheme = parsed.colorScheme;
        }
        if (typeof parsed.theme === 'string' && parsed.theme) {
            document.body.dataset.theme = parsed.theme;
        }
    } catch (_err) {
        // Ignore storage errors during pre-paint boot.
    }
})();
