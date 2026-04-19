import { StateCreator } from "zustand";
import { SecureStorage } from "../secure-storage";

// ─── Types (re-exported from here — screens import from store, not context) ───

export type PaymentMethod =
  | "Pix / Dinheiro"
  | "Débito"
  | "Crédito"
  | "Transferência"
  | "Outros";

export type TransactionCategory =
  | "🍗 Alimentação"
  | "🔋 Saúde e Bem-estar"
  | "💪 Academia"
  | "🧾 Contas"
  | "🚗 Transporte"
  | "🎮 Lazer"
  | "🛍️ Compras"
  | "📚 Educação"
  | "🏠 Moradia"
  | "💊 Farmácia"
  | "🐾 Pet"
  | "Outros";

export interface Income {
  id: string;
  name: string;
  value: number;
  month: number;
  year: number;
}

export interface VariableExpense {
  id: string;
  category: TransactionCategory;
  paymentMethod: PaymentMethod;
  value: number;
  date: string;
  isEssential: boolean;
  month: number;
  year: number;
  description?: string;
}

export interface FixedExpense {
  id: string;
  name: string;
  plannedValue: number;
  actualValue?: number;
  paidDate?: string;
  isPaid: boolean;
  month: number;
  year: number;
}

export interface Reservation {
  id: string;
  type: "emergency" | "goal";
  value: number;
  month: number;
  year: number;
}

export interface UserSettings {
  name: string;
  pronouns: string;
  goalName: string;
  goalTarget: number;
  emergencyFundTarget: number;
  theme: "light" | "dark" | "system";
  creditLimit?: number;
}

export interface MonthData {
  month: number;
  year: number;
  incomes: Income[];
  variableExpenses: VariableExpense[];
  fixedExpenses: FixedExpense[];
  reservations: Reservation[];
  previousMonthCredit: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function generateId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

function ensureMonth(months: MonthData[], month: number, year: number): MonthData[] {
  if (months.some((m) => m.month === month && m.year === year)) return months;
  return [
    ...months,
    { month, year, incomes: [], variableExpenses: [], fixedExpenses: [], reservations: [], previousMonthCredit: 0 },
  ];
}

// ─── Initial data ─────────────────────────────────────────────────────────────

const INITIAL_SETTINGS: UserSettings = {
  name: "Rafael",
  pronouns: "Masculinos",
  goalName: "Minha Meta",
  goalTarget: 25652.5,
  emergencyFundTarget: 86221.7,
  theme: "system",
  creditLimit: 5000,
};

const MARCH_INCOMES: Income[] = [
  { id: generateId(), name: "Adiantamento salarial Caique", value: 2680.62, month: 3, year: 2026 },
  { id: generateId(), name: "Bonificação Caique", value: 6574.23, month: 3, year: 2026 },
  { id: generateId(), name: "Salário Caique", value: 2034.43, month: 3, year: 2026 },
  { id: generateId(), name: "Salário Bia", value: 5427.38, month: 3, year: 2026 },
  { id: generateId(), name: "Containner", value: 175, month: 3, year: 2026 },
];

const MARCH_VARIABLE: VariableExpense[] = [
  { id: generateId(), category: "🔋 Saúde e Bem-estar", paymentMethod: "Pix / Dinheiro", value: 290, date: "2026-03-02", isEssential: true, month: 3, year: 2026 },
  { id: generateId(), category: "💪 Academia", paymentMethod: "Pix / Dinheiro", value: 90, date: "2026-03-02", isEssential: false, month: 3, year: 2026 },
  { id: generateId(), category: "🍗 Alimentação", paymentMethod: "Pix / Dinheiro", value: 29, date: "2026-03-09", isEssential: false, month: 3, year: 2026 },
  { id: generateId(), category: "🧾 Contas", paymentMethod: "Pix / Dinheiro", value: 139.79, date: "2026-03-09", isEssential: true, month: 3, year: 2026 },
  { id: generateId(), category: "🍗 Alimentação", paymentMethod: "Pix / Dinheiro", value: 19.22, date: "2026-03-12", isEssential: true, month: 3, year: 2026 },
  { id: generateId(), category: "🍗 Alimentação", paymentMethod: "Pix / Dinheiro", value: 30.38, date: "2026-03-16", isEssential: true, month: 3, year: 2026 },
  { id: generateId(), category: "Outros", paymentMethod: "Pix / Dinheiro", value: 15.64, date: "2026-03-16", isEssential: false, month: 3, year: 2026 },
  { id: generateId(), category: "🍗 Alimentação", paymentMethod: "Pix / Dinheiro", value: 13.5, date: "2026-03-17", isEssential: false, month: 3, year: 2026 },
  { id: generateId(), category: "🍗 Alimentação", paymentMethod: "Pix / Dinheiro", value: 25.48, date: "2026-03-17", isEssential: false, month: 3, year: 2026 },
  { id: generateId(), category: "🔋 Saúde e Bem-estar", paymentMethod: "Pix / Dinheiro", value: 34.21, date: "2026-03-17", isEssential: true, month: 3, year: 2026 },
  { id: generateId(), category: "🔋 Saúde e Bem-estar", paymentMethod: "Pix / Dinheiro", value: 31.45, date: "2026-03-18", isEssential: true, month: 3, year: 2026 },
  { id: generateId(), category: "Outros", paymentMethod: "Pix / Dinheiro", value: 4.99, date: "2026-03-18", isEssential: true, month: 3, year: 2026 },
];

const MARCH_FIXED: FixedExpense[] = [
  { id: generateId(), name: "Aluguel", plannedValue: 1000, actualValue: 1000, paidDate: "2026-03-19", isPaid: true, month: 3, year: 2026 },
  { id: generateId(), name: "Luz", plannedValue: 350, actualValue: 327.36, paidDate: "2026-03-02", isPaid: true, month: 3, year: 2026 },
  { id: generateId(), name: "Internet", plannedValue: 120, actualValue: 108.08, paidDate: "2026-03-12", isPaid: true, month: 3, year: 2026 },
  { id: generateId(), name: "Condomínio", plannedValue: 350, isPaid: false, month: 3, year: 2026 },
  { id: generateId(), name: "IPVA", plannedValue: 251.24, actualValue: 251.24, paidDate: "2026-03-02", isPaid: true, month: 3, year: 2026 },
  { id: generateId(), name: "IPTU", plannedValue: 81.97, actualValue: 81.97, paidDate: "2026-03-02", isPaid: true, month: 3, year: 2026 },
  { id: generateId(), name: "Terapia", plannedValue: 750, actualValue: 750, paidDate: "2026-03-19", isPaid: true, month: 3, year: 2026 },
  { id: generateId(), name: "Selma", plannedValue: 320, actualValue: 310, paidDate: "2026-03-19", isPaid: true, month: 3, year: 2026 },
  { id: generateId(), name: "Acupuntura", plannedValue: 120, isPaid: false, month: 3, year: 2026 },
  { id: generateId(), name: "DAS", plannedValue: 86.05, isPaid: false, month: 3, year: 2026 },
  { id: generateId(), name: "Fatura C", plannedValue: 2000, actualValue: 1894.09, paidDate: "2026-03-02", isPaid: true, month: 3, year: 2026 },
  { id: generateId(), name: "Fatura B", plannedValue: 0, isPaid: false, month: 3, year: 2026 },
];

const INITIAL_MONTHS: MonthData[] = [
  { month: 3, year: 2026, incomes: MARCH_INCOMES, variableExpenses: MARCH_VARIABLE, fixedExpenses: MARCH_FIXED, reservations: [], previousMonthCredit: 0 },
];

// ─── Slice interface ───────────────────────────────────────────────────────────

export interface FinanceSlice {
  // State
  settings: UserSettings;
  months: MonthData[];
  currentMonth: number;
  currentYear: number;
  isLoaded: boolean;

