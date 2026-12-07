'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Pencil, Target, Check, X } from 'lucide-react';
import { formatVND, parseQuickAmount } from '@/lib/format';

interface BudgetCardProps {
  monthKey: string; // YYYY-MM
  budgetAmount: number;
  currentMonthExpense: number;
  onSaveBudget: (amount: number) => Promise<void>;
}

export function BudgetCard({
  monthKey,
  budgetAmount,
  currentMonthExpense,
  onSaveBudget,
}: BudgetCardProps) {
  const [editing, setEditing] = useState(false);
  const [rawInput, setRawInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [year, month] = monthKey.split('-');
  const monthLabel = `Tháng ${parseInt(month, 10)}/${year}`;

  const percent =
    budgetAmount > 0 ? Math.round((currentMonthExpense / budgetAmount) * 100) : 0;
  const clampedPercent = Math.min(100, Math.max(0, percent));
  const remaining = budgetAmount - currentMonthExpense;

  const isOver = budgetAmount > 0 && currentMonthExpense > budgetAmount;
  const isWarning = budgetAmount > 0 && percent >= 80 && !isOver;

  const barColor = isOver
    ? 'bg-rose-500'
    : isWarning
    ? 'bg-amber-500'
    : 'bg-emerald-500';

  const badgeClass = isOver
    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800'
    : isWarning
    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';

  const startEdit = () => {
    setRawInput(budgetAmount > 0 ? String(budgetAmount) : '');
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickAmount(rawInput);
    if (parsed === null && rawInput.trim() !== '0') return;
    setSaving(true);
    try {
      await onSaveBudget(parsed ?? 0);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Ngân sách {monthLabel}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {budgetAmount > 0
                ? `Hạn mức: ${formatVND(budgetAmount)}`
                : 'Chưa đặt hạn mức chi tiêu tháng này'}
            </p>
          </div>
        </div>

        {!editing ? (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{budgetAmount > 0 ? 'Đổi hạn mức' : 'Đặt hạn mức'}</span>
          </button>
        ) : (
          <form onSubmit={handleSave} className="flex items-center gap-1.5">
            <input
              type="text"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="VD: 5m, 5tr, 5000k"
              autoFocus
              className="w-36 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={saving}
              className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
              title="Lưu hạn mức"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
              title="Hủy"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>

      {budgetAmount > 0 && (
        <div className="space-y-2">
          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barColor}`}
              style={{ width: `${clampedPercent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              Đã chi:{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatVND(currentMonthExpense)}
              </strong>{' '}
              ({percent}%)
            </span>

            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-medium ${badgeClass}`}
            >
              {isOver || isWarning ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              {isOver
                ? `Vượt mức ${formatVND(Math.abs(remaining))}`
                : isWarning
                ? `Sắp chạm hạn mức (còn ${formatVND(remaining)})`
                : `Còn lại ${formatVND(remaining)}`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
