const GUIDE_STYLE_ID = 'tp-guide-styles';

const GUIDE_CSS = `
.tp-guide-root { position: fixed; inset: 0; z-index: 2200; pointer-events: auto; }
.tp-guide-backdrop {
    position: fixed; inset: 0;
    background: rgba(15, 23, 42, 0.54);
    transition: opacity 180ms var(--ease-ios);
}
.tp-guide-root.has-spotlight .tp-guide-backdrop { background: transparent; }
.tp-guide-spotlight {
    position: fixed; z-index: 2201; pointer-events: auto; cursor: pointer; touch-action: manipulation;
    border-radius: var(--radius-md);
    box-shadow: 0 0 0 3px var(--brand-500), 0 0 0 6px rgba(255, 255, 255, 0.85), 0 0 0 9999px rgba(15, 23, 42, 0.62);
    transition: top 120ms var(--ease-ios), left 120ms var(--ease-ios), width 120ms var(--ease-ios), height 120ms var(--ease-ios);
}
.tp-guide-spotlight:focus-visible { outline: 2px solid var(--brand-500); outline-offset: 4px; }
.tp-guide-card {
    position: fixed; z-index: 2202;
    width: min(560px, calc(100vw - 24px));
    max-height: min(85vh, 680px);
    max-height: min(85dvh, 680px);
    overflow: hidden;
    overflow-x: hidden;
    border-radius: var(--radius-lg);
    border: 1px solid var(--surface-200);
    background: var(--card-bg);
    color: var(--surface-900);
    box-shadow: 0 24px 64px rgba(15, 23, 42, 0.28);
    display: flex; flex-direction: column;
    transition: top 220ms var(--ease-ios), left 220ms var(--ease-ios);
}
.tp-guide-card.is-tour { width: min(440px, calc(100vw - 24px)); }
.tp-guide-sticky-top {
    flex-shrink: 0;
    padding: 14px 18px 10px;
    border-bottom: 1px solid var(--surface-200);
    display: flex; flex-direction: column; gap: 10px;
    background: var(--card-bg);
}
.tp-guide-handle { display: none; justify-content: center; padding-bottom: 2px; }
.tp-guide-handle span { width: 38px; height: 4px; border-radius: 9999px; background: var(--surface-300); }
.tp-guide-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.tp-guide-title-wrap { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.tp-guide-badge {
    width: 24px; height: 24px; border-radius: var(--radius-full);
    background: var(--brand-600); color: var(--on-brand);
    font-size: 0.82rem; font-weight: 800;
    display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.tp-guide-title { margin: 0; font-size: 1rem; font-weight: 700; color: var(--surface-900); }
.tp-guide-close {
    min-width: 40px; min-height: 40px; width: 40px; height: 40px;
    padding: 0; font-size: 1.25rem; line-height: 1; flex-shrink: 0;
}
.tp-guide-tabs {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px;
    padding: 4px; border-radius: var(--radius-md);
    background: var(--surface-100); border: 1px solid var(--surface-200);
}
.tp-guide-tab {
    min-height: 36px; padding: 4px 6px;
    border: 1px solid transparent; border-radius: var(--radius-sm);
    background: transparent; color: var(--surface-600);
    font-family: var(--font-sans); font-size: 0.8rem; font-weight: 600; line-height: 1.2;
    cursor: pointer; text-align: center;
    transition: background-color 140ms ease, color 140ms ease;
}
.tp-guide-tab:hover { color: var(--surface-900); }
.tp-guide-tab:focus-visible, .tp-guide-dot:focus-visible, .tp-guide-screen-pill:focus-visible {
    outline: 2px solid transparent; outline-offset: 2px; box-shadow: var(--focus-ring);
}
.tp-guide-tab.is-active {
    background: var(--card-bg); border-color: var(--surface-200);
    color: var(--brand-700); box-shadow: var(--shadow-card);
}
.tp-guide-scroll {
    flex: 1 1 auto; min-height: 0;
    overflow-y: auto; overflow-x: hidden;
    overscroll-behavior: contain;
    touch-action: pan-y;
    -webkit-overflow-scrolling: touch;
    padding: 14px 18px;
}
.tp-guide-footer {
    flex-shrink: 0;
    display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
    padding: 12px 18px 14px;
    border-top: 1px solid var(--surface-200);
    background: var(--card-bg);
}
.tp-guide-footer.is-end { justify-content: flex-end; }
.tp-guide-screen-strip {
    display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
    padding-bottom: 10px; margin-bottom: 12px;
    border-bottom: 1px solid var(--surface-200);
}
.tp-guide-screen-pill {
    display: inline-flex; align-items: center; gap: 5px;
    min-height: 34px; padding: 0 10px;
    border-radius: var(--radius-full); border: 1px solid var(--surface-200);
    background: var(--surface-100); color: var(--surface-700);
    font-family: var(--font-sans); font-size: 0.78rem; font-weight: 600; cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.tp-guide-screen-pill:hover { border-color: var(--brand-500); color: var(--surface-900); }
.tp-guide-screen-pill.is-active { background: var(--brand-600); border-color: var(--brand-600); color: var(--on-brand); }
.tp-guide-current-tag {
    font-size: 0.68rem; font-weight: 700; padding: 1px 6px; border-radius: var(--radius-full);
    background: var(--brand-soft); color: var(--brand-700);
}
.tp-guide-screen-pill.is-active .tp-guide-current-tag { background: rgba(255, 255, 255, 0.22); color: var(--on-brand); }
.tp-guide-screen-detail { display: flex; flex-direction: column; gap: 10px; }
.tp-guide-screen-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tp-guide-section {
    padding: 11px 12px; border-radius: var(--radius-md);
    background: var(--surface-100); border: 1px solid var(--surface-200);
}
.tp-guide-section.is-tip {
    background: var(--brand-soft); border-color: color-mix(in oklch, var(--brand-500) 32%, var(--surface-200));
}
.tp-guide-sec-label {
    display: block; margin-bottom: 4px; font-size: 0.74rem; font-weight: 800;
    letter-spacing: 0.03em; text-transform: uppercase; color: var(--brand-700);
}
.tp-guide-sec-text { margin: 0; font-size: 0.89rem; line-height: 1.52; color: var(--surface-800, var(--surface-900)); overflow-wrap: anywhere; }
.tp-guide-action-list {
    margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px;
    font-size: 0.89rem; line-height: 1.5; color: var(--surface-800, var(--surface-900));
}
.tp-guide-progress-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.tp-guide-step-pill {
    font-size: 0.75rem; font-weight: 700; padding: 2px 8px;
    border-radius: var(--radius-full); background: var(--brand-soft); color: var(--brand-700);
}
.tp-guide-dots { display: inline-flex; align-items: center; gap: 6px; }
.tp-guide-dot {
    width: 10px; height: 10px; padding: 0; border: none;
    border-radius: var(--radius-full); background: var(--surface-300); cursor: pointer;
    transition: transform 140ms ease, background-color 140ms ease;
}
.tp-guide-dot.is-done { background: var(--brand-500); }
.tp-guide-dot.is-active { background: var(--brand-600); transform: scale(1.25); }
.tp-guide-bar { height: 4px; border-radius: var(--radius-full); background: var(--surface-200); overflow: hidden; margin-bottom: 12px; }
.tp-guide-bar-fill { display: block; height: 100%; border-radius: var(--radius-full); background: var(--brand-600); transition: width 220ms var(--ease-ios); }
.tp-guide-step-title { margin: 0; font-size: 0.98rem; font-weight: 700; color: var(--surface-900); line-height: 1.35; }
.tp-guide-step-desc { margin: 8px 0 10px; font-size: 0.91rem; line-height: 1.55; color: var(--surface-700); }
.tp-guide-step-hint {
    margin: 0; padding: 10px 12px; border-radius: var(--radius-sm);
    background: var(--surface-100); border: 1px solid var(--surface-200);
    font-size: 0.85rem; line-height: 1.48; color: var(--surface-600);
}
.tp-guide-nav-group { display: inline-flex; align-items: center; gap: 8px; }
.tp-guide-tips-list { display: flex; flex-direction: column; gap: 10px; }
.tp-guide-tip-card {
    display: flex; align-items: flex-start; gap: 10px;
    padding: 11px 12px; border-radius: var(--radius-md);
    border: 1px solid var(--surface-200); background: var(--surface-100);
}
.tp-guide-tip-ico {
    width: 34px; height: 34px; border-radius: var(--radius-sm);
    background: var(--brand-soft); color: var(--brand-700);
    display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.tp-guide-tip-copy { min-width: 0; }
.tp-guide-tip-title { margin: 0 0 3px; font-size: 0.9rem; font-weight: 700; color: var(--surface-900); }
.tp-guide-tip-desc { margin: 0; font-size: 0.86rem; line-height: 1.5; color: var(--surface-600); }
body[data-color-scheme="dark"] .tp-guide-card,
body[data-color-scheme="dark"] .tp-guide-sticky-top,
body[data-color-scheme="dark"] .tp-guide-footer { background: #171e26; border-color: rgba(255, 255, 255, 0.14); }
body[data-color-scheme="dark"] .tp-guide-card { box-shadow: 0 24px 64px rgba(0, 0, 0, 0.62); }
body[data-color-scheme="dark"] .tp-guide-tabs,
body[data-color-scheme="dark"] .tp-guide-screen-pill:not(.is-active),
body[data-color-scheme="dark"] .tp-guide-section:not(.is-tip),
body[data-color-scheme="dark"] .tp-guide-step-hint,
body[data-color-scheme="dark"] .tp-guide-tip-card { background: #1e2730; border-color: rgba(255, 255, 255, 0.1); }
body[data-color-scheme="dark"] .tp-guide-section.is-tip { background: #13233b; border-color: rgba(147, 197, 253, 0.25); }
body[data-color-scheme="dark"] .tp-guide-tab.is-active { background: #273341; border-color: rgba(255, 255, 255, 0.14); color: #93c5fd; }
@media (max-width: 768px) {
    .tp-guide-card, .tp-guide-card.is-tour {
        left: 0 !important; right: 0; bottom: 0; top: auto !important;
        width: 100%; max-width: 100vw;
        max-height: 85vh; max-height: 85dvh;
        border-radius: 18px 18px 0 0; border-bottom: none;
    }
    .tp-guide-card.is-tour { max-height: 42vh; max-height: 42dvh; }
    .tp-guide-card.is-tour .tp-guide-sticky-top { padding: 6px 14px 8px; gap: 6px; }
    .tp-guide-card.is-tour .tp-guide-scroll { padding: 10px 14px; }
    .tp-guide-card.is-tour .tp-guide-footer { padding: 8px 14px calc(12px + env(safe-area-inset-bottom, 0px)); }
    .tp-guide-card.is-tour .tp-guide-step-desc { margin: 5px 0 0; font-size: 0.875rem; line-height: 1.45; }
    .tp-guide-card.is-tour.is-mobile-top {
        top: 0 !important; bottom: auto !important;
        max-height: 42vh;
        max-height: 42dvh;
        border-radius: 0 0 18px 18px;
        border-top: none; border-bottom: 1px solid var(--surface-200);
    }
    .tp-guide-card.is-tour.is-mobile-top .tp-guide-handle { display: none; }
    .tp-guide-card.is-tour.is-mobile-top .tp-guide-sticky-top {
        padding-top: calc(10px + env(safe-area-inset-top, 0px));
    }
    .tp-guide-card.is-tour.is-mobile-top .tp-guide-footer {
        padding-bottom: 12px;
    }
    .tp-guide-handle { display: flex; }
    .tp-guide-sticky-top { padding: 8px 14px 10px; gap: 8px; }
    .tp-guide-scroll { padding: 12px 14px; }
    .tp-guide-footer {
        padding: 10px 14px calc(16px + env(safe-area-inset-bottom, 0px));
        gap: 8px;
    }
    .tp-guide-act-btn { min-height: 42px; padding: 0 14px; font-size: 0.875rem; }
    .tp-guide-screen-strip { flex-wrap: nowrap; overflow-x: auto; touch-action: pan-x pan-y; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch; }
    .tp-guide-screen-pill { flex-shrink: 0; min-height: 40px; }
    .tp-guide-tab { font-size: 0.8125rem; padding: 5px 6px; min-height: 40px; }
    .tp-guide-sec-text, .tp-guide-action-list, .tp-guide-step-desc { font-size: 0.9375rem; }
}
`;

export function ensureGuideStyles(): void {
    if (typeof document === 'undefined') return;
    if (document.getElementById(GUIDE_STYLE_ID)) return;
    const styleElement = document.createElement('style');
    styleElement.id = GUIDE_STYLE_ID;
    styleElement.textContent = GUIDE_CSS;
    document.head.appendChild(styleElement);
}
