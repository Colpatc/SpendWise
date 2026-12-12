'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, RefreshCw, Wallet, CheckCircle2, AlertCircle, Bell } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type {
  Budget,
  Category,
  PeriodFilter,
  Preset,
  Transaction,
  TransactionType,
} from '@/types/database';
import { getVNDateParts, isInPeriod } from '@/lib/timezone';
import type { ParsedTransactionInput } from '@/lib/importExport';
import { ThemeToggle } from './ThemeToggle';
import { TransactionForm } from './TransactionForm';
import { TransactionHistory } from './TransactionHistory';
import { FinancialDashboard } from './FinancialDashboard';
import { ReminderModal } from './ReminderModal';
import {
  loadReminderConfig,
  REMINDER_LAST_DATE_KEY,
  saveReminderConfig,
  triggerExpenseReminderNotification,
  type ReminderConfig,
} from '@/lib/notifications';

interface ExpenseTrackerAppProps {
  userId: string;
  userEmail: string;
}

const DEFAULT_CATEGORIES: { name: string; type: TransactionType; color: string }[] = [
  { name: 'Ăn uống', type: 'expense', color: '#3b82f6' },
  { name: 'Di chuyển', type: 'expense', color: '#10b981' },
  { name: 'Hóa đơn', type: 'expense', color: '#f59e0b' },
  { name: 'Giải trí', type: 'expense', color: '#ef4444' },
  { name: 'Khác', type: 'expense', color: '#8b5cf6' },
  { name: 'Lương', type: 'income', color: '#059669' },
  { name: 'Thưởng', type: 'income', color: '#0ea5e9' },
  { name: 'Đầu tư', type: 'income', color: '#6366f1' },
  { name: 'Khác', type: 'income', color: '#64748b' },
];

const DEFAULT_PRESETS: {
  label: string;
  amount: number;
  type: TransactionType;
  category: string;
  note: string;
}[] = [
  { label: 'Đổ xăng 40k', amount: 40000, type: 'expense', category: 'Di chuyển', note: 'Đổ xăng' },
  { label: 'Cơm trưa 35k', amount: 35000, type: 'expense', category: 'Ăn uống', note: 'Cơm trưa' },
  { label: 'Cà phê 25k', amount: 25000, type: 'expense', category: 'Ăn uống', note: 'Cà phê' },
  { label: 'Gửi xe 5k', amount: 5000, type: 'expense', category: 'Di chuyển', note: 'Gửi xe' },
];

