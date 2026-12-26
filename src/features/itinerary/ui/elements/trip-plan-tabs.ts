import { morphElementFromHtml } from '../../../../common';
import { BaseElement, defineElement } from '../../../../core';
import type { BudgetSummaryElement } from './budget-summary';

interface TabLabelEntry {
    full: string;
    short?: string;
}

const WORKSPACE_TAB_KEYS = ['flights', 'hotels', 'food', 'play', 'map'] as const;
const WORKSPACE_TOOL_KEYS = ['sources'] as const;
const TIMELINE_TAB_KEYS = ['days', 'budget', 'sources'] as const;

function buildTabButtonHtml(key: string, extraCls: string): string {
    return `<button type="button" role="tab" id="tp-tab-${key}" class="tp-tab${extraCls}" aria-selected="false" aria-controls="tp-tabpanel" data-tab="${key}"><span class="tp-tab-lbl-full"></span><span class="tp-tab-lbl-short"></span></button>`;
}

export class TripPlanTabsElement extends BaseElement {
    static readonly observedAttributes = [
        'view-mode', 'active-tab', 'labels-json', 'nav-aria', 'scroll-next-aria',
        'budget-amount', 'budget-label', 'budget-open', 'budget-tooltip'
    ];

    private _lastWeatherHtml = '';
    private _lastCenteredTab = '';

    protected override onMount(): void {
        this.ensureStructure();
        this.syncDisplay();
        const scrollEl = this.querySelector<HTMLElement>('.tp-tabs');
        const trackEl = this.querySelector<HTMLElement>('.tp-tabs-left-track');
        this.listen(scrollEl, 'scroll', () => this.syncOverflow(), { passive: true });
        this.listen(trackEl, 'scroll', () => this.syncOverflow(), { passive: true });
        this.listen(window, 'resize', () => this.syncOverflow(), { passive: true });
        const nextBtn = this.querySelector<HTMLButtonElement>('.tp-tabs-scroll-hint');
        this.listen(nextBtn, 'click', () => {
            this.getScrollTarget()?.scrollBy({ left: 140, behavior: 'smooth' });
        });
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncDisplay();
    }

    private getScrollTarget(): HTMLElement | null {
        const trackEl = this.querySelector<HTMLElement>('.tp-tabs-left-track');
        if (trackEl && trackEl.scrollWidth > trackEl.clientWidth + 4) return trackEl;
        return this.querySelector<HTMLElement>('.tp-tabs');
    }

    private ensureStructure(): void {
        if (this.querySelector('.tp-tabs-scroll-wrap')) return;
        const isTimeline = this.getAttribute('view-mode') === 'timeline';
        const keys = isTimeline ? TIMELINE_TAB_KEYS : WORKSPACE_TAB_KEYS;
        const cls = isTimeline ? ' tp-tab-tl' : ' tp-tab-ws';
        morphElementFromHtml(this, `
        <div class="tp-tabs-scroll-wrap">
            <div class="tp-tabs">
                <div class="tp-tabs-left-track">
                    <div class="tp-tabs-group tp-tabs-group-main" role="tablist">
                        ${keys.map(key => buildTabButtonHtml(key, cls)).join('')}
                    </div>
                    <span class="tp-tabs-divider" aria-hidden="true"${isTimeline ? ' hidden' : ''}></span>
                    <div class="tp-tabs-tools" role="tablist"${isTimeline ? ' hidden' : ''}>
                        ${isTimeline ? '' : WORKSPACE_TOOL_KEYS.map(key => buildTabButtonHtml(key, ' is-tool tp-tab-ws')).join('')}
                    </div>
                </div>
                <div class="tp-tabs-right-cluster">
                    <div class="tp-inline-wx-slot" data-bind="inline-wx" hidden></div>
                    <budget-summary>
                        <button type="button" class="tp-budget-pill-toggle" id="btn-toggle-budget-rail" aria-expanded="true">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>
                            <span><span data-bind="budget-label"></span>: <strong class="tp-mono tp-tabular" data-bind="budget-amount"></strong></span>
                            <span class="tp-budget-pill-caret" aria-hidden="true">▾</span>
                        </button>
                    </budget-summary>
                </div>
            </div>
            <button type="button" class="tp-tabs-scroll-hint" id="btn-tabs-scroll-next">›</button>
        </div>`);
    }

