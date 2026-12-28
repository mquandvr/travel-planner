'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadTsModule } = require('../helpers/ts-resolve-hook.cjs');

const ROOT = path.resolve(__dirname, '../..');
const DOM_CLASSES = [
    'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLOptionElement',
    'HTMLButtonElement', 'HTMLSelectElement', 'HTMLImageElement', 'document'
];
const origGlobals = Object.fromEntries(DOM_CLASSES.map(k => [k, global[k]]));
let domMorph;

class FakeNode {
    constructor(nodeType, text = '') {
        this.nodeType = nodeType;
        this.textContent = text;
        this.parentNode = null;
        this.childNodes = [];
    }
    get firstChild() { return this.childNodes[0] || null; }
    get nextSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.childNodes.indexOf(this);
        return idx >= 0 && idx + 1 < this.parentNode.childNodes.length ? this.parentNode.childNodes[idx + 1] : null;
    }
    appendChild(child) { return this.insertBefore(child, null); }
    insertBefore(child, ref) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        const idx = ref ? this.childNodes.indexOf(ref) : -1;
        if (idx >= 0) this.childNodes.splice(idx, 0, child);
        else this.childNodes.push(child);
        return child;
    }
    removeChild(child) {
        const idx = this.childNodes.indexOf(child);
        if (idx >= 0) this.childNodes.splice(idx, 1);
        child.parentNode = null;
        return child;
    }
    cloneNode() {
        return new FakeNode(this.nodeType, this.textContent);
    }
}

class FakeElement extends FakeNode {
    constructor(tagName, attrs = {}, children = []) {
        super(1, '');
        this.tagName = tagName.toUpperCase();
        this._attrs = new Map(Object.entries(attrs));
        for (const c of children) this.appendChild(c);
    }
    get id() { return this._attrs.get('id') || ''; }
    get attributes() {
        return Array.from(this._attrs.entries()).map(([name, value]) => ({ name, value }));
    }
    get classList() {
        const self = this;
        const tokens = () => (self._attrs.get('class') || '').trim().split(/\s+/).filter(Boolean);
        return {
            [Symbol.iterator]: () => tokens()[Symbol.iterator](),
            contains: c => tokens().includes(c),
            add: (...cls) => {
                const s = new Set([...tokens(), ...cls]);
                self._attrs.set('class', Array.from(s).join(' '));
            }
        };
    }
    hasAttribute(name) { return this._attrs.has(name); }
    getAttribute(name) { return this._attrs.has(name) ? this._attrs.get(name) : null; }
    setAttribute(name, val) { this._attrs.set(name, String(val)); }
    removeAttribute(name) { this._attrs.delete(name); }
    querySelector(sel) {
        for (const c of this.childNodes) {
            if (c.nodeType !== 1) continue;
            if (sel === 'select[id]' && c.tagName === 'SELECT' && c.id) return c;
            if (sel === 'select' && c.tagName === 'SELECT') return c;
            if (sel === 'option[selected]' && c.tagName === 'OPTION' && c.hasAttribute('selected')) return c;
            if (sel.includes('.tp-cselect-label') && c.classList.contains('tp-cselect-label')) return c;
            const nested = c.querySelector(sel);
            if (nested) return nested;
        }
        return null;
    }
    cloneNode(deep) {
        const copy = new this.constructor(this.tagName, Object.fromEntries(this._attrs.entries()));
        if (!deep || this.childNodes.length === 0) copy.textContent = this.textContent;
        if (deep) {
            for (const c of this.childNodes) copy.appendChild(c.cloneNode(true));
        }
        return copy;
    }
}

class FakeInput extends FakeElement {
    constructor(_t, attrs = {}) { super('INPUT', attrs); this.type = attrs.type || 'text'; this.value = attrs.value || ''; this.checked = 'checked' in attrs; this.disabled = 'disabled' in attrs; }
}
class FakeTextarea extends FakeElement {
    constructor(_t, attrs = {}) { super('TEXTAREA', attrs); this.value = ''; this.disabled = 'disabled' in attrs; }
}
class FakeOption extends FakeElement {
    constructor(_t, attrs = {}, children = []) { super('OPTION', attrs, children); this.value = attrs.value || ''; this.selected = 'selected' in attrs; }
    get textContent() { return this.childNodes.map(c => c.textContent).join(''); }
    set textContent(v) { this.childNodes = [new FakeNode(3, v)]; }
}
class FakeButton extends FakeElement {
    constructor(_t, attrs = {}) { super('BUTTON', attrs); this.disabled = 'disabled' in attrs; }
}
class FakeSelect extends FakeElement {
    constructor(_t, attrs = {}, children = []) { super('SELECT', attrs, children); this.value = ''; this.disabled = 'disabled' in attrs; this.selectedIndex = 0; }
    get options() { return this.childNodes.filter(c => c.tagName === 'OPTION'); }
}
class FakeImage extends FakeElement {
    constructor(_t, attrs = {}) { super('IMG', attrs); this.complete = true; this.naturalWidth = 320; }
}

