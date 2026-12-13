import { CoreElement, defineElement, escapeHtml, t } from '../../../core';

export type StageState = 'pending' | 'running' | 'done';

export interface PipelineProgress {
    routeLabel: string;
    stages: [StageState, StageState, StageState];
}

export class PipelineStatusElement extends CoreElement {
    private _progress: PipelineProgress = {
        routeLabel: '',
        stages: ['running', 'pending', 'pending']
    };

    public setProgress(progress: PipelineProgress): void {
        this._progress = progress;
        this.renderView();
    }

    public refreshLanguage(): void {
        this.renderView();
    }

    protected template(): string {
        return this.buildMarkup();
    }

    protected onMount(): void {
        this.bindEvents();
    }

    private computePercent(): number {
        const [s1, s2, s3] = this._progress.stages;
        if (s3 === 'done') return 100;
        if (s3 === 'running') return 88;
        if (s2 === 'done') return 75;
        if (s2 === 'running') return 56;
        if (s1 === 'done') return 50;
        return 28;
    }

    private renderView(): void {
        this.innerHTML = this.buildMarkup();
        this.bindEvents();
        const stage = this.querySelector('app-loading-stage') as (HTMLElement & { setProgress?: (p: number) => void }) | null;
        stage?.setProgress?.(this.computePercent());
    }

    private statusLabel(state: StageState): string {
        if (state === 'done') return t('pipe.statusDone');
        if (state === 'running') return t('pipe.statusRunning');
        return t('pipe.statusPending');
    }

    private buildMarkup(): string {
        const items: Array<{ title: string; desc: string; state: StageState }> = [
            { title: t('pipe.step1Title'), desc: t('pipe.step1Desc'), state: this._progress.stages[0] },
            { title: t('pipe.step2Title'), desc: t('pipe.step2Desc'), state: this._progress.stages[1] },
            { title: t('pipe.step3Title'), desc: t('pipe.step3Desc'), state: this._progress.stages[2] }
        ];

        return `
        <section class="tp-pipe-card" aria-live="polite" aria-labelledby="tp-pipe-heading">
            <header class="tp-section-head">
                <span class="tp-eyebrow">${escapeHtml(t('pipe.eyebrow'))}</span>
                <h2 id="tp-pipe-heading">${escapeHtml(t('pipe.heading'))}</h2>
                ${this._progress.routeLabel ? `<p class="tp-lead">${escapeHtml(this._progress.routeLabel)}</p>` : ''}
            </header>

            <app-loading-stage id="el-pipe-loader" style="margin-bottom: 16px;"></app-loading-stage>

            <ol class="tp-pipe-list">
                ${items.map((item, idx) => `
                    <li class="tp-pipe-item is-${item.state}">
                        <span class="tp-pipe-dot" aria-hidden="true">${item.state === 'done' ? '✓' : idx + 1}</span>
                        <div class="tp-pipe-copy">
                            <div class="tp-pipe-row">
                                <strong>${escapeHtml(item.title)}</strong>
                                <span class="tp-pipe-badge is-${item.state}">${escapeHtml(this.statusLabel(item.state))}</span>
                            </div>
                            <p>${escapeHtml(item.desc)}</p>
                        </div>
                    </li>
                `).join('')}
            </ol>

            <div class="tp-pipe-footer">
                <button type="button" class="btn" id="btn-pipe-cancel">${escapeHtml(t('pipe.btnCancel'))}</button>
            </div>
        </section>`;
    }

    private bindEvents(): void {
        this.querySelector('#btn-pipe-cancel')?.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('tp:cancel-pipeline', { bubbles: true }));
        });
    }
}

export function registerPipelineStatusElement(): void {
    defineElement('tp-pipeline-status', PipelineStatusElement);
}
