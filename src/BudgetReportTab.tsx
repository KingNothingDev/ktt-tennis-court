import React, { useMemo, useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Edit3,
  Trash2,
  Check,
  X,
  Printer,
  TrendingUp,
  TrendingDown,
  Wallet,
  Calendar,
  Wrench,
  Trophy,
  Utensils,
  Receipt,
  AlertCircle,
  CheckCircle2,
  PiggyBank,
} from 'lucide-react';
import {
  Booking,
  BudgetEntry,
  BudgetEntryType,
  BudgetYearSetting,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  formatMYR,
  MaintenanceTask,
  MonthlyAdjustment,
  VALIDATION_CONSTRAINTS,
} from './types';

const CUSTOM_CATEGORY_VALUE = '__CUSTOM__';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface BudgetReportTabProps {
  bookings: Booking[];
  monthlyAdjustments: MonthlyAdjustment[];
  maintenanceTasks: MaintenanceTask[];
  budgetSettings: BudgetYearSetting[];
  budgetEntries: BudgetEntry[];
  saveBudgetYearSetting: (params: {
    year: string;
    lastYearBalance: number;
    notes?: string;
  }) => Promise<void>;
  addBudgetEntry: (params: {
    date: string;
    entryType: BudgetEntryType;
    category: string;
    title: string;
    amount: number;
    notes?: string;
  }) => Promise<void>;
  updateBudgetEntry: (
    entryId: string,
    params: {
      date: string;
      entryType: BudgetEntryType;
      category: string;
      title: string;
      amount: number;
      notes?: string;
    }
  ) => Promise<void>;
  deleteBudgetEntry: (entryId: string) => Promise<void>;
}

function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultDateForYear(year: string): string {
  const today = getTodayStr();
  if (today.startsWith(year)) return today;
  return `${year}-01-01`;
}

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

type ExpenseFilter = 'ALL' | 'Maintenance' | 'Tournament' | 'Meals' | 'OTHER';