export function ExpenseTrackerApp({ userId, userEmail }: ExpenseTrackerAppProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Bộ lọc
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // Toast thông báo
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const currentMonthKey = useMemo(() => getVNDateParts().monthKey, []);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getVNDateParts().monthKey);

  // Nhắc nhở ghi chi tiêu & Deep link mở nhanh form
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderConfig, setReminderConfig] = useState<ReminderConfig>(() =>
    loadReminderConfig()
  );
  const [formFocusTrigger, setFormFocusTrigger] = useState(0);

  const openQuickAddForm = useCallback(() => {
    setEditingTx(null);
    setFormFocusTrigger((n) => n + 1);
  }, []);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3000);
  }, []);

  const loadAllData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setSyncing(true);

      try {
        const [txRes, catRes, presetRes, budgetRes] = await Promise.all([
          supabase
            .from('transactions')
            .select('*')
            .order('transaction_date', { ascending: false }),
          supabase.from('categories').select('*').order('created_at', { ascending: true }),
          supabase.from('presets').select('*').order('created_at', { ascending: true }),
          supabase.from('budgets').select('*'),
        ]);

        if (txRes.error) throw txRes.error;
        if (catRes.error) throw catRes.error;
        if (presetRes.error) throw presetRes.error;
        if (budgetRes.error) throw budgetRes.error;

        setTransactions((txRes.data || []) as Transaction[]);
        setBudgets((budgetRes.data || []) as Budget[]);

        // Nếu tài khoản chưa có categories/presets (ví dụ tạo trước khi chạy trigger), tự seed mặc định
        let loadedCats = (catRes.data || []) as Category[];
        if (loadedCats.length === 0) {
          const { data: seededCats } = await supabase
            .from('categories')
            .upsert(
              DEFAULT_CATEGORIES.map((c) => ({ ...c, user_id: userId, is_default: true })),
              { onConflict: 'user_id,name,type' }
            )
            .select('*');
          if (seededCats) loadedCats = seededCats as Category[];
        }
        setCategories(loadedCats);

        let loadedPresets = (presetRes.data || []) as Preset[];
        if (loadedPresets.length === 0) {
          const { data: seededPresets } = await supabase
            .from('presets')
            .insert(DEFAULT_PRESETS.map((p) => ({ ...p, user_id: userId })))
            .select('*');
          if (seededPresets) loadedPresets = seededPresets as Preset[];
        }
        setPresets(loadedPresets);
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Lỗi tải dữ liệu từ Supabase.'
        );
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [supabase, userId, showToast]
  );

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // Lắng nghe Deep Link (?action=add) và message từ Service Worker khi bấm vào thông báo
  useEffect(() => {
    if (loading) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'add' || window.location.hash === '#transaction-form') {
      openQuickAddForm();
      window.history.replaceState({}, '', '/');
    }
  }, [loading, openQuickAddForm]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OPEN_ADD_FORM') {
        openQuickAddForm();
      }
    };
    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
  }, [openQuickAddForm]);

  // Kiểm tra định kỳ mỗi 30 giây xem đã đến giờ nhắc và hôm nay chưa có chi tiêu nào chưa
  useEffect(() => {
    if (loading || !reminderConfig.enabled) return;

    const checkAndNotify = () => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;

      const vnNow = getVNDateParts();
      const nowHHmm = `${String(vnNow.hour).padStart(2, '0')}:${String(vnNow.minute).padStart(2, '0')}`;
      if (nowHHmm < reminderConfig.time) return;

      if (localStorage.getItem(REMINDER_LAST_DATE_KEY) === vnNow.dateStr) return;

      const hasExpenseToday = transactions.some(
        (tx) =>
          tx.type === 'expense' &&
          getVNDateParts(tx.transaction_date).dateStr === vnNow.dateStr
      );
      if (hasExpenseToday) return;

      localStorage.setItem(REMINDER_LAST_DATE_KEY, vnNow.dateStr);
      triggerExpenseReminderNotification(openQuickAddForm);
    };

    checkAndNotify();
    const timer = setInterval(checkAndNotify, 30_000);
    return () => clearInterval(timer);
  }, [loading, reminderConfig.enabled, reminderConfig.time, transactions, openQuickAddForm]);

  // Đăng ký Supabase Realtime để đồng bộ 2 chiều tức thì với Python Desktop
  useEffect(() => {
    const channel = supabase
      .channel(`realtime-expense-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions' },
        () => {
          loadAllData(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'budgets' },
        () => {
          loadAllData(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, userId, loadAllData]);

  const activeMonthKey = period === 'month' ? selectedMonth : currentMonthKey;
  const selectedYear = useMemo(
    () => parseInt(selectedMonth.split('-')[0], 10) || getVNDateParts().year,
    [selectedMonth]
  );

  // Giao dịch trong kỳ đang chọn (Ngày / Tuần / Tháng chọn / Năm)
  const periodTransactions = useMemo(() => {
    if (period === 'month') {
      return transactions.filter(
        (tx) => getVNDateParts(tx.transaction_date).monthKey === selectedMonth
      );
    }
    if (period === 'year') {
      return transactions.filter(
        (tx) => getVNDateParts(tx.transaction_date).year === selectedYear
      );
    }
    return transactions.filter((tx) => isInPeriod(tx.transaction_date, period));
  }, [transactions, period, selectedMonth, selectedYear]);

  // Giao dịch hiển thị trên bảng lịch sử (áp dụng thêm Tìm kiếm + Danh mục)
  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodTransactions.filter((tx) => {
      if (selectedCategory !== 'ALL' && tx.category !== selectedCategory) {
        return false;
      }
      if (q) {
        const inNote = (tx.note || '').toLowerCase().includes(q);
        const inCat = tx.category.toLowerCase().includes(q);
        return inNote || inCat;
      }
      return true;
    });
  }, [periodTransactions, searchQuery, selectedCategory]);

  const activeBudget = useMemo(
    () => budgets.find((b) => b.month_key === activeMonthKey) || null,
    [budgets, activeMonthKey]
  );

  // Tổng chi tiêu của tháng đang hiển thị (cho thẻ Ngân sách tháng)
  const activeMonthExpense = useMemo(() => {
    return transactions.reduce((sum, tx) => {
      if (tx.type !== 'expense') return sum;
      if (getVNDateParts(tx.transaction_date).monthKey === activeMonthKey) {
        return sum + tx.amount;
      }
      return sum;
    }, 0);
  }, [transactions, activeMonthKey]);

  const handleSaveTransaction = async (payload: {
    id?: string;
    transaction_date: string;
    amount: number;
    type: TransactionType;
    category: string;
    note: string;
  }) => {
    if (payload.id) {
      const { error } = await supabase
        .from('transactions')
        .update({
          transaction_date: payload.transaction_date,
          amount: payload.amount,
          type: payload.type,
          category: payload.category,
          note: payload.note,
        })
        .eq('id', payload.id);
      if (error) throw new Error(error.message);
      showToast('success', 'Đã cập nhật giao dịch.');
    } else {
      const { error } = await supabase.from('transactions').insert({
        user_id: userId,
        transaction_date: payload.transaction_date,
        amount: payload.amount,
        type: payload.type,
        category: payload.category,
        note: payload.note,
      });
      if (error) throw new Error(error.message);
      showToast('success', 'Đã lưu giao dịch mới.');
    }
    await loadAllData(true);
  };

  const handleDeleteTransaction = async (id: string) => {
    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) {
      showToast('error', error.message);
      return;
    }
    if (editingTx?.id === id) setEditingTx(null);
    showToast('success', 'Đã xóa giao dịch.');
    await loadAllData(true);
  };

  const handleAddCategory = async (name: string, type: TransactionType) => {
    const { error } = await supabase.from('categories').insert({
      user_id: userId,
      name,
      type,
      color: '#3b82f6',
      is_default: false,
    });
    if (error) throw new Error(error.message);
    showToast('success', `Đã thêm danh mục "${name}".`);
    await loadAllData(true);
  };

  const handleAddPreset = async (payload: {
    label: string;
    amount: number;
    type: TransactionType;
    category: string;
    note: string;
  }) => {
    const { error } = await supabase.from('presets').insert({
      user_id: userId,
      ...payload,
    });
    if (error) throw new Error(error.message);
    showToast('success', `Đã thêm mẫu "${payload.label}".`);
    await loadAllData(true);
  };

  const handleDeletePreset = async (id: string) => {
    const { error } = await supabase.from('presets').delete().eq('id', id);
    if (error) {
      showToast('error', error.message);
      return;
    }
    showToast('success', 'Đã xóa mẫu nhập nhanh.');
    await loadAllData(true);
  };

  const handleSaveBudget = async (amount: number) => {
    const { error } = await supabase.from('budgets').upsert(
      {
        user_id: userId,
        month_key: activeMonthKey,
        amount,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,month_key' }
    );
    if (error) {
      showToast('error', error.message);
      return;
    }
    showToast('success', 'Đã cập nhật ngân sách tháng.');
    await loadAllData(true);
  };

  const handleImportTransactions = async (
    items: ParsedTransactionInput[],
    skipped: number
  ) => {
    // Tự động thêm các danh mục mới xuất hiện trong file JSON nếu chưa có
    const existingKeys = new Set(categories.map((c) => `${c.type}::${c.name}`));
    const missingCategories = new Map<string, { name: string; type: TransactionType }>();
    for (const item of items) {
      const key = `${item.type}::${item.category}`;
      if (!existingKeys.has(key) && !missingCategories.has(key)) {
        missingCategories.set(key, { name: item.category, type: item.type });
      }
    }

    if (missingCategories.size > 0) {
      const { error: catError } = await supabase.from('categories').upsert(
        Array.from(missingCategories.values()).map((c) => ({
          user_id: userId,
          name: c.name,
          type: c.type,
          color: '#3b82f6',
          is_default: false,
        })),
        { onConflict: 'user_id,name,type' }
      );
      if (catError) throw new Error(catError.message);
    }

    // Chèn theo từng lô 200 dòng để tránh giới hạn payload
    const BATCH_SIZE = 200;
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE).map((item) => ({
        user_id: userId,
        transaction_date: item.transaction_date,
        amount: item.amount,
        type: item.type,
        category: item.category,
        note: item.note,
      }));
      const { error } = await supabase.from('transactions').insert(batch);
      if (error) throw new Error(error.message);
    }

    await loadAllData(true);

    // Nếu tháng đang chọn chưa có giao dịch nào trong file vừa nhập, tự chuyển sang tháng mới nhất trong file
    const importedMonths = items
      .map((item) => getVNDateParts(item.transaction_date).monthKey)
      .sort();
    const latestImportedMonth = importedMonths[importedMonths.length - 1];
    if (latestImportedMonth && !importedMonths.includes(selectedMonth)) {
      setSelectedMonth(latestImportedMonth);
      setPeriod('month');
    }

    const skippedNote = skipped > 0 ? ` (bỏ qua ${skipped} dòng không hợp lệ)` : '';
    showToast('success', `Đã nhập ${items.length} giao dịch từ JSON${skippedNote}.`);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Quản lý Chi tiêu
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chào {userEmail}!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReminderOpen(true)}
              title="Cài đặt nhắc nhở ghi chi tiêu"
              className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nhắc nhở</span>
              {reminderConfig.enabled && (
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => loadAllData(true)}
              disabled={syncing}
              title="Đồng bộ dữ liệu mới nhất"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Đồng bộ</span>
            </button>

            <ThemeToggle />

            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50">
          <div
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg border text-sm font-medium ${
              toast.type === 'success'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-rose-600 border-rose-500 text-white'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1800px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <RefreshCw className="w-7 h-7 animate-spin text-blue-600" />
            <p className="text-sm">Đang tải dữ liệu từ Supabase...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Cột trái: Form nhập + Quick Preset */}
            <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-22">
              <TransactionForm
                categories={categories}
                presets={presets}
                editingTransaction={editingTx}
                onCancelEdit={() => setEditingTx(null)}
                onSaveTransaction={handleSaveTransaction}
                onAddCategory={handleAddCategory}
                onAddPreset={handleAddPreset}
                onDeletePreset={handleDeletePreset}
                focusTrigger={formFocusTrigger}
              />
            </div>

            {/* Cột phải: Dashboard Tổng quan tài chính + Lịch sử giao dịch */}
            <div className="lg:col-span-8 space-y-6">
              <FinancialDashboard
                allTransactions={transactions}
                periodTransactions={periodTransactions}
                period={period}
                onPeriodChange={setPeriod}
                selectedMonth={selectedMonth}
                onSelectedMonthChange={setSelectedMonth}
                currentMonthKey={activeMonthKey}
                budgetAmount={activeBudget?.amount || 0}
                currentMonthExpense={activeMonthExpense}
                onSaveBudget={handleSaveBudget}
              />

              <TransactionHistory
                transactions={filteredHistory}
                categories={categories}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedCategory={selectedCategory}
                onCategoryChange={setSelectedCategory}
                editingId={editingTx?.id}
                onEdit={(tx) => {
                  setEditingTx(tx);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onDelete={handleDeleteTransaction}
                onImportTransactions={handleImportTransactions}
                onNotify={showToast}
              />
            </div>
          </div>
        )}
      </main>

      <ReminderModal
        open={reminderOpen}
        config={reminderConfig}
        onChangeConfig={(next) => {
          setReminderConfig(next);
          saveReminderConfig(next);
        }}
        onClose={() => setReminderOpen(false)}
        onDeepLink={openQuickAddForm}
      />
    </div>
  );
}
