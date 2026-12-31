export interface MorphOptions {
    shouldSkipChildren?: (el: Element) => boolean;
    preservedClasses?: string[];
}

const KEY_ATTRIBUTES = [
    'data-item-id', 'data-keep-alive-tab', 'data-place-row-id', 'data-hotel-card-id', 'data-flight-id',
    'data-train-id', 'data-tl-place-id', 'data-tile-key', 'data-pin-id', 'data-hmap-pin',
    'data-tab', 'data-day-filter', 'data-map-day', 'data-place-cat', 'data-step-subcat',
    'data-place-hours', 'data-price-mode', 'data-transport-mode', 'data-flight-leg', 'id'
] as const;

const DEFAULT_PRESERVED_CLASSES = new Set([
    'is-loaded', 'is-loading', 'is-instant', 'is-fallback', 'is-lqip-loading', 'has-lqip',
    'is-lcp-priority', 'tp-prog-img', 'has-scroll-left', 'has-scroll-right', 'has-overflow-right',
    'is-tab-entering', 'tp-glider-track'
]);

const SKIP_CHILDREN_TAGS = new Set([
    'TP-TRIP-MAP', 'TP-HOTEL-MAP', 'APP-SCRAPER-STAGE', 'APP-LOADING-STAGE',
    'TRIP-HEADER-BAR', 'TRIP-PLAN-TABS', 'SELECTION-SUMMARY-STRIP', 'BUDGET-SUMMARY', 'LIVE-CLOCK'
]);

function getNodeKey(node: Node): string | null {
    if (node.nodeType !== 1) return null;
    const el = node as Element;
    if (el.classList.contains('tp-cselect-wrap')) {
        const innerSelect = el.querySelector('select[id]');
        if (innerSelect?.id) return `SELECT:id=${innerSelect.id}`;
    }
    for (const attr of KEY_ATTRIBUTES) {
        const val = el.getAttribute(attr);
        if (val) return `${el.tagName}:${attr}=${val}`;
    }
    return null;
}

function isSameImageSource(existing: Element, next: Element): boolean {
    const origSrc = existing.getAttribute('data-orig-src') || '';
    const curSrc = existing.getAttribute('src') || existing.getAttribute('data-src') || '';
    const nextSrc = next.getAttribute('src') || next.getAttribute('data-src') || '';
    return Boolean(nextSrc && ((curSrc && curSrc === nextSrc) || (origSrc && origSrc === nextSrc)));
}

function isSameMapTile(existing: Element, next: Element): boolean {
    if (existing.tagName !== 'IMG' || !existing.classList.contains('tp-map-tile')) return false;
    const exKey = existing.getAttribute('data-tile-key');
    const nxKey = next.getAttribute('data-tile-key');
    return Boolean(exKey && exKey === nxKey && existing.getAttribute('src'));
}

function isPreservedClass(cls: string, extra?: Set<string>): boolean {
    return DEFAULT_PRESERVED_CLASSES.has(cls) || Boolean(extra?.has(cls));
}

function syncClassAttribute(existing: Element, nextClassVal: string | null, extraPreserved?: Set<string>): void {
    const keptRuntime: string[] = [];
    for (const cls of Array.from(existing.classList)) {
        if (isPreservedClass(cls, extraPreserved)) {
            keptRuntime.push(cls);
        }
    }
    const nextTokens = nextClassVal ? nextClassVal.trim().split(/\s+/).filter(Boolean) : [];
    const mergedSet = new Set(nextTokens);
    for (const cls of keptRuntime) {
        mergedSet.add(cls);
    }
    const merged = Array.from(mergedSet).join(' ');
    const cur = existing.getAttribute('class') || '';
    if (cur !== merged) {
        if (merged) existing.setAttribute('class', merged);
        else existing.removeAttribute('class');
    }
}

