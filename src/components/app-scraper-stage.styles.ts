export const SCRAPER_SHEET = new CSSStyleSheet();
SCRAPER_SHEET.replaceSync(`
:host {
    display: block;
}
.card {
    background: var(--card-bg, #ffffff);
    border: 1px solid var(--surface-200, #e5e7eb);
    border-radius: var(--radius-lg, 1rem);
    padding: clamp(1rem, 3vw, 1.75rem);
    box-shadow: var(--shadow-card, 0 8px 24px rgba(0, 0, 0, 0.06));
    display: flex;
    flex-direction: column;
    gap: 1rem;
}
.head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
}
.eyebrow {
    display: inline-block;
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--brand-600, #0f5f58);
    margin-bottom: 0.2rem;
}
h2 {
    margin: 0;
    font-size: clamp(1.1rem, 2.2vw, 1.35rem);
    color: var(--surface-900, #181816);
}
.route {
    margin: 0.25rem 0 0;
    font-size: 0.85rem;
    color: var(--surface-600, #57534e);
}
.grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11.5rem, 1fr));
    gap: 0.625rem;
}
.item {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.7rem 0.85rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--surface-200, #e5e7eb);
    background: var(--surface-100, #f4f1ea);
    color: var(--surface-900, #181816);
    font-size: 0.84rem;
}
.item.is-running {
    border-color: var(--brand-500, #147a71);
    background: var(--brand-soft, #e6f3f1);
}
.item.is-done {
    border-color: var(--brand-600, #0f5f58);
}
.item.is-error {
    border-color: var(--danger, #c62828);
}
.dot {
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 999px;
    background: var(--surface-300, #d1d5db);
    flex-shrink: 0;
}
.item.is-running .dot {
    background: var(--brand-600, #0f5f58);
    animation: pulse 1.1s ease-in-out infinite;
}
.item.is-done .dot {
    background: var(--brand-600, #0f5f58);
}
.item.is-error .dot {
    background: var(--danger, #c62828);
}
.meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.meta strong {
    font-size: 0.84rem;
    line-height: 1.3;
}
.meta small {
    font-size: 0.74rem;
    color: var(--surface-600, #57534e);
}
.foot {
    display: flex;
    justify-content: flex-end;
}
.btn-cancel {
    min-height: 2.25rem;
    padding: 0.35rem 0.9rem;
    border-radius: var(--radius-sm, 0.5rem);
    border: 1px solid var(--surface-300, #d1d5db);
    background: var(--card-bg, #ffffff);
    color: var(--surface-900, #181816);
    font-family: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
}
.btn-cancel:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow: var(--focus-ring);
}
@keyframes pulse {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.35); opacity: 0.45; }
}
@media (prefers-reduced-motion: reduce) {
    .item.is-running .dot { animation: none; }
}
.card.is-compact {
    padding: 0.75rem 1rem;
    gap: 0.65rem;
    border-radius: var(--radius-md, 0.75rem);
}
.card.is-compact .head {
    align-items: center;
}
.card.is-compact h2 {
    font-size: 0.96rem;
}
.card.is-compact .grid {
    grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
    gap: 0.5rem;
}
.card.is-compact .item {
    padding: 0.5rem 0.7rem;
    font-size: 0.78rem;
}
`);
