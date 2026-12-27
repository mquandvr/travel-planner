const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const load = rel => loadTsModule(path.join(ROOT, rel));

let guideHint;
let guideIdx;
let guidePos;
let guideSteps;
let guideScreens;
let guideStyles;
let guideRend;

const origDoc = globalThis.document;
const origWin = globalThis.window;
const origHtmlEl = globalThis.HTMLElement;
const origRaf = globalThis.requestAnimationFrame;
const origCaf = globalThis.cancelAnimationFrame;

class FakeEl {
    constructor(tag = 'div') {
        Object.assign(this, {
            tagName: tag.toUpperCase(), id: '', className: '', hidden: false, tabIndex: 0, textContent: '',
            style: {}, dataset: {}, attrs: {}, children: [], listeners: {}, isConnected: true,
            _classes: new Set(), _rect: { top: 20, left: 20, width: 120, height: 40 }, _html: '', _buttons: [], _focused: false
        });
        this.classList = {
            add: (...c) => c.forEach(x => this._classes.add(x)),
            remove: (...c) => c.forEach(x => this._classes.delete(x)),
            toggle: (c, f) => { const on = f === undefined ? !this._classes.has(c) : Boolean(f); if (on) this._classes.add(c); else this._classes.delete(c); return on; },
            contains: c => this._classes.has(c)
        };
    }
    set innerHTML(val) {
        this._html = String(val || '');
        this._buttons = [];
        const addMatches = (re, key) => {
            for (const m of this._html.matchAll(re)) {
                const b = new FakeEl('button');
                b.dataset[key] = m[1];
                this._buttons.push(b);
            }
        };
        addMatches(/data-guide-tab="([^"]+)"/g, 'guideTab');
        addMatches(/data-guide-screen="([^"]+)"/g, 'guideScreen');
        addMatches(/data-guide-jump="([^"]+)"/g, 'guideJump');
        addMatches(/data-guide-act="([^"]+)"/g, 'guideAct');
    }
    get innerHTML() { return this._html; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...nodes) { this.children.push(...nodes); }
    appendChild(n) { this.children.push(n); return n; }
    remove() { this.isConnected = false; }
    focus() { this._focused = true; }
    scrollIntoView() { this._scrolled = true; }
    getBoundingClientRect() { return this._rect; }
    closest(sel) { return sel === '[hidden]' && this._hiddenAncestor ? this : null; }
    contains(node) { return node === this || this.children.includes(node); }
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
    fire(ev, e = {}) { (this.listeners[ev] || []).forEach(fn => fn(e)); }
    querySelector(sel) {
        if (sel === '.tp-guide-screen-pill.is-active') return this._buttons.find(b => b.dataset.guideScreen) || null;
        return null;
    }
    querySelectorAll(sel) {
        if (sel === '[data-guide-tab]') return this._buttons.filter(b => b.dataset.guideTab);
        if (sel === '[data-guide-screen]') return this._buttons.filter(b => b.dataset.guideScreen);
        if (sel === '[data-guide-jump]') return this._buttons.filter(b => b.dataset.guideJump);
        if (sel === '[data-guide-act]') return this._buttons.filter(b => b.dataset.guideAct);
        return [];
    }
}

function setupFakeDom({ innerWidth = 1280, innerHeight = 800, byId = {}, bySel = {} } = {}) {
    const winListeners = {};
    const docListeners = {};
    const head = new FakeEl('head');
    const body = new FakeEl('body');
    const opener = new FakeEl('button');
    globalThis.HTMLElement = FakeEl;
    globalThis.requestAnimationFrame = fn => { fn(); return 1; };
    globalThis.cancelAnimationFrame = () => {};
    globalThis.window = {
        innerWidth, innerHeight,
        getComputedStyle: el => el._computedStyle || { display: 'block', visibility: 'visible', opacity: '1' },
        addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); },
        removeEventListener(ev, fn) { winListeners[ev] = (winListeners[ev] || []).filter(f => f !== fn); },
        setTimeout: fn => { fn(); return 7; },
        clearTimeout: () => {},
        fire(ev, e = {}) { (winListeners[ev] || []).forEach(fn => fn(e)); }
    };
    globalThis.document = {
        head, body, activeElement: opener,
        getElementById: id => byId[id] || head.children.find(c => c.id === id) || body.children.find(c => c.id === id) || null,
        querySelector: sel => bySel[sel] || null,
        createElement: tag => new FakeEl(tag),
        addEventListener(ev, fn) { (docListeners[ev] = docListeners[ev] || []).push(fn); },
        removeEventListener(ev, fn) { docListeners[ev] = (docListeners[ev] || []).filter(f => f !== fn); },
        fire(ev, e = {}) { (docListeners[ev] || []).forEach(fn => fn(e)); }
    };
    return { head, body, opener };
}

