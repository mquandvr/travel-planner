export type GuideScreenId = 'history' | 'create' | 'flights' | 'hotels' | 'places' | 'timeline';

export interface GuideScreenSpec {
    readonly id: GuideScreenId;
    readonly shortKey: string;
    readonly titleKey: string;
    readonly purposeKey: string;
    readonly actionKeys: readonly [string, string, string];
    readonly tipKey: string;
}

export const GUIDE_SCREENS: readonly GuideScreenSpec[] = [
    {
        id: 'history',
        shortKey: 'guide.scr1Short',
        titleKey: 'guide.scr1Title',
        purposeKey: 'guide.scr1Purpose',
        actionKeys: ['guide.scr1Act1', 'guide.scr1Act2', 'guide.scr1Act3'],
        tipKey: 'guide.scr1Tip'
    },
    {
        id: 'create',
        shortKey: 'guide.scr2Short',
        titleKey: 'guide.scr2Title',
        purposeKey: 'guide.scr2Purpose',
        actionKeys: ['guide.scr2Act1', 'guide.scr2Act2', 'guide.scr2Act3'],
        tipKey: 'guide.scr2Tip'
    },
    {
        id: 'flights',
        shortKey: 'guide.scr3Short',
        titleKey: 'guide.scr3Title',
        purposeKey: 'guide.scr3Purpose',
        actionKeys: ['guide.scr3Act1', 'guide.scr3Act2', 'guide.scr3Act3'],
        tipKey: 'guide.scr3Tip'
    },
    {
        id: 'hotels',
        shortKey: 'guide.scr4Short',
        titleKey: 'guide.scr4Title',
        purposeKey: 'guide.scr4Purpose',
        actionKeys: ['guide.scr4Act1', 'guide.scr4Act2', 'guide.scr4Act3'],
        tipKey: 'guide.scr4Tip'
    },
    {
        id: 'places',
        shortKey: 'guide.scr5Short',
        titleKey: 'guide.scr5Title',
        purposeKey: 'guide.scr5Purpose',
        actionKeys: ['guide.scr5Act1', 'guide.scr5Act2', 'guide.scr5Act3'],
        tipKey: 'guide.scr5Tip'
    },
    {
        id: 'timeline',
        shortKey: 'guide.scr6Short',
        titleKey: 'guide.scr6Title',
        purposeKey: 'guide.scr6Purpose',
        actionKeys: ['guide.scr6Act1', 'guide.scr6Act2', 'guide.scr6Act3'],
        tipKey: 'guide.scr6Tip'
    }
];

export function detectCurrentGuideScreen(): GuideScreenId {
    if (typeof document === 'undefined') return 'history';

    const historyPageElement = document.getElementById('tp-page-history');
    if (historyPageElement && !historyPageElement.hidden) {
        return 'history';
    }

    const formStepElement = document.getElementById('tp-step-form');
    if (formStepElement && !formStepElement.hidden) {
        return 'create';
    }

    const timelinePageElement = document.getElementById('tp-page-itinerary');
    const timelineNavButton = document.getElementById('btn-nav-timeline');
    const itineraryEl = document.getElementById('el-itinerary');
    if (
        (timelinePageElement && !timelinePageElement.hidden)
        || timelineNavButton?.classList.contains('is-active')
        || itineraryEl?.querySelector('.tp-tl-readonly-wrap')
    ) {
        return 'timeline';
    }

    const activeTabBtn = itineraryEl?.querySelector<HTMLElement>('.tp-tab.is-active[data-tab]');
    const tabKey = activeTabBtn?.dataset.tab || '';
    if (tabKey === 'flights') return 'flights';
    if (tabKey === 'hotels') return 'hotels';
    if (tabKey === 'food' || tabKey === 'play' || tabKey === 'map' || tabKey === 'places') return 'places';
    if (tabKey === 'days' || tabKey === 'timeline' || tabKey === 'budget' || tabKey === 'sources' || tabKey === 'checklist') return 'timeline';

    return 'create';
}

export function getGuideScreenIndex(id: GuideScreenId): number {
    const idx = GUIDE_SCREENS.findIndex(item => item.id === id);
    return idx >= 0 ? idx : 0;
}
