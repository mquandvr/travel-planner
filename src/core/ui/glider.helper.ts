interface GliderRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

const _lastRects = new Map<string, GliderRect>();

const GLIDER_TARGETS: Array<{ selector: string; key: string; variant: string }> = [
    { selector: '.tp-price-mode-toggle', key: 'price-mode', variant: 'is-price' },
    { selector: '.tp-tabs.has-inline-wx .tp-tabs-group-main', key: 'tl-tabs', variant: 'is-tab' }
];

function applyRect(pill: HTMLElement, rect: GliderRect, isInstant: boolean): void {
    if (isInstant) {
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
    const isReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    for (const cfg of GLIDER_TARGETS) {
        const containers = root.querySelectorAll<HTMLElement>(cfg.selector);
        containers.forEach((box, idx) => {
            const key = `${cfg.key}-${idx}`;
            box.classList.add('tp-glider-track');
            let pillElement = box.querySelector<HTMLElement>(':scope > .tp-glider-pill');
            if (!pillElement) {
                pillElement = document.createElement('span');
                pillElement.className = `tp-glider-pill ${cfg.variant}`;
                pillElement.setAttribute('aria-hidden', 'true');
                box.insertBefore(pillElement, box.firstChild);
            }
            const activeOptionButton = box.querySelector<HTMLElement>('.is-active');
            if (!activeOptionButton) {
                pillElement.style.opacity = '0';
                _lastRects.delete(key);
                return;
            }
            const nextRect: GliderRect = {
                left: activeOptionButton.offsetLeft,
                top: activeOptionButton.offsetTop,
                width: activeOptionButton.offsetWidth,
                height: activeOptionButton.offsetHeight
            };
            if (nextRect.width === 0 || nextRect.height === 0) {
                pillElement.style.opacity = '0';
                return;
            }
            const prevRect = _lastRects.get(key);
            const hasMoved = prevRect && (
                Math.abs(prevRect.left - nextRect.left) > 1
                || Math.abs(prevRect.top - nextRect.top) > 1
                || Math.abs(prevRect.width - nextRect.width) > 1
            );
            if (!isReducedMotion && hasMoved && prevRect) {
                applyRect(pillElement, prevRect, true);
                void pillElement.offsetWidth;
                applyRect(pillElement, nextRect, false);
            } else {
                applyRect(pillElement, nextRect, true);
            }
            _lastRects.set(key, nextRect);
        });
    }
}
