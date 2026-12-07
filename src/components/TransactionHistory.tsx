'use client';

import { useRef, useState } from 'react';
import { Search, Pencil, Trash2, Filter, Upload, Download } from 'lucide-react';
import type { Category, Transaction } from '@/types/database';
import { formatVND } from '@/lib/format';
import { formatVNDateTime } from '@/lib/timezone';
import {
  exportTransactionsToCsv,
  parseTransactionsFromJson,
  type ParsedTransactionInput,
} from '@/lib/importExport';

interface TransactionHistoryProps {
  transactions: Transaction[];
  categories: Category[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategory: string;
  onCategoryChange: (value: string) => void;
  editingId?: string | null;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => Promise<void>;
  onImportTransactions: (
    items: ParsedTransactionInput[],
    skipped: number
  ) => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function TransactionHistory({
  transactions,
  categories,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  editingId,
  onEdit,
  onDelete,
  onImportTransactions,
  onNotify,
}: TransactionHistoryProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const uniqueCategoryNames = Array.from(new Set(categories.map((c) => c.name)));

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleJsonFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    try {
      const content = await file.text();
      const { valid, skipped } = parseTransactionsFromJson(content);
      if (valid.length === 0) {
        onNotify(
          'error',
          'Không tìm thấy giao dịch hợp lệ nào trong file JSON (cần có trường amount > 0).'
        );
        return;
      }
      await onImportTransactions(valid, skipped);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Không thể đọc file JSON.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleExportCsv = () => {
    if (transactions.length === 0) {
      onNotify('error', 'Không có giao dịch nào để xuất CSV.');
      return;
    }
    exportTransactionsToCsv(transactions);
    onNotify('success', `Đã xuất ${transactions.length} giao dịch ra file CSV.`);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Lịch sử giao dịch
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hiển thị {transactions.length} giao dịch trong bộ lọc hiện tại
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleJsonFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            title="Nhập giao dịch từ file JSON"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{importing ? 'Đang nhập...' : 'Nhập JSON'}</span>
          </button>

          <button
            type="button"
            disabled={transactions.length === 0}
            onClick={handleExportCsv}
            title="Xuất danh sách đang hiển thị ra file CSV"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* Thanh tìm kiếm & lọc danh mục */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="relative sm:col-span-7">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo ghi chú..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="relative sm:col-span-5">
          <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <select
            value={selectedCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">Tất cả danh mục</option>
            {uniqueCategoryNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Danh sách giao dịch */}
      {transactions.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400 dark:text-slate-500">
          Chưa có giao dịch nào phù hợp với bộ lọc.
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 backdrop-blur-xs text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-3 rounded-l-lg font-semibold">Thời gian</th>
                <th className="py-2.5 px-3 font-semibold">Số tiền</th>
                <th className="py-2.5 px-3 font-semibold">Danh mục</th>
                <th className="py-2.5 px-3 font-semibold">Ghi chú</th>
                <th className="py-2.5 px-3 rounded-r-lg text-right font-semibold">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {transactions.map((tx) => {
                const isEditing = editingId === tx.id;
                const isConfirming = confirmDeleteId === tx.id;
                return (
                  <tr
                    key={tx.id}
                    className={`transition-colors ${
                      isEditing
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {formatVNDateTime(tx.transaction_date)}
                    </td>
                    <td
                      className={`py-2.5 px-3 whitespace-nowrap font-semibold ${
                        tx.type === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatVND(tx.amount)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {tx.category}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 break-words">
                      {tx.note || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-right">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === tx.id}
                            onClick={() => handleConfirmDelete(tx.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
                          >
                            {deletingId === tx.id ? '...' : 'Xóa'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(tx)}
                            title="Sửa giao dịch"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tx.id)}
                            title="Xóa giao dịch"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