    public syncOverflow(): void {
        const wrapEl = this.querySelector<HTMLElement>('.tp-tabs-scroll-wrap');
        const scrollEl = this.getScrollTarget();
        if (!wrapEl || !scrollEl) return;
        const hasMoreRight = scrollEl.scrollLeft + scrollEl.clientWidth < scrollEl.scrollWidth - 4;
        wrapEl.classList.toggle('has-overflow-right', hasMoreRight);
    }

    public centerActiveTab(isImmediate = false): void {
        const scrollEl = this.getScrollTarget();
        const activeBtn = this.querySelector<HTMLButtonElement>('button[data-tab].is-active:not([hidden])');
        if (!scrollEl || !activeBtn) return;
        if (scrollEl.scrollWidth <= scrollEl.clientWidth + 4) return;
        const isReduced = typeof window !== 'undefined'
            && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
        const scrollRect = scrollEl.getBoundingClientRect();
        const btnRect = activeBtn.getBoundingClientRect();
        const targetLeft = Math.max(
            0,
            Math.min(
                scrollEl.scrollWidth - scrollEl.clientWidth,
                scrollEl.scrollLeft + (btnRect.left - scrollRect.left) - (scrollEl.clientWidth - btnRect.width) / 2
            )
        );
        scrollEl.scrollTo({
            left: Math.round(targetLeft),
            behavior: isImmediate || isReduced ? 'auto' : 'smooth'
        });
    }

    public syncWeatherHtml(html: string): void {
        this.ensureStructure();
        const slotEl = this.querySelector<HTMLElement>('[data-bind="inline-wx"]');
        if (!slotEl) return;
        const hasContent = Boolean(html.trim());
        slotEl.hidden = !hasContent;
        if (!hasContent) return;
        if (this._lastWeatherHtml !== html) {
            this._lastWeatherHtml = html;
            morphElementFromHtml(slotEl, html);
            if (this.closest('[hidden]')) {
                const suffix = this.getAttribute('view-mode') === 'timeline' ? 'timeline' : 'planner';
                slotEl.querySelectorAll<HTMLElement>('[id]').forEach(el => {
                    if (!el.id || el.id.endsWith(`--bg-${suffix}`)) return;
                    el.dataset.pageCanonId = el.id;
                    el.id = `${el.id}--bg-${suffix}`;
                });
            }
        }
    }