export function BudgetReportTab({
  bookings,
  monthlyAdjustments,
  maintenanceTasks,
  budgetSettings,
  budgetEntries,
  saveBudgetYearSetting,
  addBudgetEntry,
  updateBudgetEntry,
  deleteBudgetEntry,
}: BudgetReportTabProps) {
  const currentYear = String(new Date().getFullYear());
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Last Year Balance Editor State
  const currentYearSetting = useMemo(
    () => budgetSettings.find((s) => s.year === selectedYear) || null,
    [budgetSettings, selectedYear]
  );
  const [isEditingBalance, setIsEditingBalance] = useState(false);
  const [balanceInput, setBalanceInput] = useState<string>('0');
  const [balanceNotesInput, setBalanceNotesInput] = useState<string>('');
  const [savingBalance, setSavingBalance] = useState(false);

  // Monthly Rental Breakdown View Toggle
  const [showAllMonths, setShowAllMonths] = useState<boolean>(false);

  // Add Other Income Form State
  const [incomeDate, setIncomeDate] = useState<string>(() => getDefaultDateForYear(currentYear));
  const [incomeCategorySelect, setIncomeCategorySelect] = useState<string>(
    DEFAULT_INCOME_CATEGORIES[0]
  );
  const [customIncomeCategory, setCustomIncomeCategory] = useState<string>('');
  const [incomeTitle, setIncomeTitle] = useState<string>('');
  const [incomeAmount, setIncomeAmount] = useState<string>('');
  const [incomeNotes, setIncomeNotes] = useState<string>('');
  const [submittingIncome, setSubmittingIncome] = useState(false);

  // Add Expense Form State
  const [expenseDate, setExpenseDate] = useState<string>(() => getDefaultDateForYear(currentYear));
  const [expenseCategorySelect, setExpenseCategorySelect] = useState<string>('Maintenance');
  const [customExpenseCategory, setCustomExpenseCategory] = useState<string>('');
  const [expenseTitle, setExpenseTitle] = useState<string>('');
  const [expenseAmount, setExpenseAmount] = useState<string>('');
  const [expenseNotes, setExpenseNotes] = useState<string>('');
  const [submittingExpense, setSubmittingExpense] = useState(false);

  // Expense Category Filter
  const [expenseFilter, setExpenseFilter] = useState<ExpenseFilter>('ALL');

  // Inline Edit Entry State (shared for Income & Expense entries)
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState<string>('');
  const [editCategorySelect, setEditCategorySelect] = useState<string>('');
  const [editCustomCategory, setEditCustomCategory] = useState<string>('');
  const [editTitle, setEditTitle] = useState<string>('');
  const [editAmount, setEditAmount] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline 2-step Delete Confirmation State
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Sync default form dates & balance inputs when selected year or setting changes
  useEffect(() => {
    setIncomeDate(getDefaultDateForYear(selectedYear));
    setExpenseDate(getDefaultDateForYear(selectedYear));
    setEditingEntryId(null);
    setConfirmDeleteId(null);
    setIsEditingBalance(false);
  }, [selectedYear]);

  useEffect(() => {
    setBalanceInput(String(currentYearSetting?.lastYearBalance ?? 0));
    setBalanceNotesInput(currentYearSetting?.notes ?? '');
  }, [currentYearSetting]);

  // Dynamic Income & Expense Category Options (defaults + previously saved custom categories)
  const incomeCategoryOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_INCOME_CATEGORIES);
    for (const entry of budgetEntries) {
      if (entry.entryType === 'income' && entry.category.trim()) {
        set.add(entry.category.trim());
      }
    }
    return Array.from(set);
  }, [budgetEntries]);

  const expenseCategoryOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_EXPENSE_CATEGORIES);
    for (const entry of budgetEntries) {
      if (entry.entryType === 'expense' && entry.category.trim()) {
        set.add(entry.category.trim());
      }
    }
    return Array.from(set);
  }, [budgetEntries]);

  // 1. Monthly Rental Income Calculation (exact parity with Monthly Report logic)
  const monthlyRentalRows = useMemo(() => {
    return MONTH_NAMES.map((monthName, idx) => {
      const monthKey = `${selectedYear}-${String(idx + 1).padStart(2, '0')}`;
      const monthBookings = bookings.filter((b) => b.month === monthKey);
      const activeBookings = monthBookings.filter((b) => b.status === 'active');
      const cancelledCount = monthBookings.filter((b) => b.status === 'rain_cancelled').length;
      const monthAdjustments = monthlyAdjustments.filter((a) => a.month === monthKey);

      const adjByPlayer = new Map<string, MonthlyAdjustment>();
      for (const adj of monthAdjustments) {
        adjByPlayer.set(adj.playerId, adj);
      }

      const playerFeeSums = new Map<string, number>();
      for (const b of activeBookings) {
        playerFeeSums.set(b.playerId, (playerFeeSums.get(b.playerId) || 0) + (Number(b.fee) || 0));
      }

      const allPlayerIds = new Set<string>([
        ...playerFeeSums.keys(),
        ...monthAdjustments.filter((a) => a.overrideTotal >= 0).map((a) => a.playerId),
      ]);

      let totalRental = 0;
      let paidTotal = 0;
      let unpaidTotal = 0;

      for (const pid of allPlayerIds) {
        const adj = adjByPlayer.get(pid);
        const computed = playerFeeSums.get(pid) || 0;
        const effective = adj && adj.overrideTotal >= 0 ? adj.overrideTotal : computed;
        totalRental += effective;
        if (adj?.paymentStatus === 'paid') {
          paidTotal += effective;
        } else {
          unpaidTotal += effective;
        }
      }

      return {
        monthKey,
        monthName,
        shortName: monthName.slice(0, 3),
        activeSlots: activeBookings.length,
        cancelledSlots: cancelledCount,
        totalRental,
        paidTotal,
        unpaidTotal,
      };
    });
  }, [bookings, monthlyAdjustments, selectedYear]);

  const annualRentalIncome = useMemo(
    () => monthlyRentalRows.reduce((sum, r) => sum + r.totalRental, 0),
    [monthlyRentalRows]
  );
  const annualRentalPaid = useMemo(
    () => monthlyRentalRows.reduce((sum, r) => sum + r.paidTotal, 0),
    [monthlyRentalRows]
  );
  const annualRentalUnpaid = useMemo(
    () => monthlyRentalRows.reduce((sum, r) => sum + r.unpaidTotal, 0),
    [monthlyRentalRows]
  );
  const annualActiveSlots = useMemo(
    () => monthlyRentalRows.reduce((sum, r) => sum + r.activeSlots, 0),
    [monthlyRentalRows]
  );

  // 2. Last Year Balance
  const lastYearBalance = currentYearSetting?.lastYearBalance ?? 0;

  // 3. Others Income Entries for Selected Year
  const yearIncomeEntries = useMemo(
    () =>
      budgetEntries
        .filter((e) => e.year === selectedYear && e.entryType === 'income')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [budgetEntries, selectedYear]
  );

  const totalOtherIncome = useMemo(
    () => yearIncomeEntries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [yearIncomeEntries]
  );

  const otherIncomeByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of yearIncomeEntries) {
      map.set(entry.category, (map.get(entry.category) || 0) + (Number(entry.amount) || 0));
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [yearIncomeEntries]);

  // 4. Expenses for Selected Year (Manual Entries + Auto-Synced Maintenance Tab Costs)
  const yearExpenseEntries = useMemo(
    () =>
      budgetEntries
        .filter((e) => e.year === selectedYear && e.entryType === 'expense')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [budgetEntries, selectedYear]
  );

  const syncedMaintenanceTasks = useMemo(
    () =>
      maintenanceTasks
        .filter((m) => m.date.startsWith(selectedYear) && (Number(m.cost) || 0) > 0)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [maintenanceTasks, selectedYear]
  );

  const syncedMaintenanceCost = useMemo(
    () => syncedMaintenanceTasks.reduce((sum, m) => sum + (Number(m.cost) || 0), 0),
    [syncedMaintenanceTasks]
  );

  const manualMaintenanceCost = useMemo(
    () =>
      yearExpenseEntries
        .filter((e) => e.category.toLowerCase() === 'maintenance')
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [yearExpenseEntries]
  );

  const totalMaintenanceExpense = syncedMaintenanceCost + manualMaintenanceCost;

  const totalTournamentExpense = useMemo(
    () =>
      yearExpenseEntries
        .filter((e) => e.category.toLowerCase() === 'tournament')
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [yearExpenseEntries]
  );

  const totalMealsExpense = useMemo(
    () =>
      yearExpenseEntries
        .filter((e) => e.category.toLowerCase() === 'meals')
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [yearExpenseEntries]
  );

  const otherExpenseEntries = useMemo(
    () =>
      yearExpenseEntries.filter((e) => {
        const lower = e.category.toLowerCase();
        return lower !== 'maintenance' && lower !== 'tournament' && lower !== 'meals';
      }),
    [yearExpenseEntries]
  );

  const totalOtherExpenses = useMemo(
    () => otherExpenseEntries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [otherExpenseEntries]
  );

  const otherExpensesByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of otherExpenseEntries) {
      map.set(entry.category, (map.get(entry.category) || 0) + (Number(entry.amount) || 0));
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [otherExpenseEntries]);

  // 5. Grand Totals & Current Balance
  const totalIncome = lastYearBalance + annualRentalIncome + totalOtherIncome;
  const totalExpenses =
    totalMaintenanceExpense + totalTournamentExpense + totalMealsExpense + totalOtherExpenses;
  const currentBalance = totalIncome - totalExpenses;

  // Filtered Expenses List
  const filteredManualExpenses = useMemo(() => {
    if (expenseFilter === 'ALL') return yearExpenseEntries;
    if (expenseFilter === 'OTHER') return otherExpenseEntries;
    const target = expenseFilter.toLowerCase();
    return yearExpenseEntries.filter((e) => e.category.toLowerCase() === target);
  }, [expenseFilter, otherExpenseEntries, yearExpenseEntries]);

  const showSyncedMaintenanceInList =
    (expenseFilter === 'ALL' || expenseFilter === 'Maintenance') &&
    syncedMaintenanceTasks.length > 0;

  const visibleRentalMonths = useMemo(() => {
    if (showAllMonths) return monthlyRentalRows;
    const nonZero = monthlyRentalRows.filter(
      (r) => r.totalRental > 0 || r.activeSlots > 0 || r.cancelledSlots > 0
    );
    return nonZero.length > 0 ? nonZero : monthlyRentalRows.slice(0, 6);
  }, [monthlyRentalRows, showAllMonths]);

  // Handlers
  const shiftYear = (delta: number) => {
    const next = Math.max(2020, Math.min(2099, Number(selectedYear) + delta));
    setSelectedYear(String(next));
    setFeedback(null);
  };

  const handleSaveLastYearBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = Number(balanceInput);
    if (!Number.isFinite(parsed)) {
      setFeedback({ type: 'error', message: 'Please enter a valid number for Last Year Balance.' });
      return;
    }
    setSavingBalance(true);
    try {
      await saveBudgetYearSetting({
        year: selectedYear,
        lastYearBalance: parsed,
        notes: balanceNotesInput,
      });
      setIsEditingBalance(false);
      setFeedback({
        type: 'success',
        message: `Saved ${selectedYear} brought-forward balance (${formatMYR(parsed)}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save last year balance.',
      });
    } finally {
      setSavingBalance(false);
    }
  };

  const handleAddIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const resolvedCategory =
      incomeCategorySelect === CUSTOM_CATEGORY_VALUE
        ? customIncomeCategory.trim()
        : incomeCategorySelect.trim();

    if (!resolvedCategory) {
      setFeedback({ type: 'error', message: 'Please enter a custom income type name.' });
      return;
    }
    const parsedAmount = Number(incomeAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback({ type: 'error', message: 'Please enter an income amount greater than MYR 0.00.' });
      return;
    }

    setSubmittingIncome(true);
    try {
      await addBudgetEntry({
        date: incomeDate,
        entryType: 'income',
        category: resolvedCategory,
        title: incomeTitle.trim() || resolvedCategory,
        amount: parsedAmount,
        notes: incomeNotes,
      });
      const entryYear = incomeDate.slice(0, 4);
      if (entryYear !== selectedYear && VALIDATION_CONSTRAINTS.YEAR_REGEX.test(entryYear)) {
        setSelectedYear(entryYear);
      }
      setIncomeTitle('');
      setIncomeAmount('');
      setIncomeNotes('');
      if (incomeCategorySelect === CUSTOM_CATEGORY_VALUE) {
        setIncomeCategorySelect(resolvedCategory);
        setCustomIncomeCategory('');
      }
      setFeedback({
        type: 'success',
        message: `Recorded income "${resolvedCategory}" (${formatMYR(parsedAmount)}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save income entry.',
      });
    } finally {
      setSubmittingIncome(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const resolvedCategory =
      expenseCategorySelect === CUSTOM_CATEGORY_VALUE
        ? customExpenseCategory.trim()
        : expenseCategorySelect.trim();

    if (!resolvedCategory) {
      setFeedback({ type: 'error', message: 'Please enter a custom expense category name.' });
      return;
    }
    const parsedAmount = Number(expenseAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback({
        type: 'error',
        message: 'Please enter an expense amount greater than MYR 0.00.',
      });
      return;
    }

    setSubmittingExpense(true);
    try {
      await addBudgetEntry({
        date: expenseDate,
        entryType: 'expense',
        category: resolvedCategory,
        title: expenseTitle.trim() || resolvedCategory,
        amount: parsedAmount,
        notes: expenseNotes,
      });
      const entryYear = expenseDate.slice(0, 4);
      if (entryYear !== selectedYear && VALIDATION_CONSTRAINTS.YEAR_REGEX.test(entryYear)) {
        setSelectedYear(entryYear);
      }
      setExpenseTitle('');
      setExpenseAmount('');
      setExpenseNotes('');
      if (expenseCategorySelect === CUSTOM_CATEGORY_VALUE) {
        setExpenseCategorySelect(resolvedCategory);
        setCustomExpenseCategory('');
      }
      setFeedback({
        type: 'success',
        message: `Recorded expense "${resolvedCategory}" (${formatMYR(parsedAmount)}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save expense entry.',
      });
    } finally {
      setSubmittingExpense(false);
    }
  };

  const startEditEntry = (entry: BudgetEntry) => {
    setEditingEntryId(entry.id);
    setConfirmDeleteId(null);
    setEditDate(entry.date);
    setEditCategorySelect(entry.category);
    setEditCustomCategory('');
    setEditTitle(entry.title);
    setEditAmount(String(entry.amount));
    setEditNotes(entry.notes || '');
  };

  const handleSaveEditEntry = async (entry: BudgetEntry) => {
    setFeedback(null);
    const resolvedCategory =
      editCategorySelect === CUSTOM_CATEGORY_VALUE
        ? editCustomCategory.trim()
        : editCategorySelect.trim();

    if (!resolvedCategory) {
      setFeedback({ type: 'error', message: 'Category / type cannot be empty.' });
      return;
    }
    const parsedAmount = Number(editAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback({ type: 'error', message: 'Amount must be greater than MYR 0.00.' });
      return;
    }

    setSavingEdit(true);
    try {
      await updateBudgetEntry(entry.id, {
        date: editDate,
        entryType: entry.entryType,
        category: resolvedCategory,
        title: editTitle.trim() || resolvedCategory,
        amount: parsedAmount,
        notes: editNotes,
      });
      setEditingEntryId(null);
      setFeedback({
        type: 'success',
        message: `Updated ${entry.entryType} entry "${editTitle.trim() || resolvedCategory}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update entry.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (entry: BudgetEntry) => {
    setFeedback(null);
    setDeletingId(entry.id);
    try {
      await deleteBudgetEntry(entry.id);
      setConfirmDeleteId(null);
      if (editingEntryId === entry.id) {
        setEditingEntryId(null);
      }
      setFeedback({
        type: 'success',
        message: `Deleted ${entry.entryType} entry "${entry.title}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete entry.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const expenseCategoryIcon = (category: string) => {
    const lower = category.toLowerCase();
    if (lower === 'maintenance') return <Wrench className="w-3.5 h-3.5" />;
    if (lower === 'tournament') return <Trophy className="w-3.5 h-3.5" />;
    if (lower === 'meals') return <Utensils className="w-3.5 h-3.5" />;
    return <Receipt className="w-3.5 h-3.5" />;
  };

  return (
    <motion.div
      key="budget-tab"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Top Year Control Bar */}
      <section className="ios-glass-panel rounded-[26px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 ios-segmented rounded-full p-1">
            <button
              type="button"
              onClick={() => shiftYear(-1)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-white/80 ios-pressable cursor-pointer"
              aria-label="Previous year"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-4 py-1.5 text-[15px] font-bold text-slate-900 font-display tabular-nums">
              FY {selectedYear}
            </div>
            <button
              type="button"
              onClick={() => shiftYear(1)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-white/80 ios-pressable cursor-pointer"
              aria-label="Next year"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {selectedYear !== currentYear && (
            <button
              type="button"
              onClick={() => setSelectedYear(currentYear)}
              className="px-3.5 py-2 rounded-full text-xs font-semibold text-emerald-800 bg-emerald-500/12 hover:bg-emerald-500/20 ios-pressable cursor-pointer"
            >
              Current Year ({currentYear})
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold text-slate-700 bg-white/85 border border-slate-900/[0.08] hover:bg-white ios-pressable cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>Print Budget Report</span>
          </button>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-[20px] px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 border ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 border-emerald-600/20 text-emerald-900'
              : 'bg-rose-500/12 border-rose-600/20 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span className="truncate">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-full hover:bg-slate-900/5 shrink-0 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3 Executive Financial KPI Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {/* Total Income KPI */}
        <div className="ios-glass-panel rounded-[26px] p-5 sm:p-6 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
              Total Income ({selectedYear})
            </span>
            <div className="w-9 h-9 rounded-full bg-emerald-500/12 text-emerald-700 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] text-emerald-800 font-display tabular-nums">
            {formatMYR(totalIncome)}
          </div>
          <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1 pt-2 border-t border-slate-900/[0.06]">
            <span>Rental: {formatMYR(annualRentalIncome)}</span>
            <span>Last Yr: {formatMYR(lastYearBalance)}</span>
            <span>Others: {formatMYR(totalOtherIncome)}</span>
          </div>
        </div>

        {/* Total Expenses KPI */}
        <div className="ios-glass-panel rounded-[26px] p-5 sm:p-6 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
              Total Expenses ({selectedYear})
            </span>
            <div className="w-9 h-9 rounded-full bg-rose-500/12 text-rose-700 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] text-rose-800 font-display tabular-nums">
            {formatMYR(totalExpenses)}
          </div>
          <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1 pt-2 border-t border-slate-900/[0.06]">
            <span>Maint: {formatMYR(totalMaintenanceExpense)}</span>
            <span>Tourn: {formatMYR(totalTournamentExpense)}</span>
            <span>Meals: {formatMYR(totalMealsExpense)}</span>
            <span>Other: {formatMYR(totalOtherExpenses)}</span>
          </div>
        </div>

        {/* Current Balance KPI */}
        <div
          className={`ios-glass-panel rounded-[26px] p-5 sm:p-6 flex flex-col justify-between gap-3 border ${
            currentBalance >= 0 ? 'border-emerald-600/20' : 'border-rose-600/25'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
              Current Club Balance
            </span>
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                currentBalance >= 0
                  ? 'bg-emerald-600 text-white'
                  : 'bg-rose-600 text-white'
              }`}
            >
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] font-display tabular-nums ${
              currentBalance >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {formatMYR(currentBalance)}
          </div>
          <div className="text-xs text-slate-600 flex items-center justify-between pt-2 border-t border-slate-900/[0.06]">
            <span>Total Income − Total Expenses</span>
            <span
              className={`font-semibold ${
                currentBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {currentBalance >= 0 ? 'Surplus' : 'Deficit'}
            </span>
          </div>
        </div>
      </section>

      {/* Income & Expenses Statement Summary */}
      <section className="ios-glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-900/[0.06]">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display tracking-tight">
              Income & Expenses Statement — {selectedYear}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Consolidated financial position for Kelab Tenis Taiping
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 bg-slate-900/[0.04] px-3 py-1.5 rounded-full">
            All amounts in MYR
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Statement Left: Income Breakdown */}
          <div className="rounded-[22px] bg-white/85 border border-slate-900/[0.06] p-4 sm:p-5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-[0.06em] text-emerald-800">
                  Income Streams
                </h3>
                <span className="text-xs font-medium text-slate-500">MYR</span>
              </div>

              <div className="divide-y divide-slate-900/[0.06] text-sm">
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800">Last Year Balance</div>
                    <div className="text-xs text-slate-500">
                      {currentYearSetting?.notes || 'Brought forward opening fund'}
                    </div>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatMYR(lastYearBalance)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800">Monthly Rental Income</div>
                    <div className="text-xs text-slate-500">
                      {annualActiveSlots} active slots · Paid {formatMYR(annualRentalPaid)} · Unpaid{' '}
                      {formatMYR(annualRentalUnpaid)}
                    </div>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatMYR(annualRentalIncome)}
                  </span>
                </div>

                {otherIncomeByCategory.length === 0 ? (
                  <div className="py-2.5 flex items-center justify-between gap-2 text-slate-500">
                    <span>Others Income (none recorded)</span>
                    <span className="tabular-nums">{formatMYR(0)}</span>
                  </div>
                ) : (
                  otherIncomeByCategory.map(([cat, subtotal]) => (
                    <div key={cat} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="font-medium text-slate-700">Other Income — {cat}</div>
                      <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMYR(subtotal)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-emerald-600/20 flex items-center justify-between text-base font-bold text-emerald-800">
              <span>Total Income</span>
              <span className="tabular-nums">{formatMYR(totalIncome)}</span>
            </div>
          </div>

          {/* Statement Right: Expenses Breakdown */}
          <div className="rounded-[22px] bg-white/85 border border-slate-900/[0.06] p-4 sm:p-5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-[0.06em] text-rose-800">
                  Expense Categories
                </h3>
                <span className="text-xs font-medium text-slate-500">MYR</span>
              </div>

              <div className="divide-y divide-slate-900/[0.06] text-sm">
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800">Maintenance</div>
                    <div className="text-xs text-slate-500">
                      Maintenance tab {formatMYR(syncedMaintenanceCost)} + Manual{' '}
                      {formatMYR(manualMaintenanceCost)}
                    </div>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatMYR(totalMaintenanceExpense)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-800">Tournament</div>
                  <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatMYR(totalTournamentExpense)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-800">Meals</div>
                  <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatMYR(totalMealsExpense)}
                  </span>
                </div>

                {otherExpensesByCategory.length === 0 ? (
                  <div className="py-2.5 flex items-center justify-between gap-2 text-slate-500">
                    <span>Other Expenses (none recorded)</span>
                    <span className="tabular-nums">{formatMYR(0)}</span>
                  </div>
                ) : (
                  otherExpensesByCategory.map(([cat, subtotal]) => (
                    <div key={cat} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="font-medium text-slate-700">{cat}</div>
                      <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMYR(subtotal)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-rose-600/20 flex items-center justify-between text-base font-bold text-rose-800">
              <span>Total Expenses</span>
              <span className="tabular-nums">{formatMYR(totalExpenses)}</span>
            </div>
          </div>
        </div>

        {/* Bottom Current Balance Banner */}
        <div
          className={`rounded-[20px] px-5 py-4 flex flex-wrap items-center justify-between gap-3 border ${
            currentBalance >= 0
              ? 'bg-emerald-500/12 border-emerald-600/20'
              : 'bg-rose-500/12 border-rose-600/20'
          }`}
        >
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-600">
              Current Balance ({selectedYear})
            </div>
            <div className="text-xs text-slate-500">
              {formatMYR(totalIncome)} Total Income − {formatMYR(totalExpenses)} Total Expenses
            </div>
          </div>
          <div
            className={`text-2xl sm:text-[28px] font-bold font-display tabular-nums ${
              currentBalance >= 0 ? 'text-emerald-900' : 'text-rose-900'
            }`}
          >
            {formatMYR(currentBalance)}
          </div>
        </div>
      </section>

      {/* INCOME MANAGEMENT SECTION */}
      <section className="ios-glass-panel rounded-[28px] p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-emerald-500/12 text-emerald-700 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display tracking-tight">
                Income Ledger
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Last year balance, auto-synced monthly rental income, and customizable other income
              </p>
            </div>
          </div>
          <div className="text-sm font-bold text-emerald-800 tabular-nums">
            Total: {formatMYR(totalIncome)}
          </div>
        </div>

        {/* 1A. Last Year Balance Card */}
        <div className="rounded-[22px] bg-white/85 border border-slate-900/[0.06] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-slate-900/[0.05] text-slate-700 flex items-center justify-center shrink-0">
                <PiggyBank className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Last Year Balance (Brought Forward to {selectedYear})
                </div>
                <div className="text-xs text-slate-500">
                  {currentYearSetting?.notes
                    ? currentYearSetting.notes
                    : 'Opening club treasury balance carried over from previous year'}
                </div>
              </div>
            </div>

            {!isEditingBalance && (
              <div className="flex items-center gap-3">
                <span className="text-lg font-bold text-emerald-800 tabular-nums">
                  {formatMYR(lastYearBalance)}
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingBalance(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold text-slate-700 bg-slate-900/[0.05] hover:bg-slate-900/[0.1] ios-pressable cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Balance</span>
                </button>
              </div>
            )}
          </div>

          {isEditingBalance && (
            <form
              onSubmit={handleSaveLastYearBalance}
              className="mt-4 pt-4 border-t border-slate-900/[0.06] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-4 space-y-1">
                <label className="text-xs font-semibold text-slate-600">
                  Last Year Balance (MYR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={balanceInput}
                  onChange={(e) => setBalanceInput(e.target.value)}
                  className="w-full ios-field rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums"
                  placeholder="0.00"
                  required
                />
              </div>
              <div className="sm:col-span-5 space-y-1">
                <label className="text-xs font-semibold text-slate-600">Reference Note</label>
                <input
                  type="text"
                  maxLength={VALIDATION_CONSTRAINTS.BUDGET_SETTING_NOTES_MAX}
                  value={balanceNotesInput}
                  onChange={(e) => setBalanceNotesInput(e.target.value)}
                  className="w-full ios-field rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  placeholder="e.g. Closing bank balance Dec 2025"
                />
              </div>
              <div className="sm:col-span-3 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingBalance}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 ios-pressable cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingBalance ? 'Saving...' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingBalance(false);
                    setBalanceInput(String(currentYearSetting?.lastYearBalance ?? 0));
                    setBalanceNotesInput(currentYearSetting?.notes ?? '');
                  }}
                  className="px-3 py-2.5 rounded-full text-xs font-semibold text-slate-600 bg-slate-900/[0.05] hover:bg-slate-900/[0.1] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 1B. Monthly Rental Income (Auto-Synced from Court Bookings) */}
        <div className="rounded-[22px] bg-white/85 border border-slate-900/[0.06] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-500/12 text-emerald-700 flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Monthly Rental Income ({selectedYear})
                </div>
                <div className="text-xs text-slate-500">
                  Auto-synced from Court Bookings & Monthly Report adjustments
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-base font-bold text-emerald-800 tabular-nums">
                {formatMYR(annualRentalIncome)}
              </span>
              <button
                type="button"
                onClick={() => setShowAllMonths((prev) => !prev)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 bg-slate-900/[0.05] hover:bg-slate-900/[0.1] cursor-pointer"
              >
                {showAllMonths ? 'Active Months Only' : 'Show All 12 Months'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-900/[0.08] text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                  <th className="py-2 pr-3">Month</th>
                  <th className="py-2 px-3 text-right">Active Slots</th>
                  <th className="py-2 px-3 text-right">Paid</th>
                  <th className="py-2 px-3 text-right">Unpaid</th>
                  <th className="py-2 pl-3 text-right">Monthly Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.05]">
                {visibleRentalMonths.map((row) => (
                  <tr key={row.monthKey} className="hover:bg-slate-900/[0.02]">
                    <td className="py-2.5 pr-3 font-semibold text-slate-800">
                      {row.monthName} {selectedYear}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                      {row.activeSlots}
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-700 font-medium tabular-nums">
                      {formatMYR(row.paidTotal)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-700 font-medium tabular-nums">
                      {formatMYR(row.unpaidTotal)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-bold text-slate-900 tabular-nums">
                      {formatMYR(row.totalRental)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-900/[0.1] font-bold text-slate-900">
                  <td className="pt-3 pr-3">Annual Rental Subtotal</td>
                  <td className="pt-3 px-3 text-right tabular-nums">{annualActiveSlots}</td>
                  <td className="pt-3 px-3 text-right text-emerald-800 tabular-nums">
                    {formatMYR(annualRentalPaid)}
                  </td>
                  <td className="pt-3 px-3 text-right text-amber-800 tabular-nums">
                    {formatMYR(annualRentalUnpaid)}
                  </td>
                  <td className="pt-3 pl-3 text-right text-emerald-800 tabular-nums">
                    {formatMYR(annualRentalIncome)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* 1C. Others Income (Add New Income Type, Edit & Delete) */}
        <div className="rounded-[22px] bg-white/85 border border-slate-900/[0.06] p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Others Income (Add Custom Income Type)
              </h3>
              <p className="text-xs text-slate-500">
                Record sponsorships, membership fees, grants, donations, or create your own income
                type
              </p>
            </div>
            <span className="text-sm font-bold text-emerald-800 tabular-nums">
              {formatMYR(totalOtherIncome)}
            </span>
          </div>

          {/* Add Other Income Form */}
          <form
            onSubmit={handleAddIncome}
            className="rounded-[18px] bg-slate-900/[0.03] border border-slate-900/[0.06] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Date</label>
              <input
                type="date"
                value={incomeDate}
                onChange={(e) => setIncomeDate(e.target.value)}
                className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                required
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Income Type</label>
              <select
                value={incomeCategorySelect}
                onChange={(e) => setIncomeCategorySelect(e.target.value)}
                className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
              >
                {incomeCategoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value={CUSTOM_CATEGORY_VALUE}>+ Add Custom Income Type...</option>
              </select>
            </div>

            {incomeCategorySelect === CUSTOM_CATEGORY_VALUE && (
              <div className="sm:col-span-3 space-y-1">
                <label className="text-xs font-semibold text-emerald-800">
                  New Income Type Name
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION_CONSTRAINTS.BUDGET_CATEGORY_MAX}
                  value={customIncomeCategory}
                  onChange={(e) => setCustomIncomeCategory(e.target.value)}
                  placeholder="e.g. Coaching Clinic Fee"
                  className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                  required
                />
              </div>
            )}

            <div
              className={
                incomeCategorySelect === CUSTOM_CATEGORY_VALUE
                  ? 'sm:col-span-4 space-y-1'
                  : 'sm:col-span-4 space-y-1'
              }
            >
              <label className="text-xs font-semibold text-slate-600">Description</label>
              <input
                type="text"
                maxLength={VALIDATION_CONSTRAINTS.BUDGET_TITLE_MAX}
                value={incomeTitle}
                onChange={(e) => setIncomeTitle(e.target.value)}
                placeholder="e.g. Annual Club Sponsor"
                className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                required
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Amount (MYR)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={VALIDATION_CONSTRAINTS.MAX_BUDGET_AMOUNT}
                value={incomeAmount}
                onChange={(e) => setIncomeAmount(e.target.value)}
                placeholder="0.00"
                className="w-full ios-field rounded-xl px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums"
                required
              />
            </div>

            <div className="sm:col-span-9 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Notes (Optional)</label>
              <input
                type="text"
                maxLength={VALIDATION_CONSTRAINTS.BUDGET_NOTES_MAX}
                value={incomeNotes}
                onChange={(e) => setIncomeNotes(e.target.value)}
                placeholder="Receipt reference, payer details..."
                className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={submittingIncome}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 ios-pressable cursor-pointer shadow-[0_4px_14px_rgba(4,120,87,0.22)]"
              >
                <Plus className="w-4 h-4" />
                <span>{submittingIncome ? 'Adding...' : 'Add Income'}</span>
              </button>
            </div>
          </form>

          {/* Others Income Entries List */}
          {yearIncomeEntries.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              No other income recorded for {selectedYear} yet. Use the form above to add any income
              type.
            </div>
          ) : (
            <div className="divide-y divide-slate-900/[0.06]">
              {yearIncomeEntries.map((entry) => {
                const isEditing = editingEntryId === entry.id;
                const isConfirmingDelete = confirmDeleteId === entry.id;

                if (isEditing) {
                  return (
                    <div key={entry.id} className="py-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="sm:col-span-2 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                        />
                        <select
                          value={editCategorySelect}
                          onChange={(e) => setEditCategorySelect(e.target.value)}
                          className="sm:col-span-3 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                        >
                          {incomeCategoryOptions.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                          <option value={CUSTOM_CATEGORY_VALUE}>+ Custom Income Type...</option>
                        </select>
                        {editCategorySelect === CUSTOM_CATEGORY_VALUE && (
                          <input
                            type="text"
                            maxLength={VALIDATION_CONSTRAINTS.BUDGET_CATEGORY_MAX}
                            value={editCustomCategory}
                            onChange={(e) => setEditCustomCategory(e.target.value)}
                            placeholder="Custom income type"
                            className="sm:col-span-3 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                          />
                        )}
                        <input
                          type="text"
                          maxLength={VALIDATION_CONSTRAINTS.BUDGET_TITLE_MAX}
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Description"
                          className="sm:col-span-4 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="sm:col-span-3 ios-field rounded-xl px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums"
                        />
                        <input
                          type="text"
                          maxLength={VALIDATION_CONSTRAINTS.BUDGET_NOTES_MAX}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notes"
                          className="sm:col-span-8 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                        />
                        <div className="sm:col-span-4 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEditEntry(entry)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{savingEdit ? 'Saving...' : 'Save'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEntryId(null)}
                            className="px-3 py-2 rounded-full text-xs font-semibold text-slate-600 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={entry.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-800">
                          {entry.category}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {entry.title}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2">
                        <span>{formatShortDate(entry.date)}</span>
                        {entry.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{entry.notes}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-bold text-emerald-800 tabular-nums">
                        +{formatMYR(entry.amount)}
                      </span>
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === entry.id}
                            onClick={() => handleConfirmDelete(entry)}
                            className="px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 cursor-pointer"
                          >
                            {deletingId === entry.id ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-full text-xs font-semibold text-slate-600 bg-slate-900/[0.06] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditEntry(entry)}
                            className="w-8 h-8 rounded-full text-slate-500 hover:text-emerald-700 hover:bg-emerald-500/10 flex items-center justify-center cursor-pointer"
                            title="Edit income entry"
                            aria-label={`Edit ${entry.title}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            className="w-8 h-8 rounded-full text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
                            title="Delete income entry"
                            aria-label={`Delete ${entry.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* EXPENSES MANAGEMENT SECTION */}
      <section className="ios-glass-panel rounded-[28px] p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-rose-500/12 text-rose-700 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display tracking-tight">
                Expenses Ledger
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Track Maintenance, Tournament, Meals, and add, edit, or delete other club expenses
              </p>
            </div>
          </div>
          <div className="text-sm font-bold text-rose-800 tabular-nums">
            Total: {formatMYR(totalExpenses)}
          </div>
        </div>

        {/* Expense Category Summary Filter Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() =>
              setExpenseFilter((prev) => (prev === 'Maintenance' ? 'ALL' : 'Maintenance'))
            }
            className={`text-left rounded-[20px] p-4 border transition-all ios-pressable cursor-pointer ${
              expenseFilter === 'Maintenance'
                ? 'bg-rose-500/12 border-rose-600/35'
                : 'bg-white/85 border-slate-900/[0.06] hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Maintenance</span>
              <Wrench className="w-3.5 h-3.5 text-rose-600" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
              {formatMYR(totalMaintenanceExpense)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {syncedMaintenanceTasks.length} synced +{' '}
              {yearExpenseEntries.filter((e) => e.category.toLowerCase() === 'maintenance').length}{' '}
              manual
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setExpenseFilter((prev) => (prev === 'Tournament' ? 'ALL' : 'Tournament'))
            }
            className={`text-left rounded-[20px] p-4 border transition-all ios-pressable cursor-pointer ${
              expenseFilter === 'Tournament'
                ? 'bg-rose-500/12 border-rose-600/35'
                : 'bg-white/85 border-slate-900/[0.06] hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Tournament</span>
              <Trophy className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
              {formatMYR(totalTournamentExpense)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {yearExpenseEntries.filter((e) => e.category.toLowerCase() === 'tournament').length}{' '}
              entries
            </div>
          </button>

          <button
            type="button"
            onClick={() => setExpenseFilter((prev) => (prev === 'Meals' ? 'ALL' : 'Meals'))}
            className={`text-left rounded-[20px] p-4 border transition-all ios-pressable cursor-pointer ${
              expenseFilter === 'Meals'
                ? 'bg-rose-500/12 border-rose-600/35'
                : 'bg-white/85 border-slate-900/[0.06] hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Meals</span>
              <Utensils className="w-3.5 h-3.5 text-emerald-700" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
              {formatMYR(totalMealsExpense)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {yearExpenseEntries.filter((e) => e.category.toLowerCase() === 'meals').length} entries
            </div>
          </button>

          <button
            type="button"
            onClick={() => setExpenseFilter((prev) => (prev === 'OTHER' ? 'ALL' : 'OTHER'))}
            className={`text-left rounded-[20px] p-4 border transition-all ios-pressable cursor-pointer ${
              expenseFilter === 'OTHER'
                ? 'bg-rose-500/12 border-rose-600/35'
                : 'bg-white/85 border-slate-900/[0.06] hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Other Expenses</span>
              <Receipt className="w-3.5 h-3.5 text-sky-700" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
              {formatMYR(totalOtherExpenses)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {otherExpenseEntries.length} entries
            </div>
          </button>
        </div>

        {/* Add Expense Form */}
        <form
          onSubmit={handleAddExpense}
          className="rounded-[22px] bg-white/85 border border-slate-900/[0.06] p-4 sm:p-5 space-y-3"
        >
          <div className="text-sm font-bold text-slate-900">Record New Expense</div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Date</label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                required
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Expense Category</label>
              <select
                value={expenseCategorySelect}
                onChange={(e) => setExpenseCategorySelect(e.target.value)}
                className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
              >
                {expenseCategoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value={CUSTOM_CATEGORY_VALUE}>+ Add Custom Expense Category...</option>
              </select>
            </div>

            {expenseCategorySelect === CUSTOM_CATEGORY_VALUE && (
              <div className="sm:col-span-3 space-y-1">
                <label className="text-xs font-semibold text-rose-800">New Expense Category</label>
                <input
                  type="text"
                  maxLength={VALIDATION_CONSTRAINTS.BUDGET_CATEGORY_MAX}
                  value={customExpenseCategory}
                  onChange={(e) => setCustomExpenseCategory(e.target.value)}
                  placeholder="e.g. Security & Cleaning"
                  className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                  required
                />
              </div>
            )}

            <div className="sm:col-span-4 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Description</label>
              <input
                type="text"
                maxLength={VALIDATION_CONSTRAINTS.BUDGET_TITLE_MAX}
                value={expenseTitle}
                onChange={(e) => setExpenseTitle(e.target.value)}
                placeholder="e.g. Taiping Open Meals & Refreshments"
                className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                required
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Amount (MYR)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={VALIDATION_CONSTRAINTS.MAX_BUDGET_AMOUNT}
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="0.00"
                className="w-full ios-field rounded-xl px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums"
                required
              />
            </div>

            <div className="sm:col-span-9 space-y-1">
              <label className="text-xs font-semibold text-slate-600">Notes (Optional)</label>
              <input
                type="text"
                maxLength={VALIDATION_CONSTRAINTS.BUDGET_NOTES_MAX}
                value={expenseNotes}
                onChange={(e) => setExpenseNotes(e.target.value)}
                placeholder="Vendor, invoice no., remarks..."
                className="w-full ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={submittingExpense}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-rose-700 hover:bg-rose-600 disabled:opacity-60 ios-pressable cursor-pointer shadow-[0_4px_14px_rgba(190,18,60,0.22)]"
              >
                <Plus className="w-4 h-4" />
                <span>{submittingExpense ? 'Adding...' : 'Add Expense'}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Expense Filter Bar + Entries List */}
        <div className="rounded-[22px] bg-white/85 border border-slate-900/[0.06] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-slate-900">
              Recorded Expenses ({selectedYear})
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'Maintenance', 'Tournament', 'Meals', 'OTHER'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setExpenseFilter(tab)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    expenseFilter === tab
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-900/[0.05] text-slate-600 hover:bg-slate-900/[0.1]'
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab === 'OTHER' ? 'Others' : tab}
                </button>
              ))}
            </div>
          </div>

          {filteredManualExpenses.length === 0 && !showSyncedMaintenanceInList ? (
            <div className="py-6 text-center text-sm text-slate-500">
              No expenses recorded under this filter for {selectedYear}.
            </div>
          ) : (
            <div className="divide-y divide-slate-900/[0.06]">
              {/* Manual Editable/Deletable Expense Entries */}
              {filteredManualExpenses.map((entry) => {
                const isEditing = editingEntryId === entry.id;
                const isConfirmingDelete = confirmDeleteId === entry.id;

                if (isEditing) {
                  return (
                    <div key={entry.id} className="py-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="sm:col-span-2 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                        />
                        <select
                          value={editCategorySelect}
                          onChange={(e) => setEditCategorySelect(e.target.value)}
                          className="sm:col-span-3 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                        >
                          {expenseCategoryOptions.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                          <option value={CUSTOM_CATEGORY_VALUE}>+ Custom Category...</option>
                        </select>
                        {editCategorySelect === CUSTOM_CATEGORY_VALUE && (
                          <input
                            type="text"
                            maxLength={VALIDATION_CONSTRAINTS.BUDGET_CATEGORY_MAX}
                            value={editCustomCategory}
                            onChange={(e) => setEditCustomCategory(e.target.value)}
                            placeholder="Custom expense category"
                            className="sm:col-span-3 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                          />
                        )}
                        <input
                          type="text"
                          maxLength={VALIDATION_CONSTRAINTS.BUDGET_TITLE_MAX}
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Description"
                          className="sm:col-span-4 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="sm:col-span-3 ios-field rounded-xl px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums"
                        />
                        <input
                          type="text"
                          maxLength={VALIDATION_CONSTRAINTS.BUDGET_NOTES_MAX}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notes"
                          className="sm:col-span-8 ios-field rounded-xl px-3 py-2 text-sm text-slate-900"
                        />
                        <div className="sm:col-span-4 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEditEntry(entry)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{savingEdit ? 'Saving...' : 'Save'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEntryId(null)}
                            className="px-3 py-2 rounded-full text-xs font-semibold text-slate-600 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={entry.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/12 text-rose-800">
                          {expenseCategoryIcon(entry.category)}
                          <span>{entry.category}</span>
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {entry.title}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2">
                        <span>{formatShortDate(entry.date)}</span>
                        {entry.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{entry.notes}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-bold text-rose-800 tabular-nums">
                        −{formatMYR(entry.amount)}
                      </span>
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === entry.id}
                            onClick={() => handleConfirmDelete(entry)}
                            className="px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 cursor-pointer"
                          >
                            {deletingId === entry.id ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-full text-xs font-semibold text-slate-600 bg-slate-900/[0.06] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditEntry(entry)}
                            className="w-8 h-8 rounded-full text-slate-500 hover:text-emerald-700 hover:bg-emerald-500/10 flex items-center justify-center cursor-pointer"
                            title="Edit expense"
                            aria-label={`Edit ${entry.title}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            className="w-8 h-8 rounded-full text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
                            title="Delete expense"
                            aria-label={`Delete ${entry.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Auto-Synced Maintenance Tab Cost Records */}
              {showSyncedMaintenanceInList &&
                syncedMaintenanceTasks.map((task) => (
                  <div
                    key={`synced-maint-${task.id}`}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-900/[0.015] -mx-2 px-2 rounded-xl"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800">
                          <Wrench className="w-3 h-3" />
                          <span>Maintenance · Auto-Synced</span>
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {task.title}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2">
                        <span>{formatShortDate(task.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {task.courtId} · {task.category}
                        </span>
                        {task.technician && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{task.technician}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-bold text-rose-800 tabular-nums">
                        −{formatMYR(task.cost)}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400 px-2 py-1 rounded-full bg-slate-900/[0.04]">
                        Maintenance Tab
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </section>
    </motion.div>
  );
}
