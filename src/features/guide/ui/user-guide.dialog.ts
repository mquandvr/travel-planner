import { t } from '../../../core';
import { positionGuideOverlay } from './guide-position.helper';
import { renderGuideCardHtml } from './guide.renderer';
import { GUIDE_SCREENS, detectCurrentGuideScreen, getGuideScreenIndex, type GuideScreenId } from './guide.screens';
import { getAvailableScreenTourSteps, resolveVisibleTourTarget, type GuideTab, type GuideTourStep } from './guide.steps';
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
    lastAdvanceAt: number;
    touchStartX: number;
    touchStartY: number;
}

const GUIDE_STATE: GuideState = {
    tab: 'screens', stepIndex: 0, tourSteps: [],
    selectedScreen: 'history', detectedScreen: 'history',
    rootEl: null, spotlightEl: null, cardEl: null, openerEl: null,
    rafId: 0, settleTimer: 0, lastAdvanceAt: 0, touchStartX: 0, touchStartY: 0
};

function updateOverlayPosition(): void {
    if (!GUIDE_STATE.rootEl || !GUIDE_STATE.spotlightEl || !GUIDE_STATE.cardEl) return;
    positionGuideOverlay(
        GUIDE_STATE.rootEl,
        GUIDE_STATE.spotlightEl,
        GUIDE_STATE.cardEl,
        GUIDE_STATE.tab,
        GUIDE_STATE.tourSteps[GUIDE_STATE.stepIndex]
    );
}

function schedulePositionUpdate(): void {
    if (!GUIDE_STATE.rootEl || GUIDE_STATE.rafId) return;
    GUIDE_STATE.rafId = requestAnimationFrame(() => {
        GUIDE_STATE.rafId = 0;
        updateOverlayPosition();
    });
}

function stepScreen(delta: -1 | 1): void {
    const idx = getGuideScreenIndex(GUIDE_STATE.selectedScreen) + delta;
    if (idx >= 0 && idx < GUIDE_SCREENS.length) {
        GUIDE_STATE.selectedScreen = GUIDE_SCREENS[idx].id;
        renderAndPosition(true);
    }
}

function nextStep(): void {
    if (GUIDE_STATE.tab !== 'tour') return;
    if (GUIDE_STATE.stepIndex < GUIDE_STATE.tourSteps.length - 1) {
        GUIDE_STATE.stepIndex += 1;
        renderAndPosition(true);
    } else {
        closeUserGuide();
    }
}

function advanceTourFromSpotlight(): void {
    const now = Date.now();
    if (now - GUIDE_STATE.lastAdvanceAt < 350) return;
    GUIDE_STATE.lastAdvanceAt = now;
    nextStep();
}

function handleTargetDocumentClick(e: MouseEvent): void {
    if (!GUIDE_STATE.rootEl || GUIDE_STATE.tab !== 'tour') return;
    const eventTarget = e.target as Node | null;
    if (!eventTarget || GUIDE_STATE.cardEl?.contains(eventTarget)) return;
    const activeStep = GUIDE_STATE.tourSteps[GUIDE_STATE.stepIndex];
    const targetElement = activeStep ? resolveVisibleTourTarget(activeStep.selectors) : null;
    if (targetElement && (eventTarget === targetElement || targetElement.contains(eventTarget))) {
        advanceTourFromSpotlight();
    }
}

function handleKeyDown(e: KeyboardEvent): void {
    if (!GUIDE_STATE.rootEl) return;
    if (e.key === 'Escape') {
        e.preventDefault();
        closeUserGuide();
        return;
    }
    if (GUIDE_STATE.tab === 'screens') {
        if (e.key === 'ArrowRight') { e.preventDefault(); stepScreen(1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); stepScreen(-1); }
        return;
    }
    if (GUIDE_STATE.tab === 'tour' && e.key === 'ArrowRight' && GUIDE_STATE.stepIndex < GUIDE_STATE.tourSteps.length - 1) {
        e.preventDefault();
        nextStep();
    } else if (GUIDE_STATE.tab === 'tour' && e.key === 'ArrowLeft' && GUIDE_STATE.stepIndex > 0) {
        e.preventDefault();
        GUIDE_STATE.stepIndex -= 1;
        renderAndPosition(true);
    }
}

