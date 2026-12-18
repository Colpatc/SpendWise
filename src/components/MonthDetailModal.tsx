'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LabelList,
} from 'recharts';
import type { Transaction } from '@/types/database';
import { formatCompactVND, formatVND } from '@/lib/format';
import {
  formatVNDateTime,
  getCalendarWeekIndex,
  getCalendarWeeksOfMonth,
  getVNDateParts,
} from '@/lib/timezone';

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

export interface DailyRange {
  year: number;
  month: number; // 1-12
  weekNumber: number; // 1..6
}

export interface ChartBucketDetail {
  title: string;
  transactions: Transaction[];
  showWeeklyChart?: boolean;
  monthContext?: { year: number; month: number };
  dailyRange?: DailyRange;
  showSessionChart?: boolean;
}

interface MonthDetailModalProps {
  detail: ChartBucketDetail | null;
  onClose: () => void;
}

export function MonthDetailModal({ detail, onClose }: MonthDetailModalProps) {
  const [drillStack, setDrillStack] = useState<ChartBucketDetail[]>([]);

  useEffect(() => {
    setDrillStack([]);
  }, [detail]);

  const activeDetail = drillStack.length > 0 ? drillStack[drillStack.length - 1] : detail;

  const expenses = useMemo(() => {
    if (!activeDetail) return [];
    return activeDetail.transactions.filter((tx) => tx.type === 'expense');
  }, [activeDetail]);

  const totalExpense = useMemo(
    () => expenses.reduce((sum, tx) => sum + tx.amount, 0),
    [expenses]
  );

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of expenses) {
      map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({
        name,
        value,
        percent: totalExpense > 0 ? Math.round((value / totalExpense) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [expenses, totalExpense]);

  // Dữ liệu theo tuần thực tế (T2 -> CN) trong tháng
  const weeklyData = useMemo(() => {
    const ctx = activeDetail?.monthContext;
    if (!ctx) return [];
    const calWeeks = getCalendarWeeksOfMonth(ctx.year, ctx.month);
    const weeks = calWeeks.map((cw) => ({
      weekNumber: cw.weekNumber,
      name: cw.label,
      amount: 0,
      transactions: [] as Transaction[],
    }));
    for (const tx of expenses) {
      const parts = getVNDateParts(tx.transaction_date);
      if (parts.year !== ctx.year || parts.month !== ctx.month) continue;
      const idx = getCalendarWeekIndex(ctx.year, ctx.month, parts.day) - 1;
      if (weeks[idx]) {
        weeks[idx].amount += tx.amount;
        weeks[idx].transactions.push(tx);
      }
    }
    return weeks;
  }, [activeDetail?.monthContext, expenses]);

  // Dữ liệu từng ngày trong tuần (bắt đầu T2, kết thúc CN; ngày ngoài tháng để trống)
  const dailyData = useMemo(() => {
    const range = activeDetail?.dailyRange;
    if (!range) return [];
    const calWeeks = getCalendarWeeksOfMonth(range.year, range.month);
    const targetWeek = calWeeks.find((w) => w.weekNumber === range.weekNumber);
    if (!targetWeek) return [];

    const mm = String(range.month).padStart(2, '0');
    const days = targetWeek.slots.map((slot) => ({
      name: slot.label,
      dayNum: slot.day,
      inMonth: slot.day !== null,
      fullLabel:
        slot.day !== null
          ? `${slot.fullDayName} (${String(slot.day).padStart(2, '0')}/${mm}/${range.year})`
          : `${slot.fullDayName} (Ngoài tháng)`,
      detailTitle:
        slot.day !== null
          ? `Chi tiết - ${slot.fullDayName} (${String(slot.day).padStart(2, '0')}/${mm}/${range.year})`
          : '',
      amount: 0,
      transactions: [] as Transaction[],
    }));

    for (const tx of expenses) {
      const parts = getVNDateParts(tx.transaction_date);
      const idx = days.findIndex((d) => d.inMonth && d.dayNum === parts.day);
      if (idx >= 0) {
        days[idx].amount += tx.amount;
        days[idx].transactions.push(tx);
      }
    }
    return days;
  }, [activeDetail?.dailyRange, expenses]);

  // Dữ liệu theo buổi (Sáng / Chiều / Tối) khi xem chi tiết 1 ngày
  const sessionData = useMemo(() => {
    if (!activeDetail?.showSessionChart) return [];
    const buckets = [
      { name: 'Sáng', fullLabel: '00:00 - 11:59', amount: 0 },
      { name: 'Chiều', fullLabel: '12:00 - 17:59', amount: 0 },
      { name: 'Tối', fullLabel: '18:00 - 23:59', amount: 0 },
    ];
    for (const tx of expenses) {
      const p = getVNDateParts(tx.transaction_date);
      const idx = p.hour < 12 ? 0 : p.hour < 18 ? 1 : 2;
      buckets[idx].amount += tx.amount;
    }
    return buckets;
  }, [activeDetail?.showSessionChart, expenses]);

  if (!activeDetail) return null;

  const { title, showWeeklyChart, dailyRange, showSessionChart } = activeDetail;
  const hasSecondaryChart = Boolean(showWeeklyChart || dailyRange || showSessionChart);

  const handleWeekClick = (weekIdx: number) => {
    const ctx = activeDetail.monthContext;
    const week = weeklyData[weekIdx];
    if (!ctx || !week) return;
    setDrillStack((prev) => [
      ...prev,
      {
        title: `Chi tiết - ${week.name} (Tháng ${ctx.month}/${ctx.year})`,
        transactions: week.transactions,
        dailyRange: {
          year: ctx.year,
          month: ctx.month,
          weekNumber: week.weekNumber,
        },
      },
    ]);
  };

  const handleDayClick = (dayIdx: number) => {
    const day = dailyData[dayIdx];
    if (!day || !day.inMonth) return;
    setDrillStack((prev) => [
      ...prev,
      {
        title: day.detailTitle,
        transactions: day.transactions,
        showSessionChart: true,
      },
    ]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-5 sm:p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            {drillStack.length > 0 && (
              <button
                type="button"
                onClick={() => setDrillStack((prev) => prev.slice(0, -1))}
                title="Quay lại"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại</span>
              </button>
            )}
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tổng chi tiêu:{' '}
                <strong className="text-rose-600 dark:text-rose-400">
                  {formatVND(totalExpense)}
                </strong>{' '}
                ({expenses.length} giao dịch)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Biểu đồ chi tiết */}
        <div className={`grid grid-cols-1 ${hasSecondaryChart ? 'md:grid-cols-2' : ''} gap-6`}>
          {/* Donut Phân bổ danh mục */}
          <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white text-center">
              Phân bổ danh mục
            </h3>
            {categoryData.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-sm text-slate-400">
                Không có dữ liệu chi tiêu
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {categoryData.map((_, idx) => (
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
                    <span className="text-[11px] text-slate-400">Tổng</span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {formatCompactVND(totalExpense)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {categoryData.map((item, idx) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/60"
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                        <span className="truncate text-slate-700 dark:text-slate-300">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-semibold text-slate-900 dark:text-white shrink-0">
                        {item.percent}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Cột Biến động theo tuần (khi xem chi tiết tháng — bấm vào tuần để xem từng ngày) */}
          {showWeeklyChart && (
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Biến động theo tuần
                </h3>
                <span className="text-[11px] text-slate-400">Bấm vào tuần để xem từng ngày</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={weeklyData}
                    margin={{ top: 24, right: 12, left: -12, bottom: 4 }}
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
                          : weeklyData.findIndex((w) => w.name === state.activeLabel);
                      if (idx >= 0) handleWeekClick(idx);
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                    <XAxis
                      dataKey="name"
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
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="amount"
                      fill="#2563eb"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                      background={{
                        fill: 'rgba(148, 163, 184, 0.05)',
                        radius: 6,
                        cursor: 'pointer',
                      }}
                      onClick={(_, index) => handleWeekClick(index)}
                    >
                      <LabelList
                        dataKey="amount"
                        position="top"
                        formatter={(v) => {
                          const n = Number(v ?? 0);
                          return n > 0 ? formatCompactVND(n) : '';
                        }}
                        style={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Cột Chi tiêu từng ngày trong tuần (T2 -> CN, bấm vào ngày để xem chi tiết ngày) */}
          {dailyRange && (
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Chi tiêu từng ngày trong tuần
                </h3>
                <span className="text-[11px] text-slate-400">Bấm vào thứ để xem chi tiết ngày</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailyData}
                    margin={{ top: 24, right: 12, left: -12, bottom: 4 }}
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
                          : dailyData.findIndex((d) => d.name === state.activeLabel);
                      if (idx >= 0) handleDayClick(idx);
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                    <XAxis
                      dataKey="name"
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
                      formatter={(value, _name, item) => {
                        const inMonth = item?.payload?.inMonth;
                        if (!inMonth) return ['Ngoài tháng (trống)', 'Trạng thái'];
                        return [formatVND(Number(value ?? 0)), 'Chi tiêu'];
                      }}
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.fullLabel || ''
                      }
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="amount"
                      fill="#2563eb"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                      background={{
                        fill: 'rgba(148, 163, 184, 0.05)',
                        radius: 6,
                        cursor: 'pointer',
                      }}
                      onClick={(_, index) => handleDayClick(index)}
                    >
                      <LabelList
                        dataKey="amount"
                        position="top"
                        formatter={(v) => {
                          const n = Number(v ?? 0);
                          return n > 0 ? formatCompactVND(n) : '';
                        }}
                        style={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Cột Chi tiêu theo buổi (khi xem chi tiết 1 ngày cụ thể) */}
          {showSessionChart && (
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white text-center">
                Chi tiêu theo buổi trong ngày
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={sessionData}
                    margin={{ top: 24, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                    <XAxis
                      dataKey="name"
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
                    <Bar dataKey="amount" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={44}>
                      <LabelList
                        dataKey="amount"
                        position="top"
                        formatter={(v) => {
                          const n = Number(v ?? 0);
                          return n > 0 ? formatCompactVND(n) : '';
                        }}
                        style={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* Bảng chi tiết giao dịch */}
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Danh sách chi tiêu
          </h3>
          {expenses.length === 0 ? (
            <p className="text-sm text-slate-400">Không có giao dịch nào.</p>
          ) : (
            <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-100 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Thời gian</th>
                    <th className="py-2 px-3">Số tiền</th>
                    <th className="py-2 px-3">Danh mục</th>
                    <th className="py-2 px-3">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {expenses.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2 px-3 whitespace-nowrap text-xs text-slate-500 font-mono">
                        {formatVNDateTime(tx.transaction_date)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-semibold text-rose-600 dark:text-rose-400">
                        {formatVND(tx.amount)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">{tx.category}</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                        {tx.note || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