    public syncDisplay(): void {
        this.ensureStructure();
        const viewMode = this.getAttribute('view-mode') || 'workspace';
        const isTimeline = viewMode === 'timeline';
        const activeTab = this.getAttribute('active-tab') || (isTimeline ? 'days' : 'flights');
        const navAria = this.getAttribute('nav-aria') || '';
        const scrollNextAria = this.getAttribute('scroll-next-aria') || '';

        const mainGroup = this.querySelector<HTMLElement>('.tp-tabs-group-main');
        const expectedKeys: readonly string[] = isTimeline ? TIMELINE_TAB_KEYS : WORKSPACE_TAB_KEYS;
        const currentKeys = Array.from(this.querySelectorAll<HTMLButtonElement>('.tp-tabs-group-main > button[data-tab]'))
            .map(b => b.dataset.tab || '');
        if (mainGroup && currentKeys.join(',') !== expectedKeys.join(',')) {
            const cls = isTimeline ? ' tp-tab-tl' : ' tp-tab-ws';
            morphElementFromHtml(mainGroup, expectedKeys.map(key => buildTabButtonHtml(key, cls)).join(''));
        }

        const dividerEl = this.querySelector<HTMLElement>('.tp-tabs-divider');
        if (dividerEl) dividerEl.hidden = isTimeline;
        const toolsGroup = this.querySelector<HTMLElement>('.tp-tabs-tools');
        if (toolsGroup) {
            toolsGroup.hidden = isTimeline;
            const expectedToolKeys: readonly string[] = isTimeline ? [] : WORKSPACE_TOOL_KEYS;
            const curToolKeys = Array.from(toolsGroup.querySelectorAll<HTMLButtonElement>(':scope > button[data-tab]'))
                .map(b => b.dataset.tab || '');
            if (curToolKeys.join(',') !== expectedToolKeys.join(',')) {
                morphElementFromHtml(toolsGroup, expectedToolKeys.map(key => buildTabButtonHtml(key, ' is-tool tp-tab-ws')).join(''));
            }
        }

        const tabsContainer = this.querySelector<HTMLElement>('.tp-tabs');
        tabsContainer?.classList.toggle('has-inline-wx', isTimeline);

        this.querySelectorAll<HTMLElement>('[role="tablist"]').forEach(list => {
            if (navAria) this.toggleAttr(list, 'aria-label', true, navAria);
        });
        const nextBtn = this.querySelector<HTMLButtonElement>('.tp-tabs-scroll-hint');
        if (nextBtn && scrollNextAria) this.toggleAttr(nextBtn, 'aria-label', true, scrollNextAria);

        const wxSlot = this.querySelector<HTMLElement>('[data-bind="inline-wx"]');
        if (wxSlot) wxSlot.hidden = !this._lastWeatherHtml;

        let labels: Record<string, TabLabelEntry> = {};
        try {
            const raw = this.getAttribute('labels-json');
            if (raw) labels = JSON.parse(raw) as Record<string, TabLabelEntry>;
        } catch { /* ignore malformed labels json */ }

        this.querySelectorAll<HTMLButtonElement>('button[data-tab]').forEach(btn => {
            const key = btn.dataset.tab || '';
            const isActive = key === activeTab;
            btn.classList.toggle('is-active', isActive);
            this.toggleAttr(btn, 'aria-selected', true, isActive ? 'true' : 'false');

            const lbl = labels[key];
            if (lbl) {
                const fullEl = btn.querySelector<HTMLElement>('.tp-tab-lbl-full');
                const shortEl = btn.querySelector<HTMLElement>('.tp-tab-lbl-short');
                if (fullEl) this.patchText(fullEl, lbl.full);
                if (shortEl) {
                    const hasShort = Boolean(lbl.short);
                    shortEl.hidden = !hasShort;
                    if (hasShort && lbl.short) this.patchText(shortEl, lbl.short);
                    if (fullEl) fullEl.classList.toggle('tp-tab-lbl-solo', !hasShort);
                }
            }
        });

        const budgetEl = this.querySelector<BudgetSummaryElement>('budget-summary');
        if (budgetEl) {
            budgetEl.hidden = activeTab === 'budget';
            budgetEl.setAttribute('amount', this.getAttribute('budget-amount') || '');
            budgetEl.setAttribute('label', this.getAttribute('budget-label') || '');
            budgetEl.setAttribute('is-open', this.getAttribute('budget-open') || 'true');
            budgetEl.setAttribute('tooltip', this.getAttribute('budget-tooltip') || '');
            if (typeof budgetEl.syncDisplay === 'function') budgetEl.syncDisplay();
        }

        const tabKeyStamp = `${viewMode}:${activeTab}`;
        const hasTabChanged = this._lastCenteredTab !== tabKeyStamp;
        const isFirstCenter = !this._lastCenteredTab;
        this._lastCenteredTab = tabKeyStamp;
        requestAnimationFrame(() => {
            this.syncOverflow();
            if (hasTabChanged) this.centerActiveTab(isFirstCenter);
        });
    }
}

export function registerTripPlanTabs(): void {
    defineElement('trip-plan-tabs', TripPlanTabsElement);
}
