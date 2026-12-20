import { positionGuideOverlay } from './guide-position.helper';
import { renderGuideCardHtml } from './guide.renderer';
import {
    GUIDE_SCREENS,
    detectCurrentGuideScreen,
    getGuideScreenIndex,
    type GuideScreenId
} from './guide.screens';
import {
    getAvailableScreenTourSteps,
    resolveVisibleTourTarget,
    type GuideTab,
    type GuideTourStep
} from './guide.steps';
import { ensureGuideStyles } from './guide.styles';

interface GuideState {
    tab: GuideTab;
    stepIndex: number;
    tourSteps: readonly GuideTourStep[];
    selectedScreen: GuideScreenId;
    detectedScreen: GuideScreenId;
    rootEl: HTMLElement | null;
    spotlightEl: HTMLElement | null;
    cardEl: HTMLElement | null;
    openerEl: HTMLElement | null;
    rafId: number;
    settleTimer: number;
}

const state: GuideState = {
    tab: 'screens',
    stepIndex: 0,
    tourSteps: [],
    selectedScreen: 'history',
    detectedScreen: 'history',
    rootEl: null,
    spotlightEl: null,
    cardEl: null,
    openerEl: null,
    rafId: 0,
    settleTimer: 0
};

function updateOverlayPosition(): void {
    if (!state.rootEl || !state.spotlightEl || !state.cardEl) return;
    positionGuideOverlay(
        state.rootEl,
        state.spotlightEl,
        state.cardEl,
        state.tab,
        state.tourSteps[state.stepIndex]
    );
}

function schedulePositionUpdate(): void {
    if (!state.rootEl || state.rafId) return;
    state.rafId = requestAnimationFrame(() => {
        state.rafId = 0;
        updateOverlayPosition();
    });
}

function stepScreen(delta: -1 | 1): void {
    const idx = getGuideScreenIndex(state.selectedScreen) + delta;
    if (idx >= 0 && idx < GUIDE_SCREENS.length) {
        state.selectedScreen = GUIDE_SCREENS[idx].id;
        renderAndPosition(true);
    }
}

function handleKeyDown(e: KeyboardEvent): void {
    if (!state.rootEl) return;
    if (e.key === 'Escape') {
        e.preventDefault();
        closeUserGuide();
        return;
    }
    if (state.tab === 'screens') {
        if (e.key === 'ArrowRight') { e.preventDefault(); stepScreen(1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); stepScreen(-1); }
        return;
    }
    if (state.tab === 'tour' && e.key === 'ArrowRight' && state.stepIndex < state.tourSteps.length - 1) {
        e.preventDefault();
        state.stepIndex += 1;
        renderAndPosition(true);
    } else if (state.tab === 'tour' && e.key === 'ArrowLeft' && state.stepIndex > 0) {
        e.preventDefault();
        state.stepIndex -= 1;
        renderAndPosition(true);
    }
}

function bindCardEvents(): void {
    if (!state.cardEl) return;

    state.cardEl.querySelectorAll<HTMLButtonElement>('[data-guide-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
            const nextTab = btn.dataset.guideTab as GuideTab;
            if (nextTab === 'screens' || nextTab === 'tour' || nextTab === 'tips') {
                state.tab = nextTab;
                if (nextTab === 'tour') {
                    state.tourSteps = getAvailableScreenTourSteps(state.detectedScreen);
                    state.stepIndex = 0;
                }
                renderAndPosition(true);
            }
        });
    });

    state.cardEl.querySelectorAll<HTMLButtonElement>('[data-guide-screen]').forEach(btn => {
        btn.addEventListener('click', () => {
            const screenId = btn.dataset.guideScreen as GuideScreenId;
            if (GUIDE_SCREENS.some(s => s.id === screenId)) {
                state.selectedScreen = screenId;
                renderAndPosition(true);
            }
        });
    });

    state.cardEl.querySelectorAll<HTMLButtonElement>('[data-guide-jump]').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.guideJump);
            if (Number.isInteger(idx) && idx >= 0 && idx < state.tourSteps.length) {
                state.stepIndex = idx;
                renderAndPosition(true);
            }
        });
    });

    state.cardEl.querySelectorAll<HTMLButtonElement>('[data-guide-act]').forEach(btn => {
        btn.addEventListener('click', () => {
            const act = btn.dataset.guideAct;
            if (act === 'close') closeUserGuide();
            else if (act === 'prev-screen') stepScreen(-1);
            else if (act === 'next-screen') stepScreen(1);
            else if (act === 'prev' && state.stepIndex > 0) { state.stepIndex -= 1; renderAndPosition(true); }
            else if (act === 'next' && state.stepIndex < state.tourSteps.length - 1) { state.stepIndex += 1; renderAndPosition(true); }
        });
    });
}

