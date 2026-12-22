import { escapeHtml, t } from '../core';

const LOADER_CSS = typeof CSSStyleSheet !== 'undefined' ? new CSSStyleSheet() : null;
LOADER_CSS?.replaceSync(`
:host {
    display: block;
}
.stage {
    box-sizing: border-box;
    width: 100%;
    padding: 1.1rem 1.2rem;
    border-radius: var(--radius-lg, 1rem);
    border: 1px solid var(--surface-200, #212936);
    background: var(--card-bg, #131820);
    color: var(--surface-900, #f3f6fa);
    box-shadow: var(--shadow-card);
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.55rem;
}
.title {
    margin: 0;
    font-size: 0.98rem;
    font-weight: 700;
}
.ring-wrap {
    width: min(14.5rem, 100%);
    padding: 0.25rem;
}
.scene {
    width: 100%;
    height: auto;
    display: block;
    overflow: visible;
}
.ring-progress {
    transition: stroke-dashoffset 420ms cubic-bezier(0.32, 0.72, 0, 1);
}

@keyframes wheel-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes smoke-puff {
    0% { opacity: 0.88; transform: translate(0, 0) scale(0.7); }
    60% { opacity: 0.55; transform: translate(-11px, -3px) scale(1.12); }
    100% { opacity: 0; transform: translate(-20px, -6px) scale(1.38); }
}
@keyframes wind-streak {
    0% { opacity: 0.78; transform: translateX(0); }
    100% { opacity: 0; transform: translateX(-16px); }
}
@keyframes treadmill { 0% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: 18; } }
@keyframes scroll-far { from { transform: translateX(0); } to { transform: translateX(-110px); } }
@keyframes scroll-near { from { transform: translateX(0); } to { transform: translateX(-110px); } }
@keyframes celestial-arc {
    0% { transform: translate(58px, 14px); opacity: 0; }
    12% { opacity: 1; }
    50% { transform: translate(0px, -10px); opacity: 1; }
    88% { opacity: 1; }
    100% { transform: translate(-58px, 14px); opacity: 0; }
}
@keyframes spin-reverse { from { transform: rotate(360deg); } to { transform: rotate(0deg); } }
@keyframes twinkle { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }

.wheel { transform-box: fill-box; transform-origin: center; animation: wheel-spin 0.4s linear infinite; }
.smoke-1 { transform-box: fill-box; transform-origin: center; animation: smoke-puff 0.75s ease-out infinite; }
.smoke-2 { transform-box: fill-box; transform-origin: center; animation: smoke-puff 0.75s ease-out 0.25s infinite; }
.smoke-3 { transform-box: fill-box; transform-origin: center; animation: smoke-puff 0.75s ease-out 0.5s infinite; }
.streak { animation: wind-streak 0.45s linear infinite; }
.treadmill-line { stroke-dasharray: 5 4; animation: treadmill 0.5s linear infinite; }
.bg-far { animation: scroll-far 8.5s linear infinite; }
.bg-near { animation: scroll-near 4.6s linear infinite; }
.celestial { animation: celestial-arc 7.5s linear infinite; }
.orbit-ccw { transform-box: fill-box; transform-origin: center; animation: spin-reverse 9s linear infinite; }
.star-twinkle { animation: twinkle 1.6s ease-in-out infinite; }
.sub {
    margin: 0;
    font-size: 0.84rem;
    color: var(--surface-500, #8f9cad);
}
:host([compact]) .stage {
    padding: 0.6rem 0.9rem;
    gap: 0.35rem;
    border-radius: var(--radius-md, 0.75rem);
}
:host([compact]) .title {
    font-size: 0.88rem;
}
:host([compact]) .ring-wrap {
    width: min(9.5rem, 100%);
    padding: 0.1rem;
}
:host([compact]) .sub {
    font-size: 0.78rem;
}

@media (prefers-reduced-motion: reduce) {
    .wheel, .smoke-1, .smoke-2, .smoke-3, .streak, .treadmill-line, .bg-far, .bg-near, .celestial, .orbit-ccw, .star-twinkle {
        animation: none !important;
    }
}
`);