function bindCardEvents(): void {
    if (!GUIDE_STATE.cardEl) return;

    GUIDE_STATE.cardEl.querySelectorAll<HTMLButtonElement>('[data-guide-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
            const nextTab = btn.dataset.guideTab as GuideTab;
            if (nextTab === 'screens' || nextTab === 'tour' || nextTab === 'tips') {
                GUIDE_STATE.tab = nextTab;
                if (nextTab === 'tour') {
                    GUIDE_STATE.tourSteps = getAvailableScreenTourSteps(GUIDE_STATE.detectedScreen);
                    GUIDE_STATE.stepIndex = 0;
                }
                renderAndPosition(true);
            }
        });
    });

    GUIDE_STATE.cardEl.querySelectorAll<HTMLButtonElement>('[data-guide-screen]').forEach(btn => {
        btn.addEventListener('click', () => {
            const screenId = btn.dataset.guideScreen as GuideScreenId;
            if (GUIDE_SCREENS.some(s => s.id === screenId)) {
                GUIDE_STATE.selectedScreen = screenId;
                renderAndPosition(true);
            }
        });
    });

    GUIDE_STATE.cardEl.querySelectorAll<HTMLButtonElement>('[data-guide-jump]').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.guideJump);
            if (Number.isInteger(idx) && idx >= 0 && idx < GUIDE_STATE.tourSteps.length) {
                GUIDE_STATE.stepIndex = idx;
                renderAndPosition(true);
            }
        });
    });

    GUIDE_STATE.cardEl.querySelectorAll<HTMLButtonElement>('[data-guide-act]').forEach(btn => {
        btn.addEventListener('click', () => {
            const act = btn.dataset.guideAct;
            if (act === 'close') closeUserGuide();
            else if (act === 'prev-screen') stepScreen(-1);
            else if (act === 'next-screen') stepScreen(1);
            else if (act === 'prev' && GUIDE_STATE.stepIndex > 0) { GUIDE_STATE.stepIndex -= 1; renderAndPosition(true); }
            else if (act === 'next') nextStep();
        });
    });
}

function renderAndPosition(shouldScrollTarget = false): void {
    if (!GUIDE_STATE.cardEl) return;
    if (GUIDE_STATE.settleTimer) {
        window.clearTimeout(GUIDE_STATE.settleTimer);
        GUIDE_STATE.settleTimer = 0;
    }

    GUIDE_STATE.cardEl.innerHTML = renderGuideCardHtml(
        GUIDE_STATE.tab,
        GUIDE_STATE.tourSteps,
        GUIDE_STATE.stepIndex,
        GUIDE_STATE.selectedScreen,
        GUIDE_STATE.detectedScreen
    );
    bindCardEvents();

    if (shouldScrollTarget && GUIDE_STATE.tab === 'screens') {
        GUIDE_STATE.cardEl.querySelector<HTMLElement>('.tp-guide-screen-pill.is-active')
            ?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    } else if (shouldScrollTarget && GUIDE_STATE.tab === 'tour') {
        const activeStep = GUIDE_STATE.tourSteps[GUIDE_STATE.stepIndex];
        const targetElement = activeStep ? resolveVisibleTourTarget(activeStep.selectors) : null;
        if (targetElement && typeof targetElement.scrollIntoView === 'function') {
            targetElement.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'center', inline: 'nearest' });
            GUIDE_STATE.settleTimer = window.setTimeout(() => {
                GUIDE_STATE.settleTimer = 0;
                updateOverlayPosition();
            }, 60);
        }
    }
    updateOverlayPosition();
}

