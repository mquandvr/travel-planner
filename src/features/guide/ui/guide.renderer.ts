import { renderCloseButton } from '../../../common';
import { escapeHtml, t } from '../../../core';
import { GUIDE_SCREENS, getGuideScreenIndex, type GuideScreenId } from './guide.screens';
import { GUIDE_TIPS, type GuideTab, type GuideTourStep } from './guide.steps';

interface GuideRenderParts {
    readonly bodyHtml: string;
    readonly footerHtml: string;
}

function renderScreensParts(selectedScreen: GuideScreenId, detectedScreen: GuideScreenId): GuideRenderParts {
    const idx = getGuideScreenIndex(selectedScreen);
    const screen = GUIDE_SCREENS[idx];
    const isFirst = idx === 0;
    const isLast = idx === GUIDE_SCREENS.length - 1;

    const pills = GUIDE_SCREENS.map(item => {
        const isActive = item.id === screen.id;
        const isCurrent = item.id === detectedScreen;
        return `
            <button type="button" role="tab"
                class="tp-guide-screen-pill${isActive ? ' is-active' : ''}${isCurrent ? ' is-current' : ''}"
                data-guide-screen="${item.id}"
                aria-selected="${isActive ? 'true' : 'false'}">
                <span>${escapeHtml(t(item.shortKey))}</span>
                ${isCurrent ? `<span class="tp-guide-current-tag">${escapeHtml(t('guide.currentBadge'))}</span>` : ''}
            </button>
        `;
    }).join('');

    const actionsHtml = screen.actionKeys
        .map(key => `<li>${escapeHtml(t(key))}</li>`)
        .join('');

    const bodyHtml = `
        <div class="tp-guide-screen-strip" role="tablist" aria-label="${escapeHtml(t('guide.tabScreens'))}">${pills}</div>
        <section class="tp-guide-screen-detail" aria-live="polite">
            <div class="tp-guide-screen-head">
                <span class="tp-guide-step-pill tp-mono">${idx + 1}/${GUIDE_SCREENS.length}</span>
                <h4 class="tp-guide-step-title">${escapeHtml(t(screen.titleKey))}</h4>
            </div>
            <div class="tp-guide-section">
                <span class="tp-guide-sec-label">${escapeHtml(t('guide.secPurpose'))}</span>
                <p class="tp-guide-sec-text">${escapeHtml(t(screen.purposeKey))}</p>
            </div>
            <div class="tp-guide-section">
                <span class="tp-guide-sec-label">${escapeHtml(t('guide.secActions'))}</span>
                <ul class="tp-guide-action-list">${actionsHtml}</ul>
            </div>
            <div class="tp-guide-section is-tip">
                <span class="tp-guide-sec-label">${escapeHtml(t('guide.secTips'))}</span>
                <p class="tp-guide-sec-text">${escapeHtml(t(screen.tipKey))}</p>
            </div>
        </section>
    `;

    const footerHtml = `
        <div class="tp-guide-nav-group">
            <button type="button" class="btn btn-sm tp-guide-act-btn" data-guide-act="prev-screen"${isFirst ? ' disabled' : ''}>${escapeHtml(t('guide.prevScreen'))}</button>
            <button type="button" class="btn btn-sm tp-guide-act-btn" data-guide-act="next-screen"${isLast ? ' disabled' : ''}>${escapeHtml(t('guide.nextScreen'))}</button>
        </div>
        <button type="button" class="btn btn-sm btn-accent tp-guide-act-btn" data-guide-act="close">${escapeHtml(t('guide.finish'))}</button>
    `;

    return { bodyHtml, footerHtml };
}

