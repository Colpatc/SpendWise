'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Save,
  X,
  Zap,
  Trash2,
  FolderPlus,
  Loader2,
  Check,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { Category, Preset, Transaction, TransactionType } from '@/types/database';
import { formatCompactVND, formatVND, parseQuickAmount } from '@/lib/format';
import { getVNDateParts } from '@/lib/timezone';

type TimeSlot = 'morning' | 'afternoon' | 'evening';

const TIME_SLOT_HOURS: Record<TimeSlot, string> = {
  morning: '08:00:00',
  afternoon: '14:00:00',
  evening: '20:00:00',
};

function getTimeSlotFromHour(hour: number): TimeSlot {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

function getDefaultDateAndSlot(iso?: string): { date: string; slot: TimeSlot } {
  const parts = getVNDateParts(iso);
  return {
    date: parts.dateStr,
    slot: getTimeSlotFromHour(parts.hour),
  };
}

interface TransactionFormProps {
  categories: Category[];
  presets: Preset[];
  editingTransaction: Transaction | null;
  onCancelEdit: () => void;
  onSaveTransaction: (payload: {
    id?: string;
    transaction_date: string;
    amount: number;
    type: TransactionType;
    category: string;
    note: string;
  }) => Promise<void>;
  onAddCategory: (name: string, type: TransactionType) => Promise<void>;
  onAddPreset: (payload: {
    label: string;
    amount: number;
    type: TransactionType;
    category: string;
    note: string;
  }) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
  focusTrigger?: number;
}

export function TransactionForm({
  categories,
  presets,
  editingTransaction,
  onCancelEdit,
  onSaveTransaction,
  onAddCategory,
  onAddPreset,
  onDeletePreset,
  focusTrigger = 0,
}: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [dateInput, setDateInput] = useState<string>(() => getDefaultDateAndSlot().date);
  const [timeSlot, setTimeSlot] = useState<TimeSlot>(() => getDefaultDateAndSlot().slot);
  const [amountRaw, setAmountRaw] = useState<string>('');
  const [category, setCategory] = useState<string>('Ăn uống');
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState(false);

  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const formCardRef = useRef<HTMLDivElement | null>(null);

  // State thêm danh mục mới
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [addingCat, setAddingCat] = useState(false);

  // State thêm preset mới
  const [showNewPreset, setShowNewPreset] = useState(false);
  const [presetLabel, setPresetLabel] = useState('');
  const [presetAmountRaw, setPresetAmountRaw] = useState('');
  const [presetCategory, setPresetCategory] = useState('Ăn uống');
  const [presetNote, setPresetNote] = useState('');
  const [addingPreset, setAddingPreset] = useState(false);
  const [managingPresets, setManagingPresets] = useState(false);
  const [runningPresetId, setRunningPresetId] = useState<string | null>(null);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  // Mở nhanh & focus ô nhập số tiền khi bấm từ thông báo nhắc nhở (Deep Link)
  useEffect(() => {
    if (focusTrigger <= 0) return;
    setType('expense');
    setHighlighted(true);
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const focusTimer = setTimeout(() => {
      amountInputRef.current?.focus();
    }, 150);
    const highlightTimer = setTimeout(() => {
      setHighlighted(false);
    }, 1800);
    return () => {
      clearTimeout(focusTimer);
      clearTimeout(highlightTimer);
    };
  }, [focusTrigger]);

  // Đồng bộ form khi chọn Sửa giao dịch
  useEffect(() => {
    if (editingTransaction) {
      const { date, slot } = getDefaultDateAndSlot(editingTransaction.transaction_date);
      setType(editingTransaction.type);
      setDateInput(date);
      setTimeSlot(slot);
      setAmountRaw(String(editingTransaction.amount));
      setCategory(editingTransaction.category);
      setNote(editingTransaction.note || '');
      setFormError(null);
    } else {
      const { date, slot } = getDefaultDateAndSlot();
      setDateInput(date);
      setTimeSlot(slot);
      setAmountRaw('');
      setNote('');
      setFormError(null);
    }
  }, [editingTransaction]);

  // Đảm bảo category luôn hợp lệ khi đổi type (expense <-> income)
  useEffect(() => {
    if (editingTransaction && editingTransaction.type === type) return;
    if (filteredCategories.length > 0) {
      const exists = filteredCategories.some((c) => c.name === category);
      if (!exists) {
        setCategory(filteredCategories[0].name);
      }
    }
  }, [type, filteredCategories, category, editingTransaction]);

  const parsedAmount = useMemo(() => parseQuickAmount(amountRaw), [amountRaw]);
  const parsedPresetAmount = useMemo(
    () => parseQuickAmount(presetAmountRaw),
    [presetAmountRaw]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!parsedAmount) {
      setFormError('Số tiền không hợp lệ (VD: 50k, 1.5m, 1.5tr hoặc 50000).');
      return;
    }

    if (!category) {
      setFormError('Vui lòng chọn danh mục.');
      return;
    }

    setSaving(true);
    try {
      const safeDate = dateInput || getDefaultDateAndSlot().date;
      const isoDate = new Date(`${safeDate}T${TIME_SLOT_HOURS[timeSlot]}+07:00`).toISOString();
      await onSaveTransaction({
        id: editingTransaction?.id,
        transaction_date: isoDate,
        amount: parsedAmount,
        type,
        category,
        note: note.trim(),
      });
      if (!editingTransaction) {
        const { date, slot } = getDefaultDateAndSlot();
        setAmountRaw('');
        setNote('');
        setDateInput(date);
        setTimeSlot(slot);
      } else {
        onCancelEdit();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu giao dịch.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPresetClick = async (preset: Preset) => {
    if (managingPresets || runningPresetId) return;
    setRunningPresetId(preset.id);
    setFormError(null);
    try {
      await onSaveTransaction({
        transaction_date: new Date().toISOString(),
        amount: preset.amount,
        type: preset.type,
        category: preset.category,
        note: preset.note || preset.label,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu preset.');
    } finally {
      setRunningPresetId(null);
    }
  };

  const handleCreateCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    setAddingCat(true);
    try {
      await onAddCategory(trimmed, type);
      setCategory(trimmed);
      setNewCatName('');
      setShowNewCat(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể thêm danh mục.');
    } finally {
      setAddingCat(false);
    }
  };

  const handleCreatePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetLabel.trim() || !parsedPresetAmount) return;
    setAddingPreset(true);
    try {
      await onAddPreset({
        label: presetLabel.trim(),
        amount: parsedPresetAmount,
        type: 'expense',
        category: presetCategory || 'Khác',
        note: presetNote.trim() || presetLabel.trim(),
      });
      setPresetLabel('');
      setPresetAmountRaw('');
      setPresetNote('');
      setShowNewPreset(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể thêm preset.');
    } finally {
      setAddingPreset(false);
    }
  };

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  return (
    <div id="transaction-form" className="space-y-4">
      {/* Card Form quản lý giao dịch */}
      <div
        ref={formCardRef}
        className={`rounded-2xl border bg-white dark:bg-slate-900 shadow-xs p-5 space-y-4 transition-all ${
          highlighted
            ? 'border-blue-500 ring-2 ring-blue-500/40'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {editingTransaction ? 'Chỉnh sửa giao dịch' : 'Quản lý giao dịch'}
          </h2>
          {editingTransaction && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Hủy sửa
            </button>
          )}
        </div>

        {/* Toggle Chi tiêu / Thu nhập */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setType('expense')}
            className={`py-2 text-xs sm:text-sm font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              type === 'expense'
                ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <TrendingDown className="w-4 h-4" />
            Chi tiêu
          </button>
          <button
            type="button"
            onClick={() => setType('income')}
            className={`py-2 text-xs sm:text-sm font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              type === 'income'
                ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Thu nhập
          </button>
        </div>

        {formError && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-600 dark:text-rose-400">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Ngày & Buổi giao dịch */}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Ngày &amp; Buổi giao dịch (Giờ VN)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="sm:col-span-6 w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="sm:col-span-6 grid grid-cols-3 p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { key: 'morning', label: 'Sáng' },
                    { key: 'afternoon', label: 'Chiều' },
                    { key: 'evening', label: 'Tối' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setTimeSlot(opt.key)}
                    className={`py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      timeSlot === opt.key
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Số tiền */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Số tiền (VNĐ)
              </label>
              {parsedAmount && (
                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  = {formatVND(parsedAmount)}
                </span>
              )}
            </div>
            <input
              ref={amountInputRef}
              type="text"
              inputMode="text"
              value={amountRaw}
              onChange={(e) => setAmountRaw(e.target.value)}
              placeholder="VD: 50k, 1.5m, 1.5tr, 50000"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Danh mục */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Danh mục
              </label>
              <button
                type="button"
                onClick={() => setShowNewCat((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {showNewCat ? 'Đóng' : 'Thêm danh mục'}
              </button>
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            {showNewCat && (
              <div className="flex items-center gap-2 pt-1.5">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Tên danh mục mới..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  disabled={addingCat || !newCatName.trim()}
                  onClick={handleCreateCategory}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  {addingCat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Thêm
                </button>
              </div>
            )}
          </div>

          {/* Ghi chú */}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Ghi chú
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Chi tiết giao dịch..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Nút Lưu / Cập nhật */}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{editingTransaction ? 'Cập nhật giao dịch' : 'Lưu giao dịch'}</span>
          </button>
        </form>
      </div>

      {/* Card Quick Presets (1 chạm) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Nhập nhanh 1 chạm
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setManagingPresets((prev) => !prev)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              {managingPresets ? 'Xong' : 'Quản lý'}
            </button>
            <button
              type="button"
              onClick={() => setShowNewPreset((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm
            </button>
          </div>
        </div>

        {showNewPreset && (
          <form
            onSubmit={handleCreatePreset}
            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={presetLabel}
                onChange={(e) => setPresetLabel(e.target.value)}
                placeholder="Tên nút (VD: Cà phê 25k)"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="text"
                required
                value={presetAmountRaw}
                onChange={(e) => setPresetAmountRaw(e.target.value)}
                placeholder="Số tiền (VD: 25k)"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={presetCategory}
                onChange={(e) => setPresetCategory(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={presetNote}
                onChange={(e) => setPresetNote(e.target.value)}
                placeholder="Ghi chú (tùy chọn)"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPreset(false)}
                className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={addingPreset || !presetLabel.trim() || !parsedPresetAmount}
                className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {addingPreset ? 'Đang lưu...' : 'Lưu mẫu'}
              </button>
            </div>
          </form>
        )}

        {presets.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Chưa có mẫu nhập nhanh. Nhấn &quot;+ Thêm&quot; để tạo nút 1 chạm.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <div key={preset.id} className="relative inline-flex items-center">
                <button
                  type="button"
                  disabled={runningPresetId === preset.id}
                  onClick={() => handleQuickPresetClick(preset)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                    managingPresets
                      ? 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 pr-7 text-slate-700 dark:text-slate-200'
                      : 'border-blue-100 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 active:scale-95'
                  }`}
                >
                  {runningPresetId === preset.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : null}
                  <span>{preset.label}</span>
                  <span className="text-[11px] opacity-75">
                    ({formatCompactVND(preset.amount)})
                  </span>
                </button>
                {managingPresets && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    title="Xóa mẫu này"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-rose-500 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
