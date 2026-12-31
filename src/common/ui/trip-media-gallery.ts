import { BaseElement, defineElement } from '../../core';
import {
    getTopicPlaceholderDataUri, isFallbackDataUri, normalizeMediaTopic, type MediaTopic
} from './image-fallback.helper';
import {
    getImageLoadTimeoutMs, getImageQualityMode, isFailedImageUrl, isTimedOutImageUrl,
    markFailedImageUrl, markTimedOutImageUrl
} from './image-progressive-loader';
import {
    renderTripMediaGallery, resolveGalleryImageUrl, sanitizeGalleryImages,
    type MediaGalleryState, type TripMediaGalleryOptions
} from './trip-media-gallery.renderer';
import { setHostSkeletonVisible } from './trip-skeleton-player';

export { renderTripMediaGallery, type MediaGalleryState, type TripMediaGalleryOptions };

interface SlideRuntime { rawUrl: string; optimizedUrl: string; status: MediaGalleryState; timer: ReturnType<typeof setTimeout> | null; }

export class TripMediaGalleryElement extends BaseElement {
    static readonly observedAttributes = ['images-json', 'topic', 'active-index', 'timeout-ms', 'no-photo-label'];
    private _slides: SlideRuntime[] = [];
    private _activeIdx = 0;
    private _state: MediaGalleryState = 'loading';
    private _boundSlidesAbort: AbortController | null = null;
    private _touchStartX: number | null = null;

    protected override onMount(): void {
        this.listen(this, 'click', ev => {
            const target = ev.target as HTMLElement | null;
            if (!target) return;
            if (target.closest('[data-mg-prev]')) { ev.stopPropagation(); this.stepSlide(-1); return; }
            if (target.closest('[data-mg-next]')) { ev.stopPropagation(); this.stepSlide(1); return; }
            const thumbBtn = target.closest<HTMLButtonElement>('[data-mg-thumb-idx]');
            if (thumbBtn) { ev.stopPropagation(); this.selectSlide(Number(thumbBtn.dataset.mgThumbIdx || 0)); }
        });
        this.listen(this, 'touchstart', ev => { this._touchStartX = (ev as TouchEvent).touches?.[0]?.clientX ?? null; }, { passive: true });
        this.listen(this, 'touchend', ev => {
            if (this._touchStartX === null) return;
            const deltaX = ((ev as TouchEvent).changedTouches?.[0]?.clientX ?? this._touchStartX) - this._touchStartX;
            this._touchStartX = null;
            if (Math.abs(deltaX) >= 40) this.stepSlide(deltaX < 0 ? 1 : -1);
        }, { passive: true });
        this.initializeSlides();
    }

    protected override onUnmount(): void { this.clearAllTimers(); this._boundSlidesAbort?.abort(); this._boundSlidesAbort = null; }

    attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null): void {
        if (oldVal === newVal || !this.isMounted) return;
        if (name === 'active-index') { this.selectSlide(Number(newVal || 0)); return; }
        if (name === 'no-photo-label') { this.patchText('.tp-mg-fallback-text', newVal || ''); return; }
        if (name === 'images-json' || name === 'topic' || name === 'timeout-ms') this.initializeSlides();
    }

    public getState(): MediaGalleryState { return this._state; }
    public getTopic(): MediaTopic { return normalizeMediaTopic(this.getAttribute('topic')); }
    public getVisibleSlideCount(): number { return this._slides.filter(s => s.status !== 'fallback').length; }
    public markSlideFailed(idx: number): void { this.handleSlideFailure(idx, false); }
    public reloadFromPreferences(): void { if (this.isMounted) this.initializeSlides(); }

    private resolveTimeoutMs(): number {
        const attrVal = Number(this.getAttribute('timeout-ms') || 0);
        return Number.isFinite(attrVal) && attrVal > 0 ? attrVal : getImageLoadTimeoutMs();
    }

    private parseUrls(): string[] {
        try {
            const parsed = JSON.parse(this.getAttribute('images-json') || '[]');
            return Array.isArray(parsed) ? sanitizeGalleryImages(parsed.map(String), Math.max(1, Number(this.getAttribute('max-thumbs') || 4))) : [];
        } catch { return []; }
    }

    private clearAllTimers(): void {
        for (const s of this._slides) { if (s.timer !== null) { clearTimeout(s.timer); s.timer = null; } }
    }

    private initializeSlides(): void {
        this.clearAllTimers();
        this._boundSlidesAbort?.abort();
        this._boundSlidesAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const signal = this._boundSlidesAbort?.signal;
        const variant = (this.getAttribute('variant') || 'popup') as 'popup' | 'dialog' | 'card';
        const urls = this.parseUrls();
        const topic = this.getTopic();
        if (urls.length === 0 || getImageQualityMode() === 'text_only') {
            this._slides = [];
            this.applyFallbackState(topic);
            return;
        }
        const timeoutMs = this.resolveTimeoutMs();
        this._slides = urls.map(rawUrl => {
            const isPreFailed = isFailedImageUrl(rawUrl) || isTimedOutImageUrl(rawUrl);
            return { rawUrl, optimizedUrl: resolveGalleryImageUrl(rawUrl, variant), status: isPreFailed ? 'fallback' : 'loading', timer: null };
        });
        const requestedIdx = Number(this.getAttribute('active-index') || 0);
        this._activeIdx = ((requestedIdx % this._slides.length) + this._slides.length) % this._slides.length;
        if (this._slides[this._activeIdx].status === 'fallback') {
            const firstAlive = this._slides.findIndex(s => s.status !== 'fallback');
            if (firstAlive < 0) { this.applyFallbackState(topic); return; }
            this._activeIdx = firstAlive;
        }

        this.setGalleryState('loading');
        const mainImg = this.querySelector<HTMLImageElement>('[data-mg-main]');
        if (mainImg) {
            const activeSlide = this._slides[this._activeIdx];
            if (mainImg.getAttribute('src') !== activeSlide.optimizedUrl) mainImg.src = activeSlide.optimizedUrl;
            mainImg.addEventListener('load', () => this.handleSlideLoad(this._activeIdx, mainImg), signal ? { signal } : undefined);
            mainImg.addEventListener('error', () => this.handleSlideFailure(this._activeIdx, false), signal ? { signal } : undefined);
            if (mainImg.complete) {
                if (mainImg.naturalWidth > 0 && !isFallbackDataUri(mainImg.getAttribute('src') || mainImg.src || '')) {
                    this.handleSlideLoad(this._activeIdx, mainImg);
                } else if (mainImg.naturalWidth === 0 && mainImg.getAttribute('src')) {
                    this.handleSlideFailure(this._activeIdx, false);
                }
            }
        }

        this._slides.forEach((slide, idx) => {
            const thumbBtn = this.querySelector<HTMLButtonElement>(`[data-mg-thumb-idx="${idx}"]`);
            const thumbImg = this.querySelector<HTMLImageElement>(`[data-mg-thumb-img="${idx}"]`);
            if (slide.status === 'fallback') { if (thumbBtn) thumbBtn.hidden = true; return; }
            if (thumbImg) {
                if (thumbImg.getAttribute('src') !== slide.optimizedUrl) thumbImg.src = slide.optimizedUrl;
                thumbImg.addEventListener('load', () => this.handleSlideLoad(idx, thumbImg), signal ? { signal } : undefined);
                thumbImg.addEventListener('error', () => this.handleSlideFailure(idx, false), signal ? { signal } : undefined);
                if (thumbImg.complete && thumbImg.naturalWidth > 0 && !isFallbackDataUri(thumbImg.getAttribute('src') || thumbImg.src || '')) {
                    this.handleSlideLoad(idx, thumbImg);
                }
            }
            if (slide.status === 'loading' && (idx === this._activeIdx || Boolean(thumbImg))) {
                this.armSlideTimeout(idx, timeoutMs);
            }
        });
        this.syncVisualState();
    }

    private armSlideTimeout(idx: number, timeoutMs: number): void {
        const slide = this._slides[idx];
        if (!slide || slide.status !== 'loading' || slide.timer !== null) return;
        slide.timer = setTimeout(() => {
            slide.timer = null;
            if (slide.status !== 'loading') return;
            markTimedOutImageUrl(slide.rawUrl);
            this.handleSlideFailure(idx, true);
        }, timeoutMs);
    }

    private handleSlideLoad(idx: number, img: HTMLImageElement): void {
        const slide = this._slides[idx];
        if (!slide || slide.status === 'fallback') return;
        const srcVal = (img.getAttribute('src') || img.src || '').trim();
        if (!srcVal || isFallbackDataUri(srcVal)) return;
        if (img.naturalWidth === 0) { this.handleSlideFailure(idx, false); return; }
        if (slide.timer !== null) { clearTimeout(slide.timer); slide.timer = null; }
        slide.status = 'loaded';
        const thumbBtn = this.querySelector<HTMLButtonElement>(`[data-mg-thumb-idx="${idx}"]`);
        if (thumbBtn) { thumbBtn.classList.remove('tp-img-skeleton'); thumbBtn.dataset.thumbState = 'loaded'; thumbBtn.hidden = false; setHostSkeletonVisible(thumbBtn, false, 'thumb'); }
        if (idx === this._activeIdx || this._slides[this._activeIdx]?.status !== 'loaded') {
            this._activeIdx = idx;
            this.syncMainImage(slide, false);
        }
        this.setGalleryState('loaded');
        this.syncVisualState();
    }

    private handleSlideFailure(idx: number, isTimeout: boolean): void {
        const slide = this._slides[idx];
        if (!slide || slide.status === 'fallback') return;
        if (slide.timer !== null) { clearTimeout(slide.timer); slide.timer = null; }
        slide.status = 'fallback';
        if (!isTimeout) markFailedImageUrl(slide.rawUrl);
        const thumbBtn = this.querySelector<HTMLButtonElement>(`[data-mg-thumb-idx="${idx}"]`);
        if (thumbBtn) { thumbBtn.hidden = true; thumbBtn.classList.remove('tp-img-skeleton'); thumbBtn.dataset.thumbState = 'fallback'; setHostSkeletonVisible(thumbBtn, false, 'thumb'); }

        const aliveLoaded = this._slides.findIndex(s => s.status === 'loaded');
        const aliveAny = this._slides.findIndex(s => s.status !== 'fallback');
        if (aliveAny < 0) {
            this.applyFallbackState(this.getTopic());
            this.dispatchEvent?.(new CustomEvent('tp:gallery-slide-failed', { bubbles: true, detail: { failedIdx: idx, activeIdx: -1, validCount: 0 } }));
            return;
        }
        const isActiveFailed = this._activeIdx === idx;
        if (isActiveFailed) {
            this._activeIdx = aliveLoaded >= 0 ? aliveLoaded : aliveAny;
            this.syncMainImage(this._slides[this._activeIdx], false);
        }
        if (aliveLoaded >= 0) this.setGalleryState('loaded');
        this.syncVisualState();
        this.dispatchEvent?.(new CustomEvent('tp:gallery-slide-failed', { bubbles: true, detail: { failedIdx: idx, activeIdx: this._activeIdx, validCount: this.getVisibleSlideCount() } }));
        if (isActiveFailed) this.dispatchEvent?.(new CustomEvent('tp:gallery-index', { bubbles: true, detail: this._activeIdx }));
    }

    private applyFallbackState(topic: MediaTopic): void {
        this.clearAllTimers();
        this.setGalleryState('fallback');
        const stage = this.querySelector<HTMLElement>('[data-mg-stage]');
        if (stage) { stage.classList.remove('tp-img-skeleton'); stage.classList.add('is-fallback'); stage.setAttribute('aria-busy', 'false'); setHostSkeletonVisible(stage, false); }
        const mainImg = this.querySelector<HTMLImageElement>('[data-mg-main]');
        if (mainImg) {
            const uri = getTopicPlaceholderDataUri(topic);
            if (mainImg.getAttribute('src') !== uri) mainImg.src = uri;
            mainImg.classList.remove('is-loading');
            mainImg.classList.add('is-fallback', 'is-loaded', 'is-instant');
            mainImg.dataset.topicPlaceholder = topic;
        }
        const caption = this.querySelector<HTMLElement>('[data-mg-fallback-caption]');
        if (caption) caption.hidden = false;
        const thumbs = this.querySelector<HTMLElement>('[data-mg-thumbs]');
        if (thumbs) thumbs.hidden = true;
        this.querySelectorAll<HTMLElement>('[data-mg-prev], [data-mg-next], [data-mg-count]').forEach(el => { el.hidden = true; });
    }

    private syncMainImage(slide: SlideRuntime, isInstant: boolean): void {
        const stage = this.querySelector<HTMLElement>('[data-mg-stage]');
        const mainImg = this.querySelector<HTMLImageElement>('[data-mg-main]');
        const caption = this.querySelector<HTMLElement>('[data-mg-fallback-caption]');
        if (caption) caption.hidden = true;
        if (!mainImg) return;
        delete mainImg.dataset.topicPlaceholder;
        mainImg.classList.remove('is-fallback');
        if (mainImg.getAttribute('src') !== slide.optimizedUrl) mainImg.src = slide.optimizedUrl;
        if (slide.status === 'loaded') {
            mainImg.classList.remove('is-loading');
            mainImg.classList.add('is-loaded');
            if (isInstant) mainImg.classList.add('is-instant'); else mainImg.classList.remove('is-instant');
            stage?.classList.remove('tp-img-skeleton', 'is-fallback');
            stage?.setAttribute('aria-busy', 'false');
            setHostSkeletonVisible(stage, false);
        } else {
            mainImg.classList.remove('is-loaded', 'is-instant');
            mainImg.classList.add('is-loading');
            stage?.classList.add('tp-img-skeleton');
            stage?.classList.remove('is-fallback');
            stage?.setAttribute('aria-busy', 'true');
            setHostSkeletonVisible(stage, true);
        }
    }

    private syncVisualState(): void {
        if (this._state === 'fallback') return;
        const validIndices = this._slides.map((s, i) => (s.status !== 'fallback' ? i : -1)).filter(i => i >= 0);
        const shouldShowMulti = validIndices.length > 1;
        const isThumbsHidden = this.getAttribute('data-hide-thumbs') === '1';
        const thumbs = this.querySelector<HTMLElement>('[data-mg-thumbs]');
        if (thumbs) thumbs.hidden = isThumbsHidden || !shouldShowMulti;
        this.querySelectorAll<HTMLElement>('[data-mg-prev], [data-mg-next], [data-mg-count]').forEach(el => { el.hidden = !shouldShowMulti; });
        const visiblePos = Math.max(1, validIndices.indexOf(this._activeIdx) + 1);
        const countEl = this.querySelector<HTMLElement>('[data-mg-count]');
        if (countEl && shouldShowMulti) {
            this.patchText(countEl, `${visiblePos}/${validIndices.length}`);
        }
        this.querySelectorAll<HTMLButtonElement>('[data-mg-thumb-idx]').forEach(btn => {
            const idx = Number(btn.dataset.mgThumbIdx || 0);
            btn.hidden = this._slides[idx]?.status === 'fallback';
            const isActive = idx === this._activeIdx;
            btn.classList.toggle('is-active', isActive);
            btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    }

    private setGalleryState(next: MediaGalleryState): void {
        this._state = next;
        this.setAttribute('state', next);
        this.setAttribute('aria-busy', next === 'loading' ? 'true' : 'false');
    }

    public selectSlide(targetIdx: number): void {
        const slide = this._slides[targetIdx];
        if (this._state === 'fallback' || !slide || slide.status === 'fallback') return;
        this._activeIdx = targetIdx;
        this.syncMainImage(slide, slide.status === 'loaded');
        if (slide.status === 'loading') {
            const mainImg = this.querySelector<HTMLImageElement>('[data-mg-main]');
            const src = mainImg ? (mainImg.getAttribute('src') || mainImg.src || '') : '';
            if (mainImg?.complete && mainImg.naturalWidth > 0 && !isFallbackDataUri(src)) this.handleSlideLoad(targetIdx, mainImg);
            else this.armSlideTimeout(targetIdx, this.resolveTimeoutMs());
        }
        this.syncVisualState();
        this.dispatchEvent(new CustomEvent('tp:gallery-index', { bubbles: true, detail: targetIdx }));
    }

    private stepSlide(delta: number): void {
        const validIndices = this._slides.map((s, i) => (s.status !== 'fallback' ? i : -1)).filter(i => i >= 0);
        if (validIndices.length <= 1) return;
        const curPos = Math.max(0, validIndices.indexOf(this._activeIdx));
        this.selectSlide(validIndices[((curPos + delta) % validIndices.length + validIndices.length) % validIndices.length]);
    }
}

export function registerTripMediaGallery(): void { defineElement('trip-media-gallery', TripMediaGalleryElement); }
