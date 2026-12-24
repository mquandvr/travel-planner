import { BaseElement, currentLang, defineElement } from '../../../../core';
import { formatCompactLocalClock, formatLocalClockNote, formatMapLocalClock } from '../../domain/timezone-hours.helper';

export class LiveClockElement extends BaseElement {
    static readonly observedAttributes = ['destination', 'variant'];

    protected override onMount(): void {
        this.syncClock();
        this.setIntervalSafe(() => this.syncClock(), 30000);
    }

    protected override onReconnect(): void {
        this.syncClock();
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncClock();
    }

    public syncClock(): void {
        const destination = this.getAttribute('destination') || '';
        if (!destination) return;
        const lang = currentLang();
        const variant = this.getAttribute('variant') || 'header';
        const display = variant === 'map'
            ? formatMapLocalClock(destination, lang)
            : formatCompactLocalClock(destination, lang);
        const note = formatLocalClockNote(destination, lang);
        this.patchText(this, display);
        this.toggleAttr(this, 'title', Boolean(note), note);
    }
}

export function registerLiveClock(): void {
    defineElement('live-clock', LiveClockElement);
}
