import type { GuideTab, GuideTourStep } from './guide.steps';
import { resolveVisibleTourTarget } from './guide.steps';

function centerDesktopCard(cardEl: HTMLElement, vw: number, vh: number): void {
    const cardRect = cardEl.getBoundingClientRect();
    cardEl.style.left = `${Math.max(12, Math.round((vw - cardRect.width) / 2))}px`;
    cardEl.style.top = `${Math.max(16, Math.round((vh - cardRect.height) / 2))}px`;
}

function placeDesktopCardAroundSpot(
    cardEl: HTMLElement,
    spot: { top: number; left: number; w: number; h: number },
    vw: number,
    vh: number
): void {
    const cardRect = cardEl.getBoundingClientRect();
    const cardW = cardRect.width || 440;
    const cardH = cardRect.height || 300;
    const gap = 14;
    const spotBottom = spot.top + spot.h;
    const spotRight = spot.left + spot.w;

    const candidates = [
        { top: spotBottom + gap, left: spot.left },
        { top: spot.top - cardH - gap, left: spot.left },
        { top: spot.top, left: spotRight + gap },
        { top: spot.top, left: spot.left - cardW - gap }
    ];

    for (const c of candidates) {
        const clampedLeft = Math.max(14, Math.min(vw - cardW - 14, c.left));
        const clampedTop = Math.max(14, Math.min(vh - cardH - 14, c.top));
        const isOverlappingX = clampedLeft < spotRight + 4 && clampedLeft + cardW > spot.left - 4;
        const isOverlappingY = clampedTop < spotBottom + 4 && clampedTop + cardH > spot.top - 4;
        if (!isOverlappingX || !isOverlappingY) {
            cardEl.style.top = `${Math.round(clampedTop)}px`;
            cardEl.style.left = `${Math.round(clampedLeft)}px`;
            return;
        }
    }

    cardEl.style.top = `${Math.max(14, Math.round(vh - cardH - 16))}px`;
    cardEl.style.left = `${Math.max(14, Math.round(vw - cardW - 16))}px`;
}

export function positionGuideOverlay(
    rootEl: HTMLElement,
    spotlightEl: HTMLElement,
    cardEl: HTMLElement,
    tab: GuideTab,
    activeStep?: GuideTourStep
): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw <= 768;
    cardEl.classList.toggle('is-tour', tab === 'tour');
    if (isMobile) {
        cardEl.style.top = '';
        cardEl.style.left = '';
    }

    const targetElement = tab === 'tour' && activeStep ? resolveVisibleTourTarget(activeStep.selectors) : null;
    if (!targetElement) {
        rootEl.classList.remove('has-spotlight');
        cardEl.classList.remove('is-mobile-top');
        spotlightEl.hidden = true;
        if (!isMobile) centerDesktopCard(cardEl, vw, vh);
        return;
    }

    const rect = targetElement.getBoundingClientRect();
    const pad = 6;
    const spotTop = Math.max(4, Math.round(rect.top - pad));
    const spotLeft = Math.max(4, Math.round(rect.left - pad));
    const spotW = Math.min(vw - spotLeft - 4, Math.round(rect.width + pad * 2));
    const spotH = Math.min(vh - spotTop - 4, Math.round(rect.height + pad * 2));

    rootEl.classList.add('has-spotlight');
    spotlightEl.hidden = false;
    spotlightEl.style.top = `${spotTop}px`;
    spotlightEl.style.left = `${spotLeft}px`;
    spotlightEl.style.width = `${Math.max(24, spotW)}px`;
    spotlightEl.style.height = `${Math.max(24, spotH)}px`;

    if (isMobile) {
        const cardH = cardEl.getBoundingClientRect().height || Math.round(vh * 0.42);
        const spaceAbove = spotTop;
        const spaceBelow = vh - (spotTop + spotH);
        const shouldFlipTop = spaceBelow < cardH + 12 && spaceAbove > spaceBelow;
        cardEl.classList.toggle('is-mobile-top', shouldFlipTop);
        return;
    }

    cardEl.classList.remove('is-mobile-top');
    placeDesktopCardAroundSpot(cardEl, { top: spotTop, left: spotLeft, w: spotW, h: spotH }, vw, vh);
}
