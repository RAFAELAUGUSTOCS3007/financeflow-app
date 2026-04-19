import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import { createFinanceSlice, FinanceSlice } from "./finance-slice";
import { createUISlice, UISlice } from "./ui-slice";
import { createSyncSlice, SyncSlice } from "./sync-slice";
import { createBudgetSlice, BudgetSlice } from "./budget-slice";
import { createThemeSlice, ThemeSlice } from "./theme-slice";

// ─── Combined store ───────────────────────────────────────────────────────────

export type AppStore = FinanceSlice & UISlice & SyncSlice & BudgetSlice & ThemeSlice;

export const useAppStore = create<AppStore>()(
  subscribeWithSelector((...args) => ({
    ...createFinanceSlice(...args),
    ...createUISlice(...args),
    ...createSyncSlice(...args),
    ...createBudgetSlice(...args),
    ...createThemeSlice(...args),
  }))
);

// ─── Auto-persist finance data (debounced 800ms) ──────────────────────────────

let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let budgetSaveTimeout: ReturnType<typeof setTimeout> | null = null;

useAppStore.subscribe(
  (s) => ({ months: s.months, settings: s.settings, currentMonth: s.currentMonth, currentYear: s.currentYear }),
  () => {
    if (!useAppStore.getState().isLoaded) return;
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      useAppStore.getState().saveToStorage();
      useAppStore.getState().incrementPendingChanges();
    }, 800);
  },
  { equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
);

useAppStore.subscribe(
  (s) => s.budgets,
  () => {
    if (budgetSaveTimeout) clearTimeout(budgetSaveTimeout);
    budgetSaveTimeout = setTimeout(() => {
      useAppStore.getState().saveBudgets();
    }, 800);
  },
  { equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
);

// ─── Typed selectors ──────────────────────────────────────────────────────────

export const useFinanceStore = <T>(selector: (s: FinanceSlice) => T): T => useAppStore(selector);
export const useUIStore = <T>(selector: (s: UISlice) => T): T => useAppStore(selector);
export const useSyncStore = <T>(selector: (s: SyncSlice) => T): T => useAppStore(selector);
export const useBudgetStore = <T>(selector: (s: BudgetSlice) => T): T => useAppStore(selector);
export const useThemeStore = <T>(selector: (s: ThemeSlice) => T): T => useAppStore(selector);
