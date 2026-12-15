const _timers = new WeakMap<Element, number>();

export function attachAutoHideScrollbars(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const onScroll = (ev: Event) => {
        const rawTarget = ev.target;
        const el = rawTarget === document || rawTarget === window
            ? document.documentElement
            : (rawTarget instanceof Element ? rawTarget : document.documentElement);
        if (!el) return;
        el.classList.add('is-scrolling');
        const prev = _timers.get(el);
        if (prev !== undefined) window.clearTimeout(prev);
        const id = window.setTimeout(() => {
            el.classList.remove('is-scrolling');
            _timers.delete(el);
        }, 900);
        _timers.set(el, id);
    };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
}