function renderTourParts(
    steps: readonly GuideTourStep[],
    stepIndex: number,
    detectedScreen: GuideScreenId
): GuideRenderParts {
    const total = Math.max(1, steps.length);
    const clamped = Math.max(0, Math.min(total - 1, stepIndex));
    const step = steps[clamped];
    const screenSpec = GUIDE_SCREENS[getGuideScreenIndex(detectedScreen)];
    const progressPct = Math.round(((clamped + 1) / total) * 100);
    const isFirst = clamped === 0;
    const isLast = clamped === total - 1;
    const cleanScreenName = t(screenSpec.shortKey).replace(/^\d+\.\s*/, '');
    const tourBadge = `${t('guide.tourPrefix')}: ${cleanScreenName} • ${t('guide.stepLabel')} ${clamped + 1}/${total}`;

    const dots = steps.map((item, idx) => {
        const isActive = idx === clamped;
        const isDone = idx < clamped;
        return `<button type="button" class="tp-guide-dot${isActive ? ' is-active' : ''}${isDone ? ' is-done' : ''}" data-guide-jump="${idx}" aria-label="${escapeHtml(t('guide.stepLabel'))} ${idx + 1}/${total}: ${escapeHtml(t(item.titleKey))}" aria-current="${isActive ? 'step' : 'false'}"></button>`;
    }).join('');

    const bodyHtml = `
        <div class="tp-guide-tour-body">
            <div class="tp-guide-progress-row">
                <span class="tp-guide-step-pill tp-mono">${escapeHtml(tourBadge)}</span>
                <div class="tp-guide-dots" role="group" aria-label="${escapeHtml(t('guide.tabTour'))}">${dots}</div>
            </div>
            <div class="tp-guide-bar" aria-hidden="true">
                <span class="tp-guide-bar-fill" style="width:${progressPct}%"></span>
            </div>
            <h4 class="tp-guide-step-title">${escapeHtml(t(step.titleKey))}</h4>
            <p class="tp-guide-step-desc">${escapeHtml(t(step.descKey))}</p>
        </div>
    `;

    const footerHtml = `
        <button type="button" class="btn btn-sm tp-guide-act-btn tp-guide-skip" data-guide-act="close">${escapeHtml(t('guide.skip'))}</button>
        <div class="tp-guide-nav-group">
            <button type="button" class="btn btn-sm tp-guide-act-btn" data-guide-act="prev"${isFirst ? ' disabled' : ''}>${escapeHtml(t('guide.prev'))}</button>
            <button type="button" class="btn btn-sm btn-accent tp-guide-act-btn" data-guide-act="${isLast ? 'close' : 'next'}">${escapeHtml(t(isLast ? 'guide.finish' : 'guide.next'))}</button>
        </div>
    `;

    return { bodyHtml, footerHtml };
}

function renderTipsParts(): GuideRenderParts {
    const cards = GUIDE_TIPS.map(tip => `
        <article class="tp-guide-tip-card">
            <span class="tp-guide-tip-ico" aria-hidden="true">${tip.icon}</span>
            <div class="tp-guide-tip-copy">
                <h4 class="tp-guide-tip-title">${escapeHtml(t(tip.titleKey))}</h4>
                <p class="tp-guide-tip-desc">${escapeHtml(t(tip.descKey))}</p>
            </div>
        </article>
    `).join('');

    return {
        bodyHtml: `<div class="tp-guide-tips-list">${cards}</div>`,
        footerHtml: `<button type="button" class="btn btn-sm btn-accent tp-guide-act-btn" data-guide-act="close">${escapeHtml(t('guide.finish'))}</button>`
    };
}

export function renderGuideCardHtml(
    tab: GuideTab,
    tourSteps: readonly GuideTourStep[],
    stepIndex: number,
    selectedScreen: GuideScreenId,
    detectedScreen: GuideScreenId
): string {
    const parts = tab === 'screens'
        ? renderScreensParts(selectedScreen, detectedScreen)
        : (tab === 'tour' ? renderTourParts(tourSteps, stepIndex, detectedScreen) : renderTipsParts());

    return `
        <div class="tp-guide-sticky-top">
            <div class="tp-guide-handle" aria-hidden="true"><span></span></div>
            <header class="tp-guide-head">
                <div class="tp-guide-title-wrap">
                    <span class="tp-guide-badge" aria-hidden="true">?</span>
                    <h3 id="tp-guide-title" class="tp-guide-title">${escapeHtml(t('guide.title'))}</h3>
                </div>
                ${renderCloseButton({ ariaLabel: t('guide.closeAria'), className: 'tp-guide-close', dataAttrs: { 'data-guide-act': 'close' } })}
            </header>
            <div class="tp-guide-tabs" role="tablist" aria-label="${escapeHtml(t('guide.title'))}">
                <button type="button" role="tab" class="tp-guide-tab${tab === 'screens' ? ' is-active' : ''}" data-guide-tab="screens" aria-selected="${tab === 'screens' ? 'true' : 'false'}">${escapeHtml(t('guide.tabScreens'))}</button>
                <button type="button" role="tab" class="tp-guide-tab${tab === 'tour' ? ' is-active' : ''}" data-guide-tab="tour" aria-selected="${tab === 'tour' ? 'true' : 'false'}">${escapeHtml(t('guide.tabTour'))}</button>
                <button type="button" role="tab" class="tp-guide-tab${tab === 'tips' ? ' is-active' : ''}" data-guide-tab="tips" aria-selected="${tab === 'tips' ? 'true' : 'false'}">${escapeHtml(t('guide.tabTips'))}</button>
            </div>
        </div>
        <div class="tp-guide-scroll" role="tabpanel">${parts.bodyHtml}</div>
        <footer class="tp-guide-footer${tab === 'tips' ? ' is-end' : ''}">${parts.footerHtml}</footer>
    `;
}