before(async () => {
    guideHint = await load('src/app/guide-hint.ts');
    guideIdx = await load('src/features/guide/index.ts');
    guidePos = await load('src/features/guide/ui/guide-position.helper.ts');
    guideSteps = await load('src/features/guide/ui/guide.steps.ts');
    guideScreens = await load('src/features/guide/ui/guide.screens.ts');
    guideStyles = await load('src/features/guide/ui/guide.styles.ts');
    guideRend = await load('src/features/guide/ui/guide.renderer.ts');
});

afterEach(() => {
    try { guideIdx.closeUserGuide(); } catch { /* ignore */ }
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.HTMLElement = origHtmlEl;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCaf;
});

describe('user-guide dialog, screens, steps, renderer & lazy loader (100% coverage)', () => {
    it('covers guide-hint default lazy import, screens detection, styles & renderer branches', async () => {
        // SSR / no-document guards
        globalThis.document = undefined;
        globalThis.window = undefined;
        guideStyles.ensureGuideStyles();
        guideIdx.openUserGuide('screens');
        assert.equal(guideScreens.detectCurrentGuideScreen(), 'history');
        assert.equal(guideSteps.resolveVisibleTourTarget(['#x']), null);
        assert.equal(guideScreens.getGuideScreenIndex('unknown'), 0);

        // Screen detection variants: history, create, timeline (page, nav, readonly), flights, hotels, places, timeline tab, default
        const vis = (hidden = false) => Object.assign(new FakeEl('div'), { hidden });
        setupFakeDom({ byId: { 'tp-page-history': vis(false) } });
        assert.equal(guideScreens.detectCurrentGuideScreen(), 'history');
        setupFakeDom({ byId: { 'tp-page-history': vis(true), 'tp-step-form': vis(false) } });
        assert.equal(guideScreens.detectCurrentGuideScreen(), 'create');
        setupFakeDom({ byId: { 'tp-page-itinerary': vis(false) } });
        assert.equal(guideScreens.detectCurrentGuideScreen(), 'timeline');
        const navBtn = vis(false); navBtn.classList.add('is-active');
        setupFakeDom({ byId: { 'btn-nav-timeline': navBtn } });
        assert.equal(guideScreens.detectCurrentGuideScreen(), 'timeline');
        for (const [tab, expected] of [['flights', 'flights'], ['hotels', 'hotels'], ['food', 'places'], ['days', 'timeline'], ['other', 'create']]) {
            const itin = { querySelector: s => s === '.tp-tl-readonly-wrap' ? null : (tab ? { dataset: { tab } } : null) };
            setupFakeDom({ byId: { 'el-itinerary': itin } });
            assert.equal(guideScreens.detectCurrentGuideScreen(), expected);
        }
        setupFakeDom({ byId: { 'el-itinerary': { querySelector: s => s === '.tp-tl-readonly-wrap' ? {} : null } } });
        assert.equal(guideScreens.detectCurrentGuideScreen(), 'timeline');

        // Default lazy loader in guide-hint.ts (L80)
        setupFakeDom();
        const ok = await guideHint.openUserGuideLazy('screens');
        assert.equal(ok, true);
        guideIdx.closeUserGuide();

        // Renderer directly for all 3 tabs + last screen
        assert.match(guideRend.renderGuideCardHtml('tips', [], 0, 'history', 'history'), /tp-guide-tips-list/);
        assert.match(guideRend.renderGuideCardHtml('screens', [], 0, 'timeline', 'history'), /data-guide-act="next-screen" disabled/);
        assert.match(guideRend.renderGuideCardHtml('tour', guideSteps.GUIDE_SCREEN_TOURS.history, 0, 'history', 'history'), /tp-guide-tour-body/);
    });

    it('covers tour target visibility, desktop/mobile positioning, keyboard/touch/click navigation & lifecycle', () => {
        // Visibility filter branches: hidden, closest([hidden]), display:none, zero rect, visible
        const hiddenEl = Object.assign(new FakeEl('div'), { hidden: true });
        const ancHidden = Object.assign(new FakeEl('div'), { _hiddenAncestor: true });
        const dispNone = Object.assign(new FakeEl('div'), { _computedStyle: { display: 'none', visibility: 'visible', opacity: '1' } });
        const zeroRect = Object.assign(new FakeEl('div'), { _rect: { top: 0, left: 0, width: 0, height: 0 } });
        const goodEl = Object.assign(new FakeEl('div'), { _rect: { top: 100, left: 100, width: 140, height: 50 } });
        setupFakeDom({ bySel: { '#h': hiddenEl, '#a': ancHidden, '#d': dispNone, '#z': zeroRect, '#g': goodEl } });
        assert.equal(guideSteps.resolveVisibleTourTarget(['#h', '#a', '#d', '#z', '#g']), goodEl);
        assert.ok(guideSteps.getAvailableScreenTourSteps('unknown').length > 0);

        // Positioning: mobile no-target, mobile spotlight flip-top & bottom, desktop non-overlap & all-overlap fallback
        const root = new FakeEl('div');
        const spot = new FakeEl('div');
        const card = new FakeEl('section');
        card._rect = { top: 0, left: 0, width: 0, height: 0 };
        const step = { id: 's1', selectors: ['#g'], titleKey: 'guide.title', descKey: 'guide.title' };
        setupFakeDom({ innerWidth: 375, innerHeight: 700, bySel: { '#g': goodEl } });
        guidePos.positionGuideOverlay(root, spot, card, 'screens');
        assert.equal(spot.hidden, true);
        goodEl._rect = { top: 550, left: 20, width: 200, height: 80 };
        guidePos.positionGuideOverlay(root, spot, card, 'tour', step);
        assert.equal(card.classList.contains('is-mobile-top'), true);
        // Desktop overlap fallback with zero-size card rect (uses 440x300 fallback)
        setupFakeDom({ innerWidth: 800, innerHeight: 350, bySel: { '#g': Object.assign(new FakeEl('div'), { _rect: { top: 20, left: 20, width: 760, height: 310 } }) } });
        card._rect = { top: 0, left: 0, width: 0, height: 0 };
        guidePos.positionGuideOverlay(root, spot, card, 'tour', step);
        assert.ok(card.style.left.endsWith('px'));
        setupFakeDom({ innerWidth: 1280, innerHeight: 800, bySel: { '#g': goodEl } });
        card._rect = { top: 0, left: 0, width: 420, height: 260 };
        guidePos.positionGuideOverlay(root, spot, card, 'tour', step);
        assert.ok(card.style.top.endsWith('px'));

        // Full dialog lifecycle: open, re-open, tabs, screens, prev/next, jump, keyboard, spotlight click/touch/key, doc click, resize, refresh, close
        const tourSelectors = guideSteps.GUIDE_SCREEN_TOURS.history;
        const targetMap = {};
        tourSelectors.forEach((s, idx) => { targetMap[s.selectors[0]] = Object.assign(new FakeEl('div'), { _rect: { top: 80 + idx * 10, left: 80, width: 120, height: 40 } }); });
        const dom = setupFakeDom({ innerWidth: 1280, innerHeight: 800, byId: { 'tp-page-history': new FakeEl('div') }, bySel: targetMap });
        let pendingRaf = null;
        let pendingTimer = null;
        globalThis.requestAnimationFrame = fn => { pendingRaf = fn; return 42; };
        globalThis.window.setTimeout = fn => { pendingTimer = fn; return 77; };
        guideIdx.refreshGuideLanguage();
        guideIdx.closeUserGuide();
        guideIdx.openUserGuide('screens');
        guideIdx.openUserGuide('screens');
        guideIdx.refreshGuideLanguage();

        const rootNode = dom.body.children[0];
        const spotNode = rootNode.children[1];
        const cardNode = rootNode.children[2];
        // Document click & spotlight click while on screens tab (hits tab !== 'tour' guards)
        globalThis.document.fire('click', { target: targetMap[tourSelectors[0].selectors[0]] });
        spotNode.fire('click', { stopPropagation() {} });
        // Keyboard arrows on screens tab
        globalThis.window.fire('keydown', { key: 'ArrowRight', preventDefault() {} });
        globalThis.window.fire('keydown', { key: 'ArrowLeft', preventDefault() {} });
        globalThis.window.fire('keydown', { key: 'ArrowLeft', preventDefault() {} });
        cardNode.querySelectorAll('[data-guide-screen]')[1].fire('click');
        cardNode.querySelectorAll('[data-guide-act]').find(b => b.dataset.guideAct === 'next-screen').fire('click');
        cardNode.querySelectorAll('[data-guide-act]').find(b => b.dataset.guideAct === 'prev-screen').fire('click');
        // Switch to tips & tour
        cardNode.querySelectorAll('[data-guide-tab]').find(b => b.dataset.guideTab === 'tips').fire('click');
        cardNode.querySelectorAll('[data-guide-tab]').find(b => b.dataset.guideTab === 'tour').fire('click');
        if (pendingTimer) { const tFn = pendingTimer; pendingTimer = null; tFn(); }
        // Resize twice while rAF pending (hits GUIDE_STATE.rafId truthy branch), then flush
        globalThis.window.fire('resize');
        globalThis.window.fire('resize');
        if (pendingRaf) { const rFn = pendingRaf; pendingRaf = null; rFn(); }
        // Tour jump, prev/next, arrows, spotlight touch/click/key, doc click
        cardNode.querySelectorAll('[data-guide-jump]')[1]?.fire('click');
        cardNode.querySelectorAll('[data-guide-act]').find(b => b.dataset.guideAct === 'prev')?.fire('click');
        cardNode.querySelectorAll('[data-guide-act]').find(b => b.dataset.guideAct === 'next')?.fire('click');
        globalThis.window.fire('keydown', { key: 'ArrowLeft', preventDefault() {} });
        globalThis.window.fire('keydown', { key: 'ArrowRight', preventDefault() {} });
        globalThis.window.fire('keydown', { key: 'ArrowLeft', preventDefault() {} });
        // Document click on card (ignored) and on active step 0 target (advances!)
        const origNow = Date.now;
        let fakeNow = origNow() + 1000;
        Date.now = () => { fakeNow += 500; return fakeNow; };
        try {
            globalThis.document.fire('click', { target: cardNode });
            globalThis.document.fire('click', { target: new FakeEl('span') });
            const childOfTarget = new FakeEl('span');
            targetMap[tourSelectors[0].selectors[0]].appendChild(childOfTarget);
            globalThis.document.fire('click', { target: childOfTarget });
            globalThis.document.fire('click', { target: targetMap[tourSelectors[1].selectors[0]] });
            spotNode.fire('touchstart', { changedTouches: [] });
            spotNode.fire('touchstart', { changedTouches: [{ clientX: 10, clientY: 10 }] });
            spotNode.fire('touchend', { changedTouches: [] });
            spotNode.fire('touchend', { changedTouches: [{ clientX: 12, clientY: 12 }], preventDefault() {}, stopPropagation() {} });
            Date.now = () => fakeNow; // debounce branch
            spotNode.fire('click', { stopPropagation() {} });
            Date.now = () => { fakeNow += 500; return fakeNow; };
            spotNode.fire('keydown', { key: 'Enter', preventDefault() {} });
            spotNode.fire('keydown', { key: ' ', preventDefault() {} });
            if (dom.body.children[0].isConnected) {
                const jumps = cardNode.querySelectorAll('[data-guide-jump]');
                jumps[jumps.length - 1]?.fire('click');
                spotNode.fire('click', { stopPropagation() {} });
            }
        } finally {
            Date.now = origNow;
        }
        assert.equal(dom.opener._focused, true);

        // Open again with non-HTMLElement activeElement: close via close btn, then re-open & close via Escape
        globalThis.document.activeElement = null;
        guideIdx.openUserGuide('tour');
        globalThis.window.fire('resize');
        const card2 = dom.body.children[1].children[2];
        card2.querySelectorAll('[data-guide-act]').find(b => b.dataset.guideAct === 'close').fire('click');
        assert.equal(dom.body.children[1].isConnected, false);
        guideIdx.openUserGuide('tour');
        globalThis.window.fire('keydown', { key: 'Escape', preventDefault() {} });
        assert.equal(dom.body.children[2].isConnected, false);
    });
});
