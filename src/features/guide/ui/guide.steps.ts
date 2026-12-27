import type { GuideScreenId } from './guide.screens';

export type GuideTab = 'screens' | 'tour' | 'tips';

export interface GuideTourStep {
    readonly id: string;
    readonly titleKey: string;
    readonly descKey: string;
    readonly selectors: readonly string[];
}

export interface GuideTipItem {
    readonly id: string;
    readonly icon: string;
    readonly titleKey: string;
    readonly descKey: string;
}

export const GUIDE_SCREEN_TOURS: Readonly<Record<GuideScreenId, readonly GuideTourStep[]>> = {
    history: [
        {
            id: 'hist-new',
            titleKey: 'guide.tourHist1Title',
            descKey: 'guide.tourHist1Desc',
            selectors: ['#btn-hist-new']
        },
        {
            id: 'hist-search',
            titleKey: 'guide.tourHist2Title',
            descKey: 'guide.tourHist2Desc',
            selectors: ['#tp-hist-search', '.tp-hist-toolbar']
        },
        {
            id: 'hist-actions',
            titleKey: 'guide.tourHist3Title',
            descKey: 'guide.tourHist3Desc',
            selectors: ['.tp-hist-actions', '[data-timeline-id]', '[data-open-id]']
        }
    ],
    create: [
        {
            id: 'create-route',
            titleKey: 'guide.tourCreate1Title',
            descKey: 'guide.tourCreate1Desc',
            selectors: ['.tp-route-row', '[data-city-combo]']
        },
        {
            id: 'create-dates-guests',
            titleKey: 'guide.tourCreate2Title',
            descKey: 'guide.tourCreate2Desc',
            selectors: ['.tp-grid.tp-grid-5', '#tp-depart-display']
        },
        {
            id: 'create-submit',
            titleKey: 'guide.tourCreate3Title',
            descKey: 'guide.tourCreate3Desc',
            selectors: ['#btn-submit-trip', '.tp-form-footer']
        }
    ],
    flights: [
        {
            id: 'flight-legs',
            titleKey: 'guide.tourFlight1Title',
            descKey: 'guide.tourFlight1Desc',
            selectors: ['.tp-gf-leg-tabs']
        },
        {
            id: 'flight-filters',
            titleKey: 'guide.tourFlight2Title',
            descKey: 'guide.tourFlight2Desc',
            selectors: ['.tp-gflights .tp-cat-filters', '.tp-gflights .tp-step-search-bar']
        },
        {
            id: 'flight-select-next',
            titleKey: 'guide.tourFlight3Title',
            descKey: 'guide.tourFlight3Desc',
            selectors: ['[data-select-flight-id]', '.tp-ready-next-bar', '.tp-step-footer-cta']
        }
    ],
    hotels: [
        {
            id: 'hotel-filters',
            titleKey: 'guide.tourHotel1Title',
            descKey: 'guide.tourHotel1Desc',
            selectors: ['.tp-hotels-toolbar', '.tp-hotel-filters']
        },
        {
            id: 'hotel-list-map',
            titleKey: 'guide.tourHotel2Title',
            descKey: 'guide.tourHotel2Desc',
            selectors: ['.tp-hotels-split', '.tp-hotel-list', '#el-hotel-map']
        },
        {
            id: 'hotel-select-next',
            titleKey: 'guide.tourHotel3Title',
            descKey: 'guide.tourHotel3Desc',
            selectors: ['[data-select-hotel-id]', '.tp-step-footer-cta']
        }
    ],
    places: [
        {
            id: 'places-list-chips',
            titleKey: 'guide.tourPlace1Title',
            descKey: 'guide.tourPlace1Desc',
            selectors: ['#tp-place-list [data-place-row-id]', '#tp-place-list .tp-day-chips', '#tp-place-list']
        },
        {
            id: 'places-map-offline',
            titleKey: 'guide.tourPlace2Title',
            descKey: 'guide.tourPlace2Desc',
            selectors: ['#btn-map-offline-dl', '#btn-res-offline-pkg', '#el-trip-map']
        },
        {
            id: 'places-day-edit',
            titleKey: 'guide.tourPlace3Title',
            descKey: 'guide.tourPlace3Desc',
            selectors: ['#btn-map-optimize', '.tp-day-pills', '#btn-map-apply']
        }
    ],
    timeline: [
        {
            id: 'detail-day-pills',
            titleKey: 'guide.tourDetail1Title',
            descKey: 'guide.tourDetail1Desc',
            selectors: ['.tp-tl-readonly-wrap .tp-day-pills', '[data-day-filter]']
        },
        {
            id: 'detail-timeline',
            titleKey: 'guide.tourDetail2Title',
            descKey: 'guide.tourDetail2Desc',
            selectors: ['.tp-tl-readonly-wrap .tp-day-card', '.tp-day-card', '.tp-tl-readonly-wrap']
        },
        {
            id: 'detail-budget-checklist',
            titleKey: 'guide.tourDetail3Title',
            descKey: 'guide.tourDetail3Desc',
            selectors: ['.tp-budget-rail .tp-budget-detail-card', '.tp-budget-detail-card', '.tp-budget-rail', '#btn-toggle-budget-rail']
        }
    ]
};

export const GUIDE_TIPS: readonly GuideTipItem[] = [
    {
        id: 'data-saver',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
        titleKey: 'guide.tip1Title',
        descKey: 'guide.tip1Desc'
    },
    {
        id: 'group-split',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        titleKey: 'guide.tip2Title',
        descKey: 'guide.tip2Desc'
    },
    {
        id: 'auto-ripple',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
        titleKey: 'guide.tip3Title',
        descKey: 'guide.tip3Desc'
    },
    {
        id: 'save-export',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
        titleKey: 'guide.tip4Title',
        descKey: 'guide.tip4Desc'
    }
];

function isElementActuallyVisible(el: HTMLElement): boolean {
    if (el.hidden || el.closest('[hidden]')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
}

export function resolveVisibleTourTarget(selectors: readonly string[]): HTMLElement | null {
    if (typeof document === 'undefined' || typeof window === 'undefined') return null;
    for (const selector of selectors) {
        const targetElement = document.querySelector<HTMLElement>(selector);
        if (targetElement && isElementActuallyVisible(targetElement)) {
            return targetElement;
        }
    }
    return null;
}

export function getAvailableScreenTourSteps(screenId: GuideScreenId): readonly GuideTourStep[] {
    const allSteps = GUIDE_SCREEN_TOURS[screenId] || GUIDE_SCREEN_TOURS.history;
    const visibleSteps = allSteps.filter(step => resolveVisibleTourTarget(step.selectors) !== null);
    return visibleSteps.length > 0 ? visibleSteps : allSteps;
}