function syncAttributes(existing: Element, next: Element, extraPreserved?: Set<string>): void {
    const isImg = existing.tagName === 'IMG';
    const isSameImg = isImg && isSameImageSource(existing, next);
    const isSameTile = isImg && isSameMapTile(existing, next);
    const isFocusedInput = typeof document !== 'undefined'
        && document.activeElement === existing
        && (existing.tagName === 'INPUT' || existing.tagName === 'TEXTAREA');

    // Remove attributes no longer present
    for (const attr of Array.from(existing.attributes)) {
        const name = attr.name;
        if (next.hasAttribute(name)) continue;
        if (name === 'open' && existing.tagName === 'DETAILS') continue;
        if (name === 'open' && existing.tagName === 'DIALOG') continue;
        if (name === 'class') {
            syncClassAttribute(existing, null, extraPreserved);
            continue;
        }
        if (name === 'src' && (isSameImg || isSameTile)) continue;
        if (name === 'style' && existing.getAttribute('data-preserve-style') === '1') continue;
        if (name === 'data-img-ready' || name === 'data-img-bound' || name === 'data-fb-applied' || name === 'data-tile-bound' || name === 'data-prog-img-bound' || name === 'data-safe-img-bound') continue;
        if (isSameTile && name.startsWith('data-tile-')) continue;
        if (isSameImg && (name === 'data-orig-src' || name.startsWith('data-prog-'))) continue;
        existing.removeAttribute(name);
    }

    // Add or update attributes
    for (const attr of Array.from(next.attributes)) {
        const name = attr.name;
        const val = attr.value;
        if (name === 'class') {
            syncClassAttribute(existing, val, extraPreserved);
            continue;
        }
        if (name === 'src' && (isSameImg || isSameTile)) continue;
        if (name === 'hidden' && isSameTile && !existing.hasAttribute('hidden')) continue;
        if (name === 'value' && isFocusedInput) continue;
        if (name === 'open' && existing.tagName === 'DIALOG') continue;
        if (existing.getAttribute(name) !== val) {
            existing.setAttribute(name, val);
        }
    }

    // Sync live form properties
    if (existing instanceof HTMLInputElement && next instanceof HTMLInputElement) {
        const isNextChecked = next.hasAttribute('checked');
        if (existing.type === 'checkbox' || existing.type === 'radio') {
            if (existing.checked !== isNextChecked) existing.checked = isNextChecked;
        } else if (!isFocusedInput) {
            const nextVal = next.getAttribute('value') ?? '';
            if (existing.value !== nextVal) existing.value = nextVal;
        }
        if (existing.disabled !== next.hasAttribute('disabled')) {
            existing.disabled = next.hasAttribute('disabled');
        }
    } else if (existing instanceof HTMLTextAreaElement && next instanceof HTMLTextAreaElement) {
        const nextVal = next.textContent ?? '';
        if (!isFocusedInput) {
            if (existing.textContent !== nextVal) existing.textContent = nextVal;
            if (existing.value !== nextVal) existing.value = nextVal;
        }
        if (existing.disabled !== next.hasAttribute('disabled')) {
            existing.disabled = next.hasAttribute('disabled');
        }
    } else if (existing instanceof HTMLOptionElement && next instanceof HTMLOptionElement) {
        const isNextSelected = next.hasAttribute('selected');
        if (existing.selected !== isNextSelected) existing.selected = isNextSelected;
    } else if (existing instanceof HTMLButtonElement && next instanceof HTMLButtonElement) {
        if (existing.disabled !== next.hasAttribute('disabled')) {
            existing.disabled = next.hasAttribute('disabled');
        }
    } else if (existing instanceof HTMLSelectElement && next instanceof HTMLSelectElement) {
        if (existing.disabled !== next.hasAttribute('disabled')) {
            existing.disabled = next.hasAttribute('disabled');
        }
    }

    if (isSameImg && existing instanceof HTMLImageElement && existing.complete && existing.naturalWidth > 0) {
        existing.classList.add('is-loaded', 'is-instant');
    }
}

function canReuseUnkeyedNode(existing: Node, next: Node): boolean {
    if (existing.nodeType !== next.nodeType) return false;
    if (existing.nodeType === 1) {
        const exEl = existing as Element;
        const nxEl = next as Element;
        if (exEl.tagName !== nxEl.tagName) return false;
        return !getNodeKey(exEl);
    }
    return true;
}

