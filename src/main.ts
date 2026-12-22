import 'virtual:theme-manifests';
import 'virtual:event-manifests';
import { setLanguage } from './core';
import { registerToastElement } from './features/notifications';
import { registerTripFormElement } from './features/trip-form';
import { registerHistoryPageElement } from './features/trip-history';
import { registerOfflineBanner } from './components/app-offline-banner';
import { registerBottomNav } from './components/app-bottom-nav';
import { registerBottomSheet } from './components/app-bottom-sheet';
import { registerIntentPanel } from './components/app-intent-panel';
import { registerScraperStage } from './components/app-scraper-stage';
import { boot } from './app/boot';

registerToastElement();
registerTripFormElement();
registerHistoryPageElement();
registerOfflineBanner();
registerBottomNav();
registerBottomSheet();
registerIntentPanel();
registerScraperStage();

if (document.readyState === 'loading') {
    const handleDomContentLoaded = () => {
        void boot();
    };
    document.addEventListener('DOMContentLoaded', handleDomContentLoaded);
} else {
    boot();
}

export { setLanguage };