test.before(async () => {
    domMorph = await loadTsModule(path.join(ROOT, 'src/common/ui/dom-morph.helper.ts'));
});

test.afterEach(() => {
    for (const k of DOM_CLASSES) {
        if (origGlobals[k] === undefined) delete global[k];
        else global[k] = origGlobals[k];
    }
});

function installFakeDom(activeElement = null) {
    global.HTMLInputElement = FakeInput;
    global.HTMLTextAreaElement = FakeTextarea;
    global.HTMLOptionElement = FakeOption;
    global.HTMLButtonElement = FakeButton;
    global.HTMLSelectElement = FakeSelect;
    global.HTMLImageElement = FakeImage;
    global.document = {
        activeElement,
        createElement: () => {
            const tpl = { content: new FakeNode(11) };
            Object.defineProperty(tpl, 'innerHTML', {
                set(v) {
                    tpl.content.appendChild(new FakeElement('SPAN', { id: 'from-html' }, [new FakeNode(3, v)]));
                }
            });
            return tpl;
        }
    };
}

test('dom-morph preserves keyed nodes, runtime classes, loaded images, open details/dialogs, focused inputs, and custom selects', () => {
    const focusedInput = new FakeInput('INPUT', { id: 'in-focus', value: 'old' });
    focusedInput.value = 'typing';
    installFakeDom(focusedInput);

    const target = new FakeElement('DIV');
    const keyedA = new FakeElement('DIV', { 'data-item-id': 'a', class: 'card is-loaded keep-me', style: 'color:red', 'data-preserve-style': '1', 'data-img-ready': '1', 'data-stale': 'x' });
    const keyedB = new FakeElement('DIV', { 'data-item-id': 'b', class: 'old-cls' });
    const openDet = new FakeElement('DETAILS', { id: 'det1', open: '' });
    const openDlg = new FakeElement('DIALOG', { id: 'dlg1', open: '' });
    const imgNoSrc = new FakeImage('IMG', { id: 'img0' });
    const imgSame = new FakeImage('IMG', { id: 'img1', src: 'https://example.com/a.jpg', 'data-img-bound': '1', 'data-fb-applied': '1', 'data-tile-bound': '1' });
    const imgDataSrc = new FakeImage('IMG', { id: 'img2', 'data-src': 'https://example.com/b.jpg' });
    const skipTag = new FakeElement('TP-TRIP-MAP', { id: 'map1', 'data-x': '1' }, [new FakeNode(3, 'keep-map')]);
    const preserveNode = new FakeElement('DIV', { id: 'pres1', 'data-preserve-node': '1' }, [new FakeNode(3, 'keep-pres')]);
    const chk = new FakeInput('INPUT', { id: 'chk1', type: 'checkbox' });
    const rad = new FakeInput('INPUT', { id: 'rad1', type: 'radio', checked: '' });
    const txtIn = new FakeInput('INPUT', { id: 'txt1', value: 'v1' });
    const focusedTa = new FakeTextarea('TEXTAREA', { id: 'ta-foc' });
    focusedTa.textContent = 'user-edit';
    const ta = new FakeTextarea('TEXTAREA', { id: 'ta1' });
    ta.textContent = 'old-ta';
    const btn = new FakeButton('BUTTON', { id: 'btn1' });
    const sel = new FakeSelect('SELECT', { id: 'sel1' });
    const opt1 = new FakeOption('OPTION', { value: 'a' }, [new FakeNode(3, 'Opt A')]);
    const opt2 = new FakeOption('OPTION', { value: 'b', selected: '' }, [new FakeNode(3, '')]);
    const cselectInner = new FakeSelect('SELECT', { id: 'cs1' }, [opt1]);
    cselectInner.selectedIndex = 0;
    const cselectLabel = new FakeElement('SPAN', { class: 'tp-cselect-label' });
    const mkOpt = v => ({ dataset: { cval: v }, classList: { toggle() {} }, setAttribute() {} });
    const cselectOptA = mkOpt('a'), cselectOptB = mkOpt('b');
    const cselectWrap = Object.assign(new FakeElement('DIV', { class: 'tp-cselect-wrap' }, [cselectInner, cselectLabel]), { querySelectorAll: sel => (sel === '.tp-cselect-opt' ? [cselectOptA, cselectOptB] : []) });
    const glider = new FakeElement('SPAN', { class: 'tp-glider-pill' });
    const leftover = new FakeElement('P');
    const textNode = new FakeNode(3, 'hello');
    const commentNode = new FakeNode(8, 'note');
    const otherNode = new FakeNode(7, 'pi');

    for (const n of [keyedA, keyedB, openDet, openDlg, imgNoSrc, imgSame, imgDataSrc, skipTag, preserveNode, focusedInput, chk, rad, txtIn, focusedTa, ta, btn, sel, cselectWrap, textNode, commentNode, otherNode, glider, leftover]) {
        target.appendChild(n);
    }

    const nextSource = new FakeElement('DIV');
    const nextB = new FakeElement('DIV', { 'data-item-id': 'b' }); // class removed
    const nextA = new FakeElement('DIV', { 'data-item-id': 'a', class: 'card updated' });
    const nextDet = new FakeElement('DETAILS', { id: 'det1' });
    const nextDlg = new FakeElement('DIALOG', { id: 'dlg1' }); // open omitted -> still preserved on DIALOG
    const nextImgNoSrc = new FakeImage('IMG', { id: 'img0', src: 'https://example.com/new.jpg' });
    const nextImgSame = new FakeImage('IMG', { id: 'img1', 'data-src': 'https://example.com/a.jpg' });
    const nextImgDataSrc = new FakeImage('IMG', { id: 'img2', src: 'https://example.com/b.jpg' });
    const nextSkipTag = new FakeElement('TP-TRIP-MAP', { id: 'map1', 'data-x': '2' });
    const nextPreserve = new FakeElement('DIV', { id: 'pres1', 'data-preserve-node': '1' });
    const nextFocused = new FakeInput('INPUT', { id: 'in-focus', value: 'server-val' });
    const nextChk = new FakeInput('INPUT', { id: 'chk1', type: 'checkbox', checked: '', disabled: '' });
    const nextRad = new FakeInput('INPUT', { id: 'rad1', type: 'radio', checked: '' });
    const nextTxtIn = new FakeInput('INPUT', { id: 'txt1', value: 'v2' });
    const nextFocusedTa = new FakeTextarea('TEXTAREA', { id: 'ta-foc' });
    nextFocusedTa.textContent = 'server-ta';
    const nextTa = new FakeTextarea('TEXTAREA', { id: 'ta1', disabled: '' });
    nextTa.textContent = 'new-ta';
    const nextBtn = new FakeButton('BUTTON', { id: 'btn1', disabled: '' });
    const nextSel = new FakeSelect('SELECT', { id: 'sel1', disabled: '' });
    const nextCselect = new FakeSelect('SELECT', { id: 'cs1' }, [opt2.cloneNode(true)]);
    const nextText = new FakeNode(3, 'world');
    const nextComment = new FakeNode(8, 'note');
    const nextOther = new FakeNode(7, 'pi');
    const brandNew = new FakeElement('SECTION', { id: 'brand-new' });

    for (const n of [nextB, nextA, nextDet, nextDlg, nextImgNoSrc, nextImgSame, nextImgDataSrc, nextSkipTag, nextPreserve, nextFocused, nextChk, nextRad, nextTxtIn, nextFocusedTa, nextTa, nextBtn, nextSel, nextCselect, nextText, nextComment, nextOther, brandNew]) {
        nextSource.appendChild(n);
    }

    domMorph.morphChildren(target, nextSource, {
        preservedClasses: ['keep-me'],
        shouldSkipChildren: el => el.id === 'det1'
    });

    assert.equal(keyedA.classList.contains('is-loaded'), true);
    assert.equal(keyedA.classList.contains('keep-me'), true);
    assert.equal(keyedA.getAttribute('style'), 'color:red');
    assert.equal(keyedA.hasAttribute('data-stale'), false);
    assert.equal(keyedB.hasAttribute('class'), false);
    assert.equal(openDet.hasAttribute('open'), true);
    assert.equal(openDlg.hasAttribute('open'), true);
    assert.equal(imgSame.classList.contains('is-instant'), true);
    assert.equal(skipTag.childNodes[0].textContent, 'keep-map');
    assert.equal(preserveNode.childNodes[0].textContent, 'keep-pres');
    assert.equal(focusedInput.value, 'typing');
    assert.equal(chk.checked, true);
    assert.equal(chk.disabled, true);
    assert.equal(txtIn.value, 'v2');
    assert.equal(ta.value, 'new-ta');
    assert.equal(ta.disabled, true);
    assert.equal(btn.disabled, true);
    assert.equal(sel.disabled, true);
    assert.equal(cselectInner.value, 'b');
    assert.equal(cselectLabel.textContent, '');
    domMorph.morphChildren(new FakeElement('DIV', {}, [cselectWrap]), new FakeElement('DIV', {}, [new FakeSelect('SELECT', { id: 'cs1' }, [new FakeOption('OPTION', { value: 'a' }, [new FakeNode(3, 'A')])])]));
    assert.equal(textNode.textContent, 'world');
    assert.equal(target.childNodes.includes(glider), true);
    assert.equal(target.childNodes.includes(leftover), false);

    // Focused textarea, unchanged classes, img without next src, input without value attr, textarea null textContent, nodeType mismatch
    global.document.activeElement = focusedTa;
    const nullTa = new FakeTextarea('TEXTAREA', { id: 'ta1' });
    nullTa.textContent = null;
    domMorph.morphChildren(target, new FakeElement('DIV', {}, [
        new FakeElement('DIALOG', { id: 'dlg1', open: '' }),
        new FakeElement('DIV', { 'data-item-id': 'a', class: 'card updated is-loaded' }),
        new FakeElement('DIV', { 'data-item-id': 'b', class: 'added' }),
        new FakeImage('IMG', { id: 'img0' }),
        new FakeInput('INPUT', { id: 'txt1' }),
        new FakeTextarea('TEXTAREA', { id: 'ta-foc' }),
        nullTa
    ]), { preservedClasses: ['keep-me'] });
    assert.equal(focusedTa.textContent, 'server-ta');
    assert.equal(txtIn.value, '');

    // Unkeyed mismatch (different nodeType / different tagName / keyed-vs-unkeyed) & morphElementFromHtml
    const box = new FakeElement('DIV', {}, [new FakeNode(3, 't')]);
    domMorph.morphChildren(box, new FakeElement('DIV', {}, [new FakeElement('B')]));
    assert.equal(box.childNodes[0].tagName, 'B');
    const box2 = new FakeElement('DIV', {}, [new FakeElement('SPAN')]);
    domMorph.morphChildren(box2, new FakeElement('DIV', {}, [new FakeElement('EM')]));
    assert.equal(box2.childNodes[0].tagName, 'EM');
    const box3 = new FakeElement('DIV', {}, [new FakeElement('DIV', { id: 'k1' })]);
    domMorph.morphChildren(box3, new FakeElement('DIV', {}, [new FakeElement('DIV')]));
    assert.equal(box3.childNodes[0].id, '');

    // Empty container uses innerHTML directly; non-empty container morphs via template
    const emptyHost = new FakeElement('DIV');
    domMorph.morphElementFromHtml(emptyHost, '<span>raw</span>');
    assert.equal(emptyHost.innerHTML, '<span>raw</span>');

    const filledHost = new FakeElement('DIV', {}, [new FakeElement('SPAN', { id: 'from-html' }, [new FakeNode(3, 'old')])]);
    domMorph.morphElementFromHtml(filledHost, 'updated');
    assert.equal(filledHost.childNodes[0].childNodes[0].textContent, 'updated');

    // Progressive image preservation: optimized src + data-orig-src + data-prog-* survive Light-DOM morph
    const progImg = new FakeImage('IMG', {
        class: 'tp-vtl-thumb tp-prog-img is-loading', src: 'https://img.test/330px-a.jpg',
        'data-orig-src': 'https://img.test/500px-a.jpg', 'data-prog-img-bound': '1', 'data-safe-img-bound': '1', 'data-prog-failed': '0'
    });
    const progWrap = new FakeElement('DIV', {}, [progImg]);
    domMorph.morphChildren(progWrap, new FakeElement('DIV', {}, [new FakeImage('IMG', { class: 'tp-vtl-thumb', src: 'https://img.test/500px-a.jpg' })]));
    assert.equal(progImg.getAttribute('src'), 'https://img.test/330px-a.jpg');
    assert.equal(progImg.getAttribute('data-orig-src'), 'https://img.test/500px-a.jpg');
    assert.equal(progImg.getAttribute('data-prog-img-bound'), '1');
});
