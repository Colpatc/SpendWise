'use client';

import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
  ReferenceLine,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  PieChart as PieChartIcon,
  FileSpreadsheet,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { PeriodFilter, Transaction } from '@/types/database';
import { formatCompactVND, formatVND } from '@/lib/format';
import {
  formatVNDateShort,
  getCalendarWeekIndex,
  getCalendarWeeksOfMonth,
  getVNDateParts,
} from '@/lib/timezone';
import { BudgetCard } from './BudgetCard';
import { MonthDetailModal, type ChartBucketDetail, type DailyRange } from './MonthDetailModal';

const CHART_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#64748b',
];

type DashboardTab = 'trend' | 'category' | 'report' | 'metrics';

interface FinancialDashboardProps {
  allTransactions: Transaction[];
  periodTransactions: Transaction[];
  period: PeriodFilter;
  onPeriodChange: (period: PeriodFilter) => void;
  selectedMonth: string;
  onSelectedMonthChange: (monthKey: string) => void;
  currentMonthKey: string;
  budgetAmount: number;
  currentMonthExpense: number;
  onSaveBudget: (amount: number) => Promise<void>;
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  const ny = d.getUTCFullYear();
  const nm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

export function FinancialDashboard({
  allTransactions,
  periodTransactions,
  period,
  onPeriodChange,
  selectedMonth,
  onSelectedMonthChange,
  currentMonthKey,
  budgetAmount,
  currentMonthExpense,
  onSaveBudget,
}: FinancialDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('trend');
  const [selectedBarDetail, setSelectedBarDetail] = useState<ChartBucketDetail | null>(null);

  const vnNow = useMemo(() => getVNDateParts(), []);
  const selectedYear = useMemo(
    () => parseInt(selectedMonth.split('-')[0], 10) || vnNow.year,
    [selectedMonth, vnNow.year]
  );

  // Tổng Thu, Tổng Chi, Số dư trong kỳ đang lọc
  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of periodTransactions) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return {
      income,
      expense,
      balance: income - expense,
    };
  }, [periodTransactions]);

  // Dữ liệu biểu đồ cột biến động chi tiêu
  const barChartData = useMemo(() => {
    const expenses = allTransactions.filter((t) => t.type === 'expense');

    if (period === 'year') {
      // 12 tháng của năm đang chọn — hỗ trợ click mở Chi tiết tháng
      const months = Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        return {
          label: `T${m}`,
          fullLabel: `Tháng ${m}/${selectedYear}`,
          detailTitle: `Chi tiết - Tháng ${m}/${selectedYear}`,
          showWeeklyChart: true,
          monthContext: { year: selectedYear, month: m } as
            | { year: number; month: number }
            | undefined,
          dailyRange: undefined as DailyRange | undefined,
          showSessionChart: false,
          amount: 0,
          transactions: [] as Transaction[],
        };
      });

      for (const tx of expenses) {
        const p = getVNDateParts(tx.transaction_date);
        if (p.year === selectedYear) {
          months[p.month - 1].amount += tx.amount;
          months[p.month - 1].transactions.push(tx);
        }
      }
      return months;
    }

    if (period === 'month') {
      // Chia tuần theo lịch thực tế (bắt đầu T2, kết thúc CN)
      const [yStr, mStr] = selectedMonth.split('-');
      const yNum = parseInt(yStr, 10);
      const mNum = parseInt(mStr, 10);
      const monthLabel = `Tháng ${mNum}/${yStr}`;
      const calWeeks = getCalendarWeeksOfMonth(yNum, mNum);
      const weeks = calWeeks.map((cw) => ({
        label: cw.label,
        fullLabel: `${cw.label} (${monthLabel})`,
        detailTitle: `Chi tiết - ${cw.label} (${monthLabel})`,
        showWeeklyChart: false,
        monthContext: undefined as { year: number; month: number } | undefined,
        dailyRange: { year: yNum, month: mNum, weekNumber: cw.weekNumber } as
          | DailyRange
          | undefined,
        showSessionChart: false,
        amount: 0,
        transactions: [] as Transaction[],
      }));
      for (const tx of periodTransactions) {
        if (tx.type !== 'expense') continue;
        const p = getVNDateParts(tx.transaction_date);
        const idx = getCalendarWeekIndex(yNum, mNum, p.day) - 1;
        if (weeks[idx]) {
          weeks[idx].amount += tx.amount;
          weeks[idx].transactions.push(tx);
        }
      }
      return weeks;
    }

    if (period === 'week') {
      // Thứ 2 -> CN
      const fullDayNames = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
      const days = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((label, idx) => ({
        label,
        fullLabel: fullDayNames[idx],
        detailTitle: `Chi tiết - ${fullDayNames[idx]}`,
        showWeeklyChart: false,
        monthContext: undefined as { year: number; month: number } | undefined,
        dailyRange: undefined as DailyRange | undefined,
        showSessionChart: true,
        amount: 0,
        transactions: [] as Transaction[],
      }));
      for (const tx of periodTransactions) {
        if (tx.type !== 'expense') continue;
        const p = getVNDateParts(tx.transaction_date);
        const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
        const idx = dow === 0 ? 6 : dow - 1;
        days[idx].amount += tx.amount;
        days[idx].transactions.push(tx);
      }
      return days;
    }

    // period === 'day': Nhóm theo khung giờ trong ngày
    const buckets = [
      {
        label: 'Sáng',
        fullLabel: '00:00 - 11:59',
        detailTitle: 'Chi tiết - Buổi Sáng (00:00 - 11:59)',
        showWeeklyChart: false,
        monthContext: undefined as { year: number; month: number } | undefined,
        dailyRange: undefined as DailyRange | undefined,
        showSessionChart: false,
        amount: 0,
        transactions: [] as Transaction[],
      },
      {
        label: 'Chiều',
        fullLabel: '12:00 - 17:59',
        detailTitle: 'Chi tiết - Buổi Chiều (12:00 - 17:59)',
        showWeeklyChart: false,
        monthContext: undefined as { year: number; month: number } | undefined,
        dailyRange: undefined as DailyRange | undefined,
        showSessionChart: false,
        amount: 0,
        transactions: [] as Transaction[],
      },
      {
        label: 'Tối',
        fullLabel: '18:00 - 23:59',
        detailTitle: 'Chi tiết - Buổi Tối (18:00 - 23:59)',
        showWeeklyChart: false,
        monthContext: undefined as { year: number; month: number } | undefined,
        dailyRange: undefined as DailyRange | undefined,
        showSessionChart: false,
        amount: 0,
        transactions: [] as Transaction[],
      },
    ];
    for (const tx of periodTransactions) {
      if (tx.type !== 'expense') continue;
      const p = getVNDateParts(tx.transaction_date);
      const idx = p.hour < 12 ? 0 : p.hour < 18 ? 1 : 2;
      buckets[idx].amount += tx.amount;
      buckets[idx].transactions.push(tx);
    }
    return buckets;
  }, [allTransactions, periodTransactions, period, selectedYear, selectedMonth]);

  const openBarDetailByIndex = (idx: number) => {
    const target = barChartData[idx];
    if (!target) return;
    setSelectedBarDetail({
      title: target.detailTitle,
      transactions: target.transactions,
      showWeeklyChart: target.showWeeklyChart,
      monthContext: target.monthContext,
      dailyRange: target.dailyRange,
      showSessionChart: target.showSessionChart,
    });
  };

  const avgBarAmount = useMemo(() => {
    const nonZero = barChartData.filter((d) => d.amount > 0);
    if (nonZero.length === 0) return 0;
    const sum = nonZero.reduce((acc, d) => acc + d.amount, 0);
    return Math.round(sum / nonZero.length);
  }, [barChartData]);

  // Dữ liệu Donut chart phân bổ danh mục chi tiêu trong kỳ
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { amount: number; count: number }>();
    let totalExp = 0;

    for (const tx of periodTransactions) {
      if (tx.type !== 'expense') continue;
      totalExp += tx.amount;
      const cur = map.get(tx.category) || { amount: 0, count: 0 };
      cur.amount += tx.amount;
      cur.count += 1;
      map.set(tx.category, cur);
    }

    const items = Array.from(map.entries())
      .map(([name, stat]) => ({
        name,
        value: stat.amount,
        count: stat.count,
        avg: Math.round(stat.amount / stat.count),
        percent: totalExp > 0 ? Math.round((stat.amount / totalExp) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);

    return { totalExp, items };
  }, [periodTransactions]);

  // Top 5 giao dịch chi tiêu lớn nhất trong kỳ
  const topExpenses = useMemo(() => {
    return periodTransactions
      .filter((t) => t.type === 'expense')
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [periodTransactions]);

  // Các chỉ số quan trọng
  const keyMetrics = useMemo(() => {
    const expenses = periodTransactions.filter((t) => t.type === 'expense');

    // Nhóm theo ngày YYYY-MM-DD
    const dayMap = new Map<string, number>();
    for (const tx of expenses) {
      const p = getVNDateParts(tx.transaction_date);
      dayMap.set(p.dateStr, (dayMap.get(p.dateStr) || 0) + tx.amount);
    }

    let highestDay = { dateStr: '', amount: 0 };
    for (const [dateStr, amount] of dayMap.entries()) {
      if (amount > highestDay.amount) {
        highestDay = { dateStr, amount };
      }
    }

    // Số ngày trong kỳ để tính trung bình chi/ngày
    let dayCount = 1;
    if (period === 'week') dayCount = 7;
    else if (period === 'month') {
      if (selectedMonth === vnNow.monthKey) {
        dayCount = vnNow.day;
      } else {
        const [sy, sm] = selectedMonth.split('-').map((v) => parseInt(v, 10));
        dayCount = new Date(Date.UTC(sy, sm, 0)).getUTCDate() || 30;
      }
    } else if (period === 'year') {
      if (selectedYear === vnNow.year) {
        const startOfYear = Date.UTC(vnNow.year, 0, 1);
        const today = Date.UTC(vnNow.year, vnNow.month - 1, vnNow.day);
        dayCount = Math.max(1, Math.floor((today - startOfYear) / 86_400_000) + 1);
      } else {
        dayCount = 365;
      }
    }

    const avgPerDay = Math.round(summary.expense / dayCount);

    // So sánh tháng đang xem với tháng liền trước đó
    const prevMonthKey = shiftMonthKey(currentMonthKey, -1);

    let prevMonthExpense = 0;
    for (const tx of allTransactions) {
      if (tx.type !== 'expense') continue;
      if (getVNDateParts(tx.transaction_date).monthKey === prevMonthKey) {
        prevMonthExpense += tx.amount;
      }
    }

    let momChangePercent: number | null = null;
    if (prevMonthExpense > 0) {
      momChangePercent = Math.round(
        ((currentMonthExpense - prevMonthExpense) / prevMonthExpense) * 100
      );
    }

    const savingsRate =
      summary.income > 0
        ? Math.round(((summary.income - summary.expense) / summary.income) * 100)
        : null;

    return {
      avgPerDay,
      highestDay,
      prevMonthExpense,
      momChangePercent,
      savingsRate,
    };
  }, [
    periodTransactions,
    allTransactions,
    period,
    vnNow.year,
    vnNow.month,
    vnNow.day,
    vnNow.monthKey,
    selectedMonth,
    selectedYear,
    currentMonthKey,
    summary.expense,
    summary.income,
    currentMonthExpense,
  ]);

  const periodOptions: { key: PeriodFilter; label: string }[] = [
    { key: 'day', label: 'Ngày' },
    { key: 'week', label: 'Tuần' },
    { key: 'month', label: 'Tháng' },
    { key: 'year', label: 'Năm' },
  ];

  const tabs: { key: DashboardTab; label: string; icon: React.ReactNode }[] = [
    { key: 'trend', label: 'Biến động chi tiêu', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { key: 'category', label: 'Phân bổ danh mục', icon: <PieChartIcon className="w-3.5 h-3.5" /> },
    { key: 'report', label: 'Báo cáo chi tiết', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
    { key: 'metrics', label: 'Chỉ số quan trọng', icon: <Sparkles className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      {/* Header Dashboard + Bộ lọc Ngày/Tuần/Tháng/Năm */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Tổng quan tài chính
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Múi giờ chuẩn Việt Nam (UTC+7)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {period === 'month' && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <button
                type="button"
                onClick={() => onSelectedMonthChange(shiftMonthKey(selectedMonth, -1))}
                title="Tháng trước"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) onSelectedMonthChange(e.target.value);
                }}
                aria-label="Chọn tháng xem chi tiêu"
                className="px-1.5 py-1 text-xs font-semibold bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onSelectedMonthChange(shiftMonthKey(selectedMonth, 1))}
                title="Tháng sau"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {period === 'year' && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <button
                type="button"
                onClick={() =>
                  onSelectedMonthChange(`${selectedYear - 1}-${selectedMonth.split('-')[1]}`)
                }
                title="Năm trước"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
                Năm {selectedYear}
              </span>
              <button
                type="button"
                onClick={() =>
                  onSelectedMonthChange(`${selectedYear + 1}-${selectedMonth.split('-')[1]}`)
                }
                title="Năm sau"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="inline-flex p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            {periodOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onPeriodChange(opt.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  period === opt.key
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3 Thẻ Tổng Thu / Tổng Chi / Số dư */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Tổng Thu trong kỳ</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatVND(summary.income)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Tổng Chi trong kỳ</span>
            <ArrowDownRight className="w-4 h-4 text-rose-500" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-rose-600 dark:text-rose-400">
            {formatVND(summary.expense)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Số dư còn lại</span>
            <Wallet className="w-4 h-4 text-blue-500" />
          </div>
          <p
            className={`mt-1.5 text-xl font-bold ${
              summary.balance >= 0
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatVND(summary.balance)}
          </p>
        </div>
      </div>

      {/* Ngân sách tháng */}
      <BudgetCard
        monthKey={currentMonthKey}
        budgetAmount={budgetAmount}
        currentMonthExpense={currentMonthExpense}
        onSaveBudget={onSaveBudget}
      />

      {/* Khu vực Biểu đồ & Báo cáo 4 Tabs */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === tab.key
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {activeTab === 'trend' && (
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              {avgBarAmount > 0 && (
                <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                  <span className="w-4 border-t-2 border-dashed border-amber-500 inline-block" />
                  Trung bình: {formatVND(avgBarAmount)}
                </span>
              )}
              <span className="text-slate-400 dark:text-slate-500">
                Bấm vào ô cột để xem chi tiết
              </span>
            </div>
          )}
        </div>

        {/* TAB 1: Biến động chi tiêu */}
        {activeTab === 'trend' && (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barChartData}
                margin={{ top: 26, right: 12, left: -8, bottom: 4 }}
                className="cursor-pointer"
                onClick={(state) => {
                  if (!state) return;
                  const rawIdx = state.activeTooltipIndex;
                  const parsedIdx =
                    typeof rawIdx === 'number'
                      ? rawIdx
                      : typeof rawIdx === 'string' && rawIdx !== ''
                        ? Number(rawIdx)
                        : -1;
                  const idx =
                    parsedIdx >= 0
                      ? parsedIdx
                      : barChartData.findIndex((d) => d.label === state.activeLabel);
                  if (idx >= 0) openBarDetailByIndex(idx);
                }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                <XAxis
                  dataKey="label"
                  interval={0}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCompactVND(Number(v))}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [formatVND(Number(value ?? 0)), 'Chi tiêu']}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullLabel || ''
                  }
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                {avgBarAmount > 0 && (
                  <ReferenceLine
                    y={avgBarAmount}
                    stroke="#f59e0b"
                    strokeDasharray="5 5"
                    strokeWidth={1.5}
                    label={{
                      value: `TB: ${formatCompactVND(avgBarAmount)}`,
                      position: 'insideTopRight',
                      fill: '#f59e0b',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  />
                )}
                <Bar
                  dataKey="amount"
                  fill="#3b82f6"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={42}
                  background={{ fill: 'rgba(148, 163, 184, 0.05)', radius: 6, cursor: 'pointer' }}
                  className="cursor-pointer"
                  onClick={(_, index) => openBarDetailByIndex(index)}
                >
                  <LabelList
                    dataKey="amount"
                    position="top"
                    formatter={(v) => {
                      const n = Number(v ?? 0);
                      return n > 0 ? formatCompactVND(n) : '';
                    }}
                    style={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* TAB 2: Phân bổ danh mục (Donut Chart) */}
        {activeTab === 'category' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {categoryBreakdown.items.length === 0 ? (
              <div className="md:col-span-12 py-14 text-center text-sm text-slate-400">
                Chưa có dữ liệu chi tiêu trong kỳ này.
              </div>
            ) : (
              <>
                <div className="md:col-span-6 relative h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryBreakdown.items}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={65}
                        outerRadius={100}
                        paddingAngle={2}
                      >
                        {categoryBreakdown.items.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => formatVND(Number(value ?? 0))}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-xs text-slate-400">Tổng chi</span>
                    <span className="text-base font-bold text-slate-900 dark:text-white">
                      {formatCompactVND(categoryBreakdown.totalExp)}
                    </span>
                  </div>
                </div>

                <div className="md:col-span-6 space-y-2">
                  {categoryBreakdown.items.map((item, idx) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{
                            backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {item.name}
                        </span>
                        <span className="text-xs text-slate-400">({item.count} lần)</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {formatVND(item.value)}
                        </span>
                        <span className="ml-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                          {item.percent}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: Báo cáo chi tiết */}
        {activeTab === 'report' && (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                Tổng hợp theo danh mục
              </h3>
              {categoryBreakdown.items.length === 0 ? (
                <p className="text-sm text-slate-400">Chưa có dữ liệu chi tiêu trong kỳ.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="py-2 px-3 rounded-l-lg">Danh mục</th>
                        <th className="py-2 px-3">Số lần</th>
                        <th className="py-2 px-3">Tổng chi</th>
                        <th className="py-2 px-3">Trung bình/lần</th>
                        <th className="py-2 px-3 rounded-r-lg text-right">Tỷ trọng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {categoryBreakdown.items.map((item) => (
                        <tr key={item.name}>
                          <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                            {item.name}
                          </td>
                          <td className="py-2 px-3 text-slate-500">{item.count}</td>
                          <td className="py-2 px-3 font-semibold text-rose-600 dark:text-rose-400">
                            {formatVND(item.value)}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                            {formatVND(item.avg)}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-blue-600 dark:text-blue-400">
                            {item.percent}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {topExpenses.length > 0 && (
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                  Top 5 khoản chi lớn nhất trong kỳ
                </h3>
                <div className="space-y-1.5">
                  {topExpenses.map((tx, index) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-white truncate">
                          {tx.note || tx.category}
                        </span>
                        <span className="text-xs text-slate-400 shrink-0">
                          ({tx.category} • {formatVNDateShort(tx.transaction_date)})
                        </span>
                      </div>
                      <span className="font-bold text-rose-600 dark:text-rose-400 shrink-0">
                        {formatVND(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Chỉ số quan trọng */}
        {activeTab === 'metrics' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <CalendarDays className="w-4 h-4 text-blue-500" />
                <span>Trung bình chi / ngày (trong kỳ)</span>
              </div>
              <p className="text-lg font-bold text-slate-900 dark:text-white">
                {formatVND(keyMetrics.avgPerDay)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Ngày chi tiêu cao nhất trong kỳ
              </div>
              {keyMetrics.highestDay.amount > 0 ? (
                <>
                  <p className="text-lg font-bold text-rose-600 dark:text-rose-400">
                    {formatVND(keyMetrics.highestDay.amount)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Ngày {keyMetrics.highestDay.dateStr.split('-').reverse().join('/')}
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-400">Chưa có dữ liệu</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                So sánh tháng này với tháng trước
              </div>
              {keyMetrics.momChangePercent === null ? (
                <p className="text-sm text-slate-400">
                  Tháng trước chưa có dữ liệu chi tiêu để so sánh
                </p>
              ) : (
                <>
                  <p
                    className={`text-lg font-bold ${
                      keyMetrics.momChangePercent > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {keyMetrics.momChangePercent > 0 ? '+' : ''}
                    {keyMetrics.momChangePercent}%
                  </p>
                  <p className="text-xs text-slate-500">
                    Tháng trước: {formatVND(keyMetrics.prevMonthExpense)}
                  </p>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tỷ lệ tiết kiệm trong kỳ
              </div>
              {keyMetrics.savingsRate === null ? (
                <p className="text-sm text-slate-400">Chưa có khoản thu nhập trong kỳ</p>
              ) : (
                <p
                  className={`text-lg font-bold ${
                    keyMetrics.savingsRate >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {keyMetrics.savingsRate}%
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Chi tiết khi bấm vào ô cột */}
      <MonthDetailModal
        detail={selectedBarDetail}
        onClose={() => setSelectedBarDetail(null)}
      />
    </div>
  );
}
