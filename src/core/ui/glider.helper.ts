interface GliderRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

const _lastRects = new Map<string, GliderRect>();

const GLIDER_TARGETS: Array<{ selector: string; key: string; variant: string }> = [
    { selector: '.tp-nav', key: 'main-nav', variant: 'is-nav' },
    { selector: '.tp-price-mode-toggle', key: 'price-mode', variant: 'is-price' },
    { selector: '.tp-stay-subtabs', key: 'stay-subtabs', variant: 'is-subtab' },
    { selector: '.tp-tabs-group', key: 'tabs-main', variant: 'is-tab' },
    { selector: '.tp-tabs-tools', key: 'tabs-tools', variant: 'is-tab' }
];

function applyRect(pill: HTMLElement, rect: GliderRect, instant: boolean): void {
    if (instant) {
        pill.style.transition = 'none';
    } else {
        pill.style.transition = '';
    }
    pill.style.width = `${Math.max(0, rect.width)}px`;
    pill.style.height = `${Math.max(0, rect.height)}px`;
    pill.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
    pill.style.opacity = rect.width > 0 && rect.height > 0 ? '1' : '0';
}

export function syncGliders(root: ParentNode = document): void {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    for (const cfg of GLIDER_TARGETS) {
        const containers = root.querySelectorAll<HTMLElement>(cfg.selector);
        containers.forEach((box, idx) => {
            const key = `${cfg.key}-${idx}`;
            box.classList.add('tp-glider-track');
            let pill = box.querySelector<HTMLElement>(':scope > .tp-glider-pill');
            if (!pill) {
                pill = document.createElement('span');
                pill.className = `tp-glider-pill ${cfg.variant}`;
                pill.setAttribute('aria-hidden', 'true');
                box.insertBefore(pill, box.firstChild);
            }
            const active = box.querySelector<HTMLElement>('.is-active');
            if (!active) {
                pill.style.opacity = '0';
                _lastRects.delete(key);
                return;
            }
            const nextRect: GliderRect = {
                left: active.offsetLeft,
                top: active.offsetTop,
                width: active.offsetWidth,
                height: active.offsetHeight
            };
            if (nextRect.width === 0 || nextRect.height === 0) {
                pill.style.opacity = '0';
                return;
            }
            const prevRect = _lastRects.get(key);
            const moved = prevRect && (
                Math.abs(prevRect.left - nextRect.left) > 1
                || Math.abs(prevRect.top - nextRect.top) > 1
                || Math.abs(prevRect.width - nextRect.width) > 1
            );
            if (!reduced && moved && prevRect) {
                applyRect(pill, prevRect, true);
                void pill.offsetWidth;
                applyRect(pill, nextRect, false);
            } else {
                applyRect(pill, nextRect, true);
            }
            _lastRects.set(key, nextRect);
        });
    }
}
