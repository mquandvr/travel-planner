'use strict';

class StubNode {
    constructor(tag = 'DIV', opts = {}) {
        this.nodeType = 1;
        this.tagName = tag.toUpperCase();
        this.id = opts.id || '';
        this.className = opts.className || '';
        this.value = opts.value || '';
        this.hidden = Boolean(opts.hidden);
        this.scrollTop = opts.scrollTop || 0;
        this.scrollHeight = opts.scrollHeight || 400;
        this.clientHeight = opts.clientHeight || 400;
        this.textContent = opts.textContent || '';
        this.innerHTML = opts.innerHTML || '';
        this.dataset = { ...(opts.dataset || {}) };
        this.attrs = { ...(opts.attrs || {}) };
        this.style = {
            _props: new Map(),
            setProperty(k, v) { this._props.set(k, v); },
            getPropertyValue(k) { return this._props.get(k) || ''; }
        };
        this.childNodes = [];
        this.parentNode = null;
        this._listeners = new Map();
        this._q = opts.q || {};
        this._qa = opts.qa || {};
        this._closest = opts.closest || {};
        this._rect = opts.rect || { width: 375, height: 640 };
        this._onRemove = opts.onRemove;
        this.dispatched = [];
        this.focused = false;
        this.removed = false;
        this.scrolled = false;
        const initClasses = opts.classes || (this.className ? this.className.split(/\s+/).filter(Boolean) : []);
        this.classList = {
            set: new Set(initClasses),
            add: (...cs) => cs.forEach(c => this.classList.set.add(c)),
            remove: (...cs) => cs.forEach(c => this.classList.set.delete(c)),
            toggle: (c, f) => { if (f) this.classList.set.add(c); else this.classList.set.delete(c); },
            contains: c => this.classList.set.has(c)
        };
    }
    get firstChild() { return this.childNodes[0] || null; }
    get nextSibling() {
        const i = this.parentNode?.childNodes.indexOf(this) ?? -1;
        return i >= 0 ? (this.parentNode.childNodes[i + 1] || null) : null;
    }
    get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
    appendChild(c) { return this.insertBefore(c, null); }
    insertBefore(c, ref) {
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentNode = this;
        const i = ref ? this.childNodes.indexOf(ref) : -1;
        if (i >= 0) this.childNodes.splice(i, 0, c); else this.childNodes.push(c);
        return c;
    }
    removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; return c; }
    remove() { this.removed = true; this._onRemove?.(); }
    focus() { this.focused = true; }
    scrollIntoView() { this.scrolled = true; }
    hasAttribute(k) { return k in this.attrs; }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    removeAttribute(k) { delete this.attrs[k]; }
    closest(sel) { return this._closest[sel] || null; }
    querySelector(sel) { return this._q[sel] || null; }
    querySelectorAll(sel) { return this._qa[sel] || []; }
    getBoundingClientRect() { return this._rect; }
    setPointerCapture() {}
    releasePointerCapture() {}
    addEventListener(type, fn, opts) {
        if (!this._listeners.has(type)) this._listeners.set(type, new Set());
        this._listeners.get(type).add(fn);
        if (opts?.signal) opts.signal.addEventListener('abort', () => this._listeners.get(type)?.delete(fn), { once: true });
    }
    fire(type, ev = {}) {
        const event = { stopPropagation() {}, preventDefault() {}, currentTarget: this, ...ev };
        for (const fn of Array.from(this._listeners.get(type) || [])) fn(event);
        return event;
    }
    dispatchEvent(ev) { this.dispatched.push(ev); return true; }
}

const DOM_CTORS = [
    'HTMLElement', 'Element', 'Node', 'HTMLInputElement', 'HTMLTextAreaElement',
    'HTMLOptionElement', 'HTMLButtonElement', 'HTMLSelectElement', 'HTMLImageElement'
];

function installDomCtors() {
    for (const k of DOM_CTORS) globalThis[k] = StubNode;
    globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
}

function captureGlobals(keys) {
    return Object.fromEntries(keys.map(k => [k, globalThis[k]]));
}

function restoreGlobals(snapshot) {
    for (const [k, v] of Object.entries(snapshot)) {
        if (k === 'navigator') {
            if (v === undefined) delete globalThis.navigator;
            else Object.defineProperty(globalThis, 'navigator', { value: v, configurable: true, writable: true });
        } else if (v === undefined) delete globalThis[k];
        else globalThis[k] = v;
    }
}

module.exports = { StubNode, DOM_CTORS, installDomCtors, captureGlobals, restoreGlobals };
