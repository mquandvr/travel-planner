export const BOTTOM_SHEET_CSS = new CSSStyleSheet();
BOTTOM_SHEET_CSS.replaceSync(`
dialog {
    margin: auto auto 0;
    width: min(34rem, 100vw);
    max-width: 100vw;
    max-height: 88vh;
    max-height: 88dvh;
    padding: 0;
    border: 1px solid var(--surface-300, #d6d0c4);
    border-radius: var(--radius-lg, 1rem) var(--radius-lg, 1rem) 0 0;
    background: var(--card-bg, #fcfbf8);
    color: var(--surface-900, #181816);
    box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.25);
    font-family: var(--font-sans, system-ui, sans-serif);
    overscroll-behavior: contain;
    touch-action: pan-y;
    overflow: hidden;
}
dialog[open] {
    display: flex;
    flex-direction: column;
    animation: sheet-spring-in 260ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
dialog[open]::backdrop {
    animation: sheet-backdrop-in 220ms ease-out both;
}
dialog.is-closing {
    pointer-events: none;
    animation: sheet-spring-out 180ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
dialog.is-closing::backdrop {
    animation: sheet-backdrop-out 180ms ease-in forwards;
}
@keyframes sheet-spring-in {
    from { opacity: 0; transform: scale(0.97) translateY(8px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
}
@keyframes sheet-spring-out {
    from { opacity: 1; transform: scale(1) translateY(0); }
    to { opacity: 0; transform: scale(0.97) translateY(8px); }
}
@keyframes sheet-backdrop-in {
    from { opacity: 0; }
    to { opacity: 1; }
}
@keyframes sheet-backdrop-out {
    from { opacity: 1; }
    to { opacity: 0; }
}
.btn-close-mobile { display: none; }
.btn-close-desktop { display: inline-flex; align-items: center; justify-content: center; }
@media (min-width: 921px) {
    dialog {
        margin: auto;
        width: min(33rem, calc(100vw - 2rem));
        max-height: 85vh;
        border-radius: var(--radius-lg, 1rem);
        box-shadow: 0 20px 56px rgba(15, 23, 42, 0.28);
    }
    .handle-wrap {
        display: none;
    }
}
dialog::backdrop {
    background: rgba(12, 16, 15, 0.56);
    backdrop-filter: blur(4px);
}
.handle-wrap {
    display: flex;
    justify-content: center;
    padding: 0.6rem 0 0.2rem;
    cursor: grab;
    touch-action: none;
    flex-shrink: 0;
}
.handle {
    width: 2.75rem;
    height: 0.28rem;
    border-radius: 9999px;
    background: var(--surface-300, #d6d0c4);
}
.head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.6rem 1.125rem 0.75rem;
    border-bottom: 1px solid var(--surface-200, #e5e1d8);
    flex-shrink: 0;
}
.head h3 {
    margin: 0;
    font-size: 1rem;
    font-family: var(--font-serif, serif);
}
.body {
    padding: 0.9rem 1.125rem calc(1.25rem + env(safe-area-inset-bottom, 0px));
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    overflow-y: auto;
    flex: 1 1 auto;
    min-height: 0;
}
.trip-tools-card,
.net-card {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.75rem 0.85rem;
    border-radius: var(--radius-md, 0.75rem);
    border: 1px solid var(--surface-200, #e5e1d8);
    background: var(--surface-100, #f5f3ee);
}
.trip-tools-head,
.net-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
}
.trip-tools-title,
.net-title-wrap {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.86rem;
    font-weight: 700;
    color: var(--surface-900, #181816);
}
.trip-route-pill {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    padding: 2px 8px;
    border-radius: 9999px;
    background: var(--brand-soft, #e6f4f1);
    color: var(--brand-700, #0f5f58);
    font-size: 0.72rem;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.trip-section-label {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--surface-500, #6b655c);
    margin-top: 0.15rem;
}
.trip-actions-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45rem;
}
.trip-actions-grid .btn {
    min-height: 2.35rem;
    padding: 0.35rem 0.65rem;
    font-size: 0.8rem;
    text-align: left;
    display: inline-flex;
    align-items: center;
    justify-content: flex-start;
    line-height: 1.25;
}
.net-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 22px;
    padding: 0 8px;
    border-radius: 9999px;
    font-size: 0.7rem;
    font-weight: 700;
    white-space: nowrap;
}
.net-pill.is-online {
    background: var(--brand-soft, #e6f4f1);
    color: var(--brand-700, #0f5f58);
}
.net-pill.is-offline {
    background: var(--accent-warm-soft, #fef3c7);
    color: var(--accent-warm, #b45309);
}
:host-context(body[data-color-scheme="dark"]) .net-pill.is-offline {
    background: rgba(248, 113, 113, 0.16);
    color: #fca5a5;
}
.net-desc {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.45;
    color: var(--surface-600, #4a453c);
}
.net-actions,
.row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
}
.field {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--surface-700, #45433e);
}
select, .btn {
    min-height: 2.5rem;
    padding: 0 0.75rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--surface-300, #d6d0c4);
    background: var(--white, #ffffff);
    color: var(--surface-900, #181816);
    font-family: inherit;
    font-size: 0.84rem;
    font-weight: 600;
    cursor: pointer;
}
.btn-accent {
    background: var(--brand-600, #0f5f58);
    border-color: var(--brand-600, #0f5f58);
    color: var(--on-brand, #ffffff);
}
    .btn-close { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; min-width: 32px; min-height: 32px; padding: 0; border-radius: 9999px; border: 1px solid transparent; background: transparent; color: var(--surface-600, #4a453c); cursor: pointer; flex-shrink: 0; transition: background-color 140ms ease, color 140ms ease, transform 120ms cubic-bezier(0.22, 1, 0.36, 1); }
    .btn-close:hover { background: var(--surface-200, #e5e1d8); color: var(--surface-900, #181816); }
    .btn-close:active { transform: scale(0.94); }
    .btn-close:focus-visible { outline: 2px solid transparent; outline-offset: 2px; box-shadow: var(--focus-ring); }
    :host-context(body[data-color-scheme="dark"]) .btn-close { color: #cbd5e1; }
    :host-context(body[data-color-scheme="dark"]) .btn-close:hover { background: rgba(255, 255, 255, 0.12); color: #f8fafc; }
    @media (pointer: coarse), (max-width: 900px) { .btn-close { width: 44px; height: 44px; min-width: 44px; min-height: 44px; } }
    .prefs-card { display: flex; flex-direction: column; gap: 0.55rem; padding: 0.75rem 0.85rem; border-radius: var(--radius-md, 0.75rem); border: 1px solid var(--surface-200, #e5e1d8); background: var(--surface-100, #f5f3ee); min-width: 0; }
    .chip-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.4rem; min-width: 0; max-width: 100%; }
    .chip-row.is-two-col { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .chip-row.is-quality-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .chip-btn { display: inline-flex; align-items: center; justify-content: center; width: 100%; min-width: 0; white-space: normal; text-align: center; line-height: 1.25; min-height: 44px; padding: 6px 8px; border-radius: var(--radius-sm, 0.5rem); border: 1px solid var(--surface-300, #d6d0c4); background: var(--white, #ffffff); color: var(--surface-900, #181816); font-family: inherit; font-size: 0.76rem; font-weight: 600; cursor: pointer; overflow-wrap: anywhere; transition: transform 120ms cubic-bezier(0.22, 1, 0.36, 1), background-color 120ms ease, border-color 120ms ease; }
    .chip-btn:active { transform: scale(0.97); }
    .chip-btn.is-active { background: var(--brand-600, #0f5f58); border-color: var(--brand-600, #0f5f58); color: var(--on-brand, #ffffff); }
    :host-context(body[data-color-scheme="dark"]) .chip-btn { background: var(--surface-200, #1e2926); border-color: var(--surface-300, #2e3d38); color: var(--surface-900, #f1f5f3); }
    :host-context(body[data-color-scheme="dark"]) .chip-btn.is-active { background: var(--brand-600, #14b8a6); border-color: var(--brand-600, #14b8a6); color: var(--on-brand, #042f2e); }
    .chip-btn:focus-visible { outline: 2px solid transparent; outline-offset: 2px; box-shadow: var(--focus-ring); }
select:focus-visible, .btn:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow: var(--focus-ring);
}
.btn {
    transition: transform 120ms cubic-bezier(0.22, 1, 0.36, 1), opacity 120ms ease, background-color 120ms ease, border-color 120ms ease;
}
.btn:active:not(:disabled) {
    transform: scale(0.97);
}
@media (max-width: 767px) {
    dialog, dialog[open], dialog.is-closing {
        position: fixed; inset: 0; margin: 0; width: 100%; max-width: 100vw;
        height: 100vh; height: 100dvh; max-height: 100vh; max-height: 100dvh;
        border: none; border-radius: 0; box-shadow: none; animation: none;
    }
    .handle-wrap { display: none; }
    .head { justify-content: flex-start; gap: 10px; padding: calc(0.65rem + env(safe-area-inset-top, 0px)) 0.9rem 0.65rem; }
    .head h3 { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .btn-close { order: -1; width: auto; min-width: 44px; height: 44px; min-height: 44px; padding: 0 12px 0 8px; border: 1px solid var(--surface-300, #d6d0c4); background: var(--surface-100, #f5f3ee); color: var(--surface-900, #181816); }
    :host-context(body[data-color-scheme="dark"]) .btn-close { background: #1e293b; border-color: #334155; color: #f8fafc; }
    .btn-close-mobile { display: inline-flex; align-items: center; gap: 4px; font-size: 0.85rem; font-weight: 700; white-space: nowrap; }
    .btn-close-desktop { display: none; }
    .body { overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 0.9rem 0.95rem calc(1.5rem + env(safe-area-inset-bottom, 0px)); }
}
@media (prefers-reduced-motion: reduce) {
    dialog[open],
    dialog[open]::backdrop,
    dialog.is-closing,
    dialog.is-closing::backdrop {
        animation: none !important;
    }
    .btn {
        transition: none !important;
    }
    .btn:active:not(:disabled) {
        transform: none !important;
    }
}
`);