  // Computed (derived selectors — use useFinanceSelectors hook instead)
  // Actions
  loadFromStorage: () => Promise<void>;
  saveToStorage: () => Promise<void>;
  resetState: () => void;
  setCurrentMonth: (month: number, year: number) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  loadState: (state: Partial<FinanceSlice>) => void;

  // Income
  addIncome: (income: Income) => void;
  updateIncome: (income: Income) => void;
  deleteIncome: (id: string) => void;

  // Variable expenses
  addVariableExpense: (expense: VariableExpense) => void;
  updateVariableExpense: (expense: VariableExpense) => void;
  deleteVariableExpense: (id: string) => void;

  // Fixed expenses
  addFixedExpense: (expense: FixedExpense) => void;
  updateFixedExpense: (expense: FixedExpense) => void;
  deleteFixedExpense: (id: string) => void;
  toggleFixedPaid: (id: string, actualValue?: number) => void;

  // Reservations
  addReservation: (reservation: Reservation) => void;
  deleteReservation: (id: string) => void;

  // Month utilities
  duplicatePrevMonth: (targetMonth: number, targetYear: number) => void;
}

const STORAGE_KEY = "@financeflow_data_v2";

// ─── Slice creator ────────────────────────────────────────────────────────────

export const createFinanceSlice: StateCreator<FinanceSlice, [], [], FinanceSlice> = (set, get) => ({
  // ── Initial state ──────────────────────────────────────────────────────────
  settings: INITIAL_SETTINGS,
  months: INITIAL_MONTHS,
  currentMonth: 3,
  currentYear: 2026,
  isLoaded: false,

  // ── Persistence ────────────────────────────────────────────────────────────
  loadFromStorage: async () => {
    try {
      const raw = await SecureStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        set({ ...saved, isLoaded: true });
      } else {
        set({ isLoaded: true });
      }
    } catch {
      set({ isLoaded: true });
    }
  },

  saveToStorage: async () => {
    const { settings, months, currentMonth, currentYear } = get();
    await SecureStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ settings, months, currentMonth, currentYear })
    );
  },

  loadState: (state) => set({ ...state, isLoaded: true }),

  resetState: () =>
    set({ settings: INITIAL_SETTINGS, months: INITIAL_MONTHS, currentMonth: 3, currentYear: 2026, isLoaded: true }),

  // ── Navigation ─────────────────────────────────────────────────────────────
  setCurrentMonth: (month, year) =>
    set((s) => ({ currentMonth: month, currentYear: year, months: ensureMonth(s.months, month, year) })),

  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

  // ── Income ─────────────────────────────────────────────────────────────────
  addIncome: (income) =>
    set((s) => ({
      months: ensureMonth(s.months, income.month, income.year).map((m) =>
        m.month === income.month && m.year === income.year
          ? { ...m, incomes: [...m.incomes, income] }
          : m
      ),
    })),

  updateIncome: (income) =>
    set((s) => ({
      months: s.months.map((m) =>
        m.month === income.month && m.year === income.year
          ? { ...m, incomes: m.incomes.map((i) => (i.id === income.id ? income : i)) }
          : m
      ),
    })),

  deleteIncome: (id) =>
    set((s) => ({ months: s.months.map((m) => ({ ...m, incomes: m.incomes.filter((i) => i.id !== id) })) })),

  // ── Variable expenses ──────────────────────────────────────────────────────
  addVariableExpense: (expense) =>
    set((s) => ({
      months: ensureMonth(s.months, expense.month, expense.year).map((m) =>
        m.month === expense.month && m.year === expense.year
          ? { ...m, variableExpenses: [...m.variableExpenses, expense] }
          : m
      ),
    })),

  updateVariableExpense: (expense) =>
    set((s) => ({
      months: s.months.map((m) =>
        m.month === expense.month && m.year === expense.year
          ? { ...m, variableExpenses: m.variableExpenses.map((e) => (e.id === expense.id ? expense : e)) }
          : m
      ),
    })),

  deleteVariableExpense: (id) =>
    set((s) => ({
      months: s.months.map((m) => ({ ...m, variableExpenses: m.variableExpenses.filter((e) => e.id !== id) })),
    })),

  // ── Fixed expenses ─────────────────────────────────────────────────────────
  addFixedExpense: (expense) =>
    set((s) => ({
      months: ensureMonth(s.months, expense.month, expense.year).map((m) =>
        m.month === expense.month && m.year === expense.year
          ? { ...m, fixedExpenses: [...m.fixedExpenses, expense] }
          : m
      ),
    })),

  updateFixedExpense: (expense) =>
    set((s) => ({
      months: s.months.map((m) =>
        m.month === expense.month && m.year === expense.year
          ? { ...m, fixedExpenses: m.fixedExpenses.map((e) => (e.id === expense.id ? expense : e)) }
          : m
      ),
    })),

  deleteFixedExpense: (id) =>
    set((s) => ({
      months: s.months.map((m) => ({ ...m, fixedExpenses: m.fixedExpenses.filter((e) => e.id !== id) })),
    })),

  toggleFixedPaid: (id, actualValue) =>
    set((s) => ({
      months: s.months.map((m) => ({
        ...m,
        fixedExpenses: m.fixedExpenses.map((e) =>
          e.id === id
            ? {
                ...e,
                isPaid: !e.isPaid,
                actualValue: actualValue ?? e.actualValue,
                paidDate: !e.isPaid ? new Date().toISOString().split("T")[0] : undefined,
              }
            : e
        ),
      })),
    })),

  // ── Reservations ───────────────────────────────────────────────────────────
  addReservation: (reservation) =>
    set((s) => ({
      months: ensureMonth(s.months, reservation.month, reservation.year).map((m) =>
        m.month === reservation.month && m.year === reservation.year
          ? { ...m, reservations: [...m.reservations, reservation] }
          : m
      ),
    })),

  deleteReservation: (id) =>
    set((s) => ({
      months: s.months.map((m) => ({ ...m, reservations: m.reservations.filter((r) => r.id !== id) })),
    })),

  // ── Utilities ──────────────────────────────────────────────────────────────
  duplicatePrevMonth: (targetMonth, targetYear) => {
    const { months } = get();
    let prevMonth = targetMonth - 1;
    let prevYear = targetYear;
    if (prevMonth === 0) { prevMonth = 12; prevYear = targetYear - 1; }
    const prev = months.find((m) => m.month === prevMonth && m.year === prevYear);
    if (!prev) return;

    const newFixed = prev.fixedExpenses.map((e) => ({ ...e, id: generateId(), month: targetMonth, year: targetYear, isPaid: false, actualValue: undefined, paidDate: undefined }));
    const newIncomes = prev.incomes.map((i) => ({ ...i, id: generateId(), month: targetMonth, year: targetYear }));

    set((s) => ({
      months: ensureMonth(s.months, targetMonth, targetYear).map((m) =>
        m.month === targetMonth && m.year === targetYear
          ? { ...m, fixedExpenses: newFixed, incomes: newIncomes }
          : m
      ),
    }));
  },
});
