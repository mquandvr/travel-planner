import { BaseElement, defineElement } from '../../../../core';

export class BudgetSummaryElement extends BaseElement {
    static readonly observedAttributes = ['amount', 'label', 'is-open', 'tooltip'];

    protected override onMount(): void {
        this.syncDisplay();
    }

    attributeChangedCallback(): void {
        if (this.isMounted) this.syncDisplay();
    }

    public syncDisplay(): void {
        const amount = this.getAttribute('amount') || '';
        const label = this.getAttribute('label') || '';
        const isOpen = this.getAttribute('is-open') === 'true';
        const tooltip = this.getAttribute('tooltip') || '';
        const buttonElement = this.querySelector<HTMLButtonElement>('#btn-toggle-budget-rail');
        if (buttonElement) {
            buttonElement.classList.toggle('is-open', isOpen);
            this.toggleAttr(buttonElement, 'aria-expanded', true, isOpen ? 'true' : 'false');
            if (tooltip) this.toggleAttr(buttonElement, 'title', true, tooltip);
        }
        const amountEl = this.querySelector<HTMLElement>('[data-bind="budget-amount"]');
        if (amountEl && amount) this.patchText(amountEl, amount);
        const labelEl = this.querySelector<HTMLElement>('[data-bind="budget-label"]');
        if (labelEl && label) this.patchText(labelEl, label);
    }
}

export function registerBudgetSummary(): void {
    defineElement('budget-summary', BudgetSummaryElement);
}