function singleSuitcase(bodyColor: string, stripeColor: string, isLarge: boolean, tx: number): string {
    const w = isLarge ? 21 : 18;
    const h = isLarge ? 26 : 23;
    const rx = isLarge ? 5 : 4;
    const x = -w / 2;
    const y = -h - 4;
    return `
    <g transform="translate(${tx}, 0)">
        <ellipse cx="0" cy="0" rx="${isLarge ? 11 : 9.5}" ry="1.8" fill="var(--surface-400, #6b788a)" opacity="0.45"/>
        <path d="M-4.5,${y} L-4.5,${y - 6.5} L4.5,${y - 6.5} L4.5,${y}" fill="none" stroke="var(--surface-500, #8f9cad)" stroke-width="2" stroke-linecap="round"/>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${bodyColor}"/>
        <rect x="${x + 3.5}" y="${y + 4.5}" width="${w - 7}" height="3.6" rx="1.4" fill="${stripeColor}" opacity="0.92"/>
        <line x1="-3.5" y1="${y + 10.5}" x2="-3.5" y2="${y + h - 4}" stroke="var(--card-bg, #131820)" stroke-width="1.5" opacity="0.38"/>
        <line x1="3.5" y1="${y + 10.5}" x2="3.5" y2="${y + h - 4}" stroke="var(--card-bg, #131820)" stroke-width="1.5" opacity="0.38"/>
        <g class="wheel"><circle cx="-5.5" cy="-2.2" r="2.3" fill="var(--surface-900, #f3f6fa)"/><line x1="-5.5" y1="-3.7" x2="-5.5" y2="-0.7" stroke="var(--card-bg, #131820)" stroke-width="1.1"/></g>
        <g class="wheel"><circle cx="5.5" cy="-2.2" r="2.3" fill="var(--surface-900, #f3f6fa)"/><line x1="5.5" y1="-3.7" x2="5.5" y2="-0.7" stroke="var(--card-bg, #131820)" stroke-width="1.1"/></g>
    </g>`;
}

function skyLayer(isNight: boolean): string {
    if (isNight) {
        return `
        <g transform="translate(90, 36)">
            <circle class="star-twinkle" cx="-34" cy="-6" r="1.3" fill="#fde68a"/>
            <circle class="star-twinkle" cx="-8" cy="-14" r="1.2" fill="#93c5fd"/>
            <circle class="star-twinkle" cx="26" cy="-10" r="1.4" fill="#fde68a"/>
            <circle class="star-twinkle" cx="36" cy="4" r="1.1" fill="#e2e8f0"/>
            <g class="celestial">
                <circle cx="0" cy="0" r="13" fill="#fde68a" opacity="0.18"/>
                <path d="M-2,-9 A9,9 0 1,0 9,2 A7.2,7.2 0 1,1 -2,-9 Z" fill="#fde68a"/>
            </g>
        </g>`;
    }
    return `
    <g transform="translate(90, 36)">
        <g class="celestial">
            <circle cx="0" cy="0" r="15" fill="#fbbf24" opacity="0.22"/>
            <circle cx="0" cy="0" r="9.5" fill="#fbbf24"/>
        </g>
        <g class="bg-far" opacity="0.5">
            <path d="M-40,2 a7,7 0 0,1 12,-2 a9,9 0 0,1 16,1 a6,6 0 0,1 7,7 H-42 Z" fill="var(--surface-300, #2e3948)"/>
            <path d="M70,2 a7,7 0 0,1 12,-2 a9,9 0 0,1 16,1 a6,6 0 0,1 7,7 H68 Z" fill="var(--surface-300, #2e3948)"/>
        </g>
    </g>`;
}

const BASE_ELEMENT = typeof HTMLElement !== 'undefined' ? HTMLElement : (Object as unknown as typeof HTMLElement);