function createSpotlightElement(): HTMLDivElement {
    const spotlightDiv = document.createElement('div');
    spotlightDiv.id = 'tp-guide-spotlight';
    spotlightDiv.className = 'tp-guide-spotlight';
    spotlightDiv.setAttribute('role', 'button');
    spotlightDiv.setAttribute('aria-label', t('guide.next'));
    spotlightDiv.tabIndex = 0;
    spotlightDiv.hidden = true;
    spotlightDiv.addEventListener('touchstart', e => {
        const touch = e.changedTouches[0];
        if (!touch) return;
        GUIDE_STATE.touchStartX = touch.clientX;
        GUIDE_STATE.touchStartY = touch.clientY;
    }, { passive: true });
    spotlightDiv.addEventListener('touchend', e => {
        const touch = e.changedTouches[0];
        if (!touch) return;
        if (Math.abs(touch.clientX - GUIDE_STATE.touchStartX) < 12 && Math.abs(touch.clientY - GUIDE_STATE.touchStartY) < 12) {
            e.preventDefault();
            e.stopPropagation();
            advanceTourFromSpotlight();
        }
    });
    spotlightDiv.addEventListener('click', e => { e.stopPropagation(); advanceTourFromSpotlight(); });
    spotlightDiv.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advanceTourFromSpotlight(); }
    });
    return spotlightDiv;
}

export function openUserGuide(initialTab: GuideTab = 'screens'): void {
    if (typeof document === 'undefined') return;
    ensureGuideStyles();
    GUIDE_STATE.tab = initialTab;
    GUIDE_STATE.detectedScreen = detectCurrentGuideScreen();
    GUIDE_STATE.selectedScreen = GUIDE_STATE.detectedScreen;
    GUIDE_STATE.tourSteps = getAvailableScreenTourSteps(GUIDE_STATE.detectedScreen);
    GUIDE_STATE.stepIndex = 0;

    if (GUIDE_STATE.rootEl) {
        renderAndPosition(true);
        return;
    }

    GUIDE_STATE.openerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const rootDiv = document.createElement('div');
    rootDiv.id = 'tp-guide-root';
    rootDiv.className = 'tp-guide-root';

    const backdropDiv = document.createElement('div');
    backdropDiv.className = 'tp-guide-backdrop';
    const spotlightDiv = createSpotlightElement();

    const cardElement = document.createElement('section');
    cardElement.id = 'tp-guide-card';
    cardElement.className = 'tp-guide-card';
    cardElement.setAttribute('role', 'dialog');
    cardElement.setAttribute('aria-modal', 'true');
    cardElement.setAttribute('aria-labelledby', 'tp-guide-title');
    cardElement.tabIndex = -1;

    rootDiv.append(backdropDiv, spotlightDiv, cardElement);
    document.body.appendChild(rootDiv);

    GUIDE_STATE.rootEl = rootDiv;
    GUIDE_STATE.spotlightEl = spotlightDiv;
    GUIDE_STATE.cardEl = cardElement;

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', schedulePositionUpdate, { passive: true });
    window.addEventListener('scroll', schedulePositionUpdate, { passive: true, capture: true });
    document.addEventListener('click', handleTargetDocumentClick, true);

    renderAndPosition(true);
    cardElement.focus();
}

export function closeUserGuide(): void {
    if (!GUIDE_STATE.rootEl) return;
    if (GUIDE_STATE.rafId) { cancelAnimationFrame(GUIDE_STATE.rafId); GUIDE_STATE.rafId = 0; }
    if (GUIDE_STATE.settleTimer) { window.clearTimeout(GUIDE_STATE.settleTimer); GUIDE_STATE.settleTimer = 0; }
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('resize', schedulePositionUpdate);
    window.removeEventListener('scroll', schedulePositionUpdate, true);
    document.removeEventListener('click', handleTargetDocumentClick, true);
    GUIDE_STATE.rootEl.remove();
    GUIDE_STATE.rootEl = null;
    GUIDE_STATE.spotlightEl = null;
    GUIDE_STATE.cardEl = null;
    if (GUIDE_STATE.openerEl?.isConnected) GUIDE_STATE.openerEl.focus();
    GUIDE_STATE.openerEl = null;
}

export function refreshGuideLanguage(): void {
    if (!GUIDE_STATE.rootEl) return;
    renderAndPosition(false);
}