function renderAndPosition(scrollTarget = false): void {
    if (!state.cardEl) return;
    if (state.settleTimer) {
        window.clearTimeout(state.settleTimer);
        state.settleTimer = 0;
    }

    state.cardEl.innerHTML = renderGuideCardHtml(
        state.tab,
        state.tourSteps,
        state.stepIndex,
        state.selectedScreen,
        state.detectedScreen
    );
    bindCardEvents();

    if (scrollTarget && state.tab === 'screens') {
        state.cardEl.querySelector<HTMLElement>('.tp-guide-screen-pill.is-active')
            ?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    } else if (scrollTarget && state.tab === 'tour') {
        const activeStep = state.tourSteps[state.stepIndex];
        const target = activeStep ? resolveVisibleTourTarget(activeStep.selectors) : null;
        if (target && typeof target.scrollIntoView === 'function') {
            target.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'center', inline: 'nearest' });
            state.settleTimer = window.setTimeout(() => {
                state.settleTimer = 0;
                updateOverlayPosition();
            }, 60);
        }
    }
    updateOverlayPosition();
}

export function isGuideOpen(): boolean {
    return state.rootEl !== null;
}

export function openUserGuide(initialTab: GuideTab = 'screens'): void {
    if (typeof document === 'undefined') return;
    ensureGuideStyles();
    state.tab = initialTab;
    state.detectedScreen = detectCurrentGuideScreen();
    state.selectedScreen = state.detectedScreen;
    state.tourSteps = getAvailableScreenTourSteps(state.detectedScreen);
    state.stepIndex = 0;

    if (state.rootEl) {
        renderAndPosition(true);
        return;
    }

    state.openerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.createElement('div');
    root.id = 'tp-guide-root';
    root.className = 'tp-guide-root';

    const backdrop = document.createElement('div');
    backdrop.className = 'tp-guide-backdrop';
    backdrop.addEventListener('click', () => closeUserGuide());

    const spotlight = document.createElement('div');
    spotlight.id = 'tp-guide-spotlight';
    spotlight.className = 'tp-guide-spotlight';
    spotlight.setAttribute('aria-hidden', 'true');
    spotlight.hidden = true;

    const card = document.createElement('section');
    card.id = 'tp-guide-card';
    card.className = 'tp-guide-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'tp-guide-title');
    card.tabIndex = -1;

    root.append(backdrop, spotlight, card);
    document.body.appendChild(root);

    state.rootEl = root;
    state.spotlightEl = spotlight;
    state.cardEl = card;

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', schedulePositionUpdate, { passive: true });
    window.addEventListener('scroll', schedulePositionUpdate, { passive: true, capture: true });

    renderAndPosition(true);
    card.focus();
}

export function closeUserGuide(): void {
    if (!state.rootEl) return;
    if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = 0; }
    if (state.settleTimer) { window.clearTimeout(state.settleTimer); state.settleTimer = 0; }
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('resize', schedulePositionUpdate);
    window.removeEventListener('scroll', schedulePositionUpdate, true);
    state.rootEl.remove();
    state.rootEl = null;
    state.spotlightEl = null;
    state.cardEl = null;
    if (state.openerEl?.isConnected) state.openerEl.focus();
    state.openerEl = null;
}

export function refreshGuideLanguage(): void {
    if (!state.rootEl) return;
    renderAndPosition(false);
}
