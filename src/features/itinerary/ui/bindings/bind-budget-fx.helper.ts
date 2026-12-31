import { currentLang, type BookedCostCurrency, type BookedCostStatus, type TripPlan } from '../../../../core';
import { buildSmartCountdownChecklist } from '../../domain/pre-trip-checklist.helper';
import { buildSmartPackingList } from '../../domain/packing-advisor.helper';
import { resolveTripExchangeRates } from '../../domain/budget-fx.helper';
import type { ItineraryViewElement } from '../itinerary-view.element';

export function bindBudgetFxAndChecklistControls(
    view: ItineraryViewElement,
    root: ParentNode,
    signal: AbortSignal
): void {
    // 1. Drawer 2-pill tab switch (Budget | Checklist)
    root.querySelectorAll<HTMLButtonElement>('[data-budget-drawer-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.dataset.budgetDrawerTab === 'checklist' ? 'checklist' : 'budget';
            root.querySelectorAll<HTMLButtonElement>('[data-budget-drawer-tab]').forEach(b => {
                const isAct = b.dataset.budgetDrawerTab === targetTab;
                b.classList.toggle('is-active', isAct);
                b.setAttribute('aria-selected', isAct ? 'true' : 'false');
            });
            const budgetPane = root.querySelector<HTMLElement>('[data-budget-drawer-panel="budget"]');
            const checkPane = root.querySelector<HTMLElement>('[data-budget-drawer-panel="checklist"]');
            if (budgetPane) budgetPane.hidden = targetTab !== 'budget';
            if (checkPane) checkPane.hidden = targetTab !== 'checklist';
        }, { signal });
    });

    // 2. Live FX rate inputs (CNY / USD -> VND)
    const bindFxInput = (selector: string, code: 'CNY' | 'USD') => {
        const input = root.querySelector<HTMLInputElement>(selector);
        input?.addEventListener('change', () => {
            if (!view._plan) return;
            const val = Number(input.value);
            if (!Number.isFinite(val) || val <= 0) return;
            const curRates = resolveTripExchangeRates(view._plan);
            const updated: TripPlan = {
                ...view._plan,
                updatedAt: new Date().toISOString(),
                exchangeRates: {
                    base: 'VND',
                    updatedAt: new Date().toISOString(),
                    rates: { ...curRates.rates, [code]: val }
                }
            };
            view.persistPlan(updated, ['budget']);
            view.renderView(selector, false, ['budget']);
        }, { signal });
    };
    bindFxInput('#tp-fx-cny', 'CNY');
    bindFxInput('#tp-fx-usd', 'USD');

    // 3. Add or Edit Booked Cost Item (Group 1)
    const bookedForm = root.querySelector<HTMLFormElement>('#tp-booked-add-form');
    bookedForm?.addEventListener('submit', e => {
        e.preventDefault();
        if (!view._plan) return;
        const editId = root.querySelector<HTMLInputElement>('#tp-booked-edit-id')?.value.trim() || '';
        const label = root.querySelector<HTMLInputElement>('#tp-booked-label')?.value.trim() || '';
        const amount = Number(root.querySelector<HTMLInputElement>('#tp-booked-amount')?.value || 0);
        const currency = (root.querySelector<HTMLSelectElement>('#tp-booked-currency')?.value || 'VND') as BookedCostCurrency;
        const status = (root.querySelector<HTMLSelectElement>('#tp-booked-status')?.value || 'booked') as BookedCostStatus;
        if (!label || !Number.isFinite(amount) || amount <= 0) return;
        const existing = view._plan.bookedCosts || [];
        const nextBooked = editId && existing.some(it => it.id === editId)
            ? existing.map(it => (it.id === editId ? { ...it, label, amount, currency, status } : it))
            : [...existing, { id: `bk-${Date.now()}`, label, amount, currency, status }];
        view.persistPlan({ ...view._plan, updatedAt: new Date().toISOString(), bookedCosts: nextBooked }, ['budget']);
        view.renderView('#tp-booked-label', false, ['budget']);
    }, { signal });

    // 3b. Inline Edit Trigger for Booked Cost Item
    root.querySelectorAll<HTMLButtonElement>('[data-booked-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
            const details = root.querySelector<HTMLDetailsElement>('#tp-booked-add-details');
            if (details) details.open = true;
            const editIdEl = root.querySelector<HTMLInputElement>('#tp-booked-edit-id');
            const labelEl = root.querySelector<HTMLInputElement>('#tp-booked-label');
            const amountEl = root.querySelector<HTMLInputElement>('#tp-booked-amount');
            const currEl = root.querySelector<HTMLSelectElement>('#tp-booked-currency');
            const statusEl = root.querySelector<HTMLSelectElement>('#tp-booked-status');
            if (editIdEl) editIdEl.value = btn.dataset.bookedEdit || '';
            if (labelEl) labelEl.value = btn.dataset.bookedLabel || '';
            if (amountEl) amountEl.value = btn.dataset.bookedAmount || '';
            if (currEl) currEl.value = btn.dataset.bookedCurrency || 'VND';
            if (statusEl) statusEl.value = btn.dataset.bookedStatus || 'booked';
            labelEl?.focus();
        }, { signal });
    });

    // 4. Remove Booked Cost Item
    root.querySelectorAll<HTMLButtonElement>('[data-booked-remove]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!view._plan) return;
            const id = btn.dataset.bookedRemove;
            const nextBooked = (view._plan.bookedCosts || []).filter(item => item.id !== id);
            view.persistPlan({ ...view._plan, updatedAt: new Date().toISOString(), bookedCosts: nextBooked }, ['budget']);
            view.renderView(undefined, false, ['budget']);
        }, { signal });
    });

    // 5. Toggle Exclude Unbooked Hotels in Part B
    root.querySelector<HTMLInputElement>('#tp-toggle-excl-hotels')?.addEventListener('change', e => {
        if (!view._plan) return;
        const isChecked = (e.target as HTMLInputElement).checked;
        view.persistPlan({ ...view._plan, updatedAt: new Date().toISOString(), excludeUnbookedHotelsInBudget: isChecked }, ['budget']);
        view.renderView('#tp-toggle-excl-hotels', false, ['budget']);
    }, { signal });

    // 6. Add Custom Checklist Item
    root.querySelector<HTMLFormElement>('#tp-checklist-add-form')?.addEventListener('submit', e => {
        e.preventDefault();
        if (!view._plan) return;
        const input = root.querySelector<HTMLInputElement>('#tp-checklist-new-text');
        const text = input?.value.trim() || '';
        if (!text) return;
        const baseList = buildSmartCountdownChecklist(view._plan, currentLang());
        const nextList = [
            ...baseList,
            { id: `ck-custom-${Date.now()}`, text, done: false, priority: 'high' as const, status: 'todo' as const }
        ];
        view.persistPlan({ ...view._plan, updatedAt: new Date().toISOString(), checklist: nextList }, ['budget']);
        view.renderView('#tp-checklist-new-text', false, ['budget']);
    }, { signal });
}

export function bindPackingCheckboxes(
    view: ItineraryViewElement,
    root: HTMLElement,
    signal: AbortSignal
): void {
    root.querySelectorAll<HTMLInputElement>('[data-pack-id]').forEach(input => {
        input.addEventListener('change', () => {
            if (!view._plan) return;
            const id = input.dataset.packId;
            const current = buildSmartPackingList(view._plan, currentLang());
            const nextPacking = current.map(item => (item.id === id ? { ...item, packed: input.checked } : item));
            view.persistPlan({ ...view._plan, updatedAt: new Date().toISOString(), packingList: nextPacking }, ['sources']);
            view.renderView(`[data-pack-id="${id}"]`, false, ['sources']);
        }, { signal });
    });
}