function morphNode(existing: Node, next: Node, options?: MorphOptions, extraPreserved?: Set<string>): void {
    if (existing.nodeType === 3 || existing.nodeType === 8) {
        if (existing.textContent !== next.textContent) {
            existing.textContent = next.textContent;
        }
        return;
    }
    if (existing.nodeType !== 1) return;

    const exEl = existing as Element;
    const nxEl = next as Element;

    if (SKIP_CHILDREN_TAGS.has(exEl.tagName) || exEl.getAttribute('data-preserve-node') === '1') {
        syncAttributes(exEl, nxEl, extraPreserved);
        return;
    }

    // Preserve already-loaded image or map tile element completely without resetting src
    if (exEl.tagName === 'IMG' && (isSameImageSource(exEl, nxEl) || isSameMapTile(exEl, nxEl))) {
        syncAttributes(exEl, nxEl, extraPreserved);
        return;
    }

    // Preserve enhanced <select> custom wrapper intact by syncing only its real <select>
    if (exEl.classList.contains('tp-cselect-wrap') && !nxEl.classList.contains('tp-cselect-wrap')) {
        if (nxEl.tagName === 'SELECT') {
            const innerSelect = exEl.querySelector<HTMLSelectElement>('select');
            if (innerSelect) {
                morphChildrenInternal(innerSelect, nxEl, options, extraPreserved);
                const nextSelected = nxEl.querySelector<HTMLOptionElement>('option[selected]') ?? innerSelect.options[0];
                if (nextSelected) innerSelect.value = nextSelected.value;
                const triggerLabel = exEl.querySelector<HTMLElement>('.tp-cselect-trigger-label, .tp-cselect-label');
                const selectedOpt = innerSelect.options[innerSelect.selectedIndex];
                const nextLabel = selectedOpt?.textContent || '';
                if (triggerLabel && selectedOpt && triggerLabel.textContent !== nextLabel) triggerLabel.textContent = nextLabel;
                exEl.querySelectorAll<HTMLButtonElement>('.tp-cselect-opt').forEach(btn => {
                    const isSel = btn.dataset.cval === innerSelect.value;
                    btn.classList.toggle('is-selected', isSel);
                    btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
                });
            }
        }
        return;
    }

    syncAttributes(exEl, nxEl, extraPreserved);

    if (options?.shouldSkipChildren?.(exEl)) return;
    if (exEl.tagName === 'TEXTAREA') return;

    morphChildrenInternal(exEl, nxEl, options, extraPreserved);
}

function morphChildrenInternal(
    targetParent: Node,
    sourceParent: Node,
    options?: MorphOptions,
    extraPreserved?: Set<string>
): void {
    const keyedExisting = new Map<string, Node>();
    for (const child of Array.from(targetParent.childNodes)) {
        const key = getNodeKey(child);
        if (key && !keyedExisting.has(key)) {
            keyedExisting.set(key, child);
        }
    }

    const nextNodes = Array.from(sourceParent.childNodes);
    let cursor: Node | null = targetParent.firstChild;

    for (const nextChild of nextNodes) {
        const nextKey = getNodeKey(nextChild);
        let match: Node | null = null;

        if (nextKey) {
            const keyed = keyedExisting.get(nextKey);
            if (keyed && keyed.parentNode === targetParent) {
                match = keyed;
                keyedExisting.delete(nextKey);
            }
        } else if (cursor && canReuseUnkeyedNode(cursor, nextChild)) {
            match = cursor;
        }

        if (match) {
            if (match !== cursor) {
                targetParent.insertBefore(match, cursor);
            }
            morphNode(match, nextChild, options, extraPreserved);
            cursor = match.nextSibling;
        } else {
            const clone = nextChild.cloneNode(true);
            targetParent.insertBefore(clone, cursor);
        }
    }

    // Remove leftover trailing nodes
    while (cursor) {
        const nextSibling = cursor.nextSibling;
        // Do not remove internal glider pill created dynamically by syncGliders()
        if (cursor.nodeType === 1 && (cursor as Element).classList.contains('tp-glider-pill')) {
            cursor = nextSibling;
            continue;
        }
        targetParent.removeChild(cursor);
        cursor = nextSibling;
    }
}

export function morphChildren(targetParent: Node, sourceParent: Node, options?: MorphOptions): void {
    const extraPreserved = options?.preservedClasses ? new Set(options.preservedClasses) : undefined;
    morphChildrenInternal(targetParent, sourceParent, options, extraPreserved);
}

export function morphElementFromHtml(container: HTMLElement, html: string, options?: MorphOptions): void {
    if (typeof document === 'undefined' || !container.firstChild) {
        container.innerHTML = html;
        return;
    }
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    morphChildren(container, tpl.content, options);
}
