const _timers = new WeakMap<Element, number>();

export function attachAutoHideScrollbars(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const handleScroll = (ev: Event) => {
        const rawTarget = ev.target;
        const targetElement = rawTarget === document || rawTarget === window
            ? document.documentElement
            : (rawTarget instanceof Element ? rawTarget : document.documentElement);
        if (!targetElement) return;
        targetElement.classList.add('is-scrolling');
        const prev = _timers.get(targetElement);
        if (prev !== undefined) window.clearTimeout(prev);
        const id = window.setTimeout(() => {
            targetElement.classList.remove('is-scrolling');
            _timers.delete(targetElement);
        }, 900);
        _timers.set(targetElement, id);
    };
    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
}