export class AppLoadingStage extends BASE_ELEMENT {
    private _pct = 28;
    private _customSub = '';
    private _customTitle = '';
    private _isBuilt = false;
    private _internals: ElementInternals | null = null;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        if (LOADER_CSS) shadow.adoptedStyleSheets = [LOADER_CSS];
        if (typeof this.attachInternals === 'function') {
            this._internals = this.attachInternals();
            this._internals.role = 'progressbar';
            this._internals.ariaValueMin = '0';
            this._internals.ariaValueMax = '100';
        }
    }

    public setProgress(pct: number, customSub?: string, customTitle?: string): void {
        this._pct = Math.max(0, Math.min(100, Math.round(pct)));
        if (typeof customSub === 'string') this._customSub = customSub;
        if (typeof customTitle === 'string') this._customTitle = customTitle;
        if (this._internals) this._internals.ariaValueNow = String(this._pct);
        if (!this._isBuilt) this.buildScene();
        this.updateScene();
    }

    public connectedCallback(): void {
        if (!this._isBuilt) this.buildScene();
        this.updateScene();
    }

    private buildScene(): void {
        if (!this.shadowRoot) return;
        this._isBuilt = true;
        const hour = new Date().getHours();
        const isNight = hour < 6 || hour >= 18;

        this.shadowRoot.innerHTML = `
            <div class="stage">
                <h3 class="title" id="ld-title">${escapeHtml(t('ux.bootTitle'))}</h3>
                <div class="ring-wrap">
                    <svg class="scene" viewBox="0 0 180 120" aria-hidden="true">
                        <defs>
                            <clipPath id="ld-clip"><circle cx="90" cy="60" r="43"/></clipPath>
                            <linearGradient id="ld-coral-peach" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stop-color="#f43f5e"/>
                                <stop offset="100%" stop-color="#fb923c"/>
                            </linearGradient>
                        </defs>
                        <g class="orbit-ccw">
                            <circle cx="90" cy="60" r="52" fill="none" stroke="var(--surface-300, #3b4759)" stroke-width="1.6" stroke-dasharray="4 6"/>
                            <path d="M90,5 L92.4,10.5 L87.6,10.5 Z" fill="#f43f5e"/>
                            <path d="M90,115 L92.4,109.5 L87.6,109.5 Z" fill="#fb923c"/>
                            <circle cx="38" cy="60" r="1.8" fill="var(--surface-400, #6b788a)"/>
                            <circle cx="142" cy="60" r="1.8" fill="var(--surface-400, #6b788a)"/>
                        </g>
                        <circle cx="90" cy="60" r="45" fill="var(--surface-100, #10141b)" stroke="var(--surface-200, #212936)" stroke-width="4.5"/>
                        <g clip-path="url(#ld-clip)">
                            ${skyLayer(isNight)}
                            <g transform="translate(-20, 80)">
                                <g class="bg-far" opacity="0.68">
                                    <path d="M0,0 L28,-32 L54,-6 L82,-36 L110,0 L138,-32 L164,-6 L192,-36 L220,0 L248,-32 L274,-6 L302,-36 L330,0 Z" fill="var(--surface-200, #212936)"/>
                                    <path d="M28,-32 L22,-25 L28,-27 L34,-25 Z M82,-36 L75,-28 L82,-30 L89,-28 Z M138,-32 L132,-25 L138,-27 L144,-25 Z M192,-36 L185,-28 L192,-30 L199,-28 Z M248,-32 L242,-25 L248,-27 L254,-25 Z M302,-36 L295,-28 L302,-30 L309,-28 Z" fill="#f8fafc" opacity="0.65"/>
                                </g>
                                <g class="bg-near" opacity="0.52">
                                    <path d="M0,0 L35,-20 L70,-4 L95,-22 L110,0 L145,-20 L180,-4 L205,-22 L220,0 L255,-20 L290,-4 L315,-22 L330,0 Z" fill="var(--surface-300, #2e3948)"/>
                                </g>
                            </g>
                            <line x1="54" y1="80" x2="126" y2="80" class="treadmill-line" stroke="var(--surface-400, #6b788a)" stroke-width="2" stroke-linecap="round"/>
                            <g transform="translate(90, 80)">
                                <circle class="smoke-1" cx="-25" cy="-8" r="3.2" fill="var(--surface-400, #6b788a)" opacity="0.65"/>
                                <circle class="smoke-2" cx="-28" cy="-14" r="2.5" fill="#f43f5e" opacity="0.58"/>
                                <circle class="smoke-3" cx="-24" cy="-4" r="2.2" fill="#fb923c" opacity="0.62"/>
                                <line class="streak" x1="-34" y1="-19" x2="-24" y2="-19" stroke="#f43f5e" stroke-width="1.6" stroke-linecap="round"/>
                                <line class="streak" x1="-32" y1="-12" x2="-23" y2="-12" stroke="#fb923c" stroke-width="1.4" stroke-linecap="round"/>
                                ${singleSuitcase('#f43f5e', '#ffe4e6', true, -11)}
                                ${singleSuitcase('#fb923c', '#fef3c7', false, 12)}
                            </g>
                        </g>
                        <circle id="ld-ring" class="ring-progress" cx="90" cy="60" r="45" fill="none"
                            stroke="url(#ld-coral-peach)" stroke-width="4.5" stroke-linecap="round"
                            stroke-dasharray="282.74" stroke-dashoffset="203" transform="rotate(-90 90 60)"/>
                    </svg>
                </div>
                <p class="sub" id="ld-sub"></p>
            </div>
        `;
    }

    private updateScene(): void {
        if (!this.shadowRoot) return;
        const pct = this._pct;
        const circ = 282.74;
        const titleEl = this.shadowRoot.getElementById('ld-title');
        const subEl = this.shadowRoot.getElementById('ld-sub');
        const ringEl = this.shadowRoot.getElementById('ld-ring');

        if (titleEl) titleEl.textContent = this._customTitle || t('ux.bootTitle');
        if (subEl) {
            subEl.textContent = this._customSub
                ? this._customSub
                : (pct >= 100
                    ? t('ux.bootDone')
                    : pct >= 50
                        ? t('ux.bootTogether100')
                        : t('ux.bootWait50'));
        }
        ringEl?.setAttribute('stroke-dashoffset', String((circ * (1 - pct / 100)).toFixed(2)));
    }
}

export function registerLoadingStage(): void {
    if (!customElements.get('app-loading-stage')) {
        customElements.define('app-loading-stage', AppLoadingStage);
    }
}
