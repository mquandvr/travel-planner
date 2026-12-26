export const TILE_SIZE = 256;

export function latLngToWorld(lat: number, lng: number, zoom: number): { x: number; y: number } {
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const x = ((lng + 180) / 360) * scale;
    const sinLat = Math.sin((lat * Math.PI) / 180);
    const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
    const y = (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * scale;
    return { x, y };
}

export function worldToLatLng(wx: number, wy: number, zoom: number): { lat: number; lng: number } {
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const lng = (wx / scale) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * Math.max(0, Math.min(scale, wy))) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat, lng };
}

export interface MapPanGestureOptions {
    ignoreSelector: string;
    getPanLayers: () => HTMLElement[];
    thresholdPx?: number;
    shouldUseManhattanThreshold?: boolean;
    signal?: AbortSignal;
    onStateChange: (dragging: boolean, moved: boolean) => void;
    onPanCommit: (dx: number, dy: number) => void;
    onTapWithoutMove?: (e: PointerEvent) => void;
}

export function bindMapPanGesture(stage: HTMLElement, opts: MapPanGestureOptions): void {
    const threshold = opts.thresholdPx ?? 3;
    const listenerOpts = opts.signal ? { signal: opts.signal } : undefined;
    let isDragging = false;
    let hasMoved = false;
    let activePointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let dragDx = 0;
    let dragDy = 0;

    stage.addEventListener('pointerdown', e => {
        if (activePointerId !== null) return;
        if ((e.target as HTMLElement | null)?.closest(opts.ignoreSelector)) return;
        isDragging = true;
        hasMoved = false;
        activePointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        dragDx = 0;
        dragDy = 0;
        opts.onStateChange(isDragging, hasMoved);
        if (typeof stage.setPointerCapture === 'function') {
            try { stage.setPointerCapture(e.pointerId); } catch { /* synthetic/untracked pointer */ }
        }
    }, listenerOpts);

    stage.addEventListener('pointermove', e => {
        if (!isDragging || e.pointerId !== activePointerId) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        const isUnderThreshold = opts.shouldUseManhattanThreshold
            ? Math.abs(dx) + Math.abs(dy) <= threshold
            : Math.abs(dx) < threshold && Math.abs(dy) < threshold;
        if (!hasMoved && isUnderThreshold) return;
        hasMoved = true;
        dragDx = dx;
        dragDy = dy;
        opts.onStateChange(isDragging, hasMoved);
        for (const layerElement of opts.getPanLayers()) {
            layerElement.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        }
    }, listenerOpts);

    stage.addEventListener('pointerup', e => {
        if (!isDragging || e.pointerId !== activePointerId) return;
        const isPreviouslyDragging = isDragging;
        const hasMovedBefore = hasMoved;
        const finalDx = dragDx;
        const finalDy = dragDy;
        isDragging = false;
        hasMoved = false;
        activePointerId = null;
        dragDx = 0;
        dragDy = 0;
        opts.onStateChange(isDragging, hasMoved);
        for (const layerElement of opts.getPanLayers()) {
            layerElement.style.transform = '';
        }
        if (isPreviouslyDragging && hasMovedBefore) {
            opts.onPanCommit(finalDx, finalDy);
            return;
        }
        if (isPreviouslyDragging && !hasMovedBefore) {
            opts.onTapWithoutMove?.(e);
        }
    }, listenerOpts);

    stage.addEventListener('pointercancel', e => {
        if (activePointerId !== null && e.pointerId !== activePointerId) return;
        isDragging = false;
        hasMoved = false;
        activePointerId = null;
        dragDx = 0;
        dragDy = 0;
        opts.onStateChange(isDragging, hasMoved);
        stage.classList.remove('is-dragging');
        for (const layerElement of opts.getPanLayers()) {
            layerElement.style.transform = '';
        }
    }, listenerOpts);
}
