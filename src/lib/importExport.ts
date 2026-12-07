import type { Transaction, TransactionType } from '@/types/database';
import { formatVNDateTime, getVNDateParts } from '@/lib/timezone';

export interface ParsedTransactionInput {
  transaction_date: string;
  amount: number;
  type: TransactionType;
  category: string;
  note: string;
}

export interface JsonImportParseResult {
  valid: ParsedTransactionInput[];
  skipped: number;
}

function normalizeTransactionDate(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    return new Date().toISOString();
  }
  const value = raw.trim();

  // YYYY-MM-DD -> mặc định 12:00:00 giờ VN
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T12:00:00+07:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  // DD/MM/YYYY hoặc DD/MM/YYYY HH:mm(:ss) (định dạng từ Python Desktop App)
  const vnMatch = value.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );
  if (vnMatch) {
    const day = vnMatch[1].padStart(2, '0');
    const month = vnMatch[2].padStart(2, '0');
    const year = vnMatch[3];
    const hour = (vnMatch[4] ?? '12').padStart(2, '0');
    const minute = (vnMatch[5] ?? '00').padStart(2, '0');
    const second = (vnMatch[6] ?? '00').padStart(2, '0');
    const parsed = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}+07:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  // YYYY-MM-DD HH:mm(:ss) hoặc YYYY-MM-DDTHH:mm(:ss) chưa có timezone -> gắn +07:00
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(value)) {
    const normalized = value.replace(' ', 'T');
    const withSeconds = normalized.length === 16 ? `${normalized}:00` : normalized;
    const parsed = new Date(`${withSeconds}+07:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  return new Date().toISOString();
}

function normalizeTransactionType(raw: unknown): TransactionType | null {
  if (raw === undefined || raw === null || raw === '') return 'expense';
  if (typeof raw !== 'string') return null;

  const lower = raw.trim().toLowerCase();
  if (lower === 'expense' || lower === 'chi' || lower === 'chi tiêu') {
    return 'expense';
  }
  if (lower === 'income' || lower === 'thu' || lower === 'thu nhập') {
    return 'income';
  }
  return null;
}

function normalizeAmount(raw: unknown): number | null {
  if (typeof raw === 'number') {
    const rounded = Math.round(raw);
    return Number.isFinite(rounded) && rounded > 0 ? rounded : null;
  }
  if (typeof raw === 'string') {
    const digits = raw.replace(/[^\d.-]/g, '');
    const parsed = Math.round(Number(digits));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

/**
 * Phân tích nội dung file JSON thành danh sách giao dịch hợp lệ.
 * Hỗ trợ mảng trực tiếp `[...]` hoặc object `{ transactions: [...] }` / `{ data: [...] }`.
 */
export function parseTransactionsFromJson(jsonText: string): JsonImportParseResult {
  const parsed: unknown = JSON.parse(jsonText);

  let rawList: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    if (Array.isArray(record.transactions)) {
      rawList = record.transactions;
    } else if (Array.isArray(record.data)) {
      rawList = record.data;
    }
  }

  if (!rawList) {
    throw new Error(
      'File JSON không đúng định dạng. Cần là một mảng [...] hoặc object chứa trường "transactions".'
    );
  }

  const valid: ParsedTransactionInput[] = [];
  let skipped = 0;

  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      skipped++;
      continue;
    }

    const row = item as Record<string, unknown>;
    const amount = normalizeAmount(row.so_tien_int ?? row.amount ?? row.so_tien);
    const type = normalizeTransactionType(row.type ?? row.loai);

    if (!amount || !type) {
      skipped++;
      continue;
    }

    const rawCatVal = row.category ?? row.danh_muc;
    const rawCategory =
      typeof rawCatVal === 'string' && rawCatVal.trim()
        ? rawCatVal.trim()
        : 'Khác';

    const rawNoteVal = row.note ?? row.ghi_chu ?? row.description;
    const rawNote = typeof rawNoteVal === 'string' ? rawNoteVal : '';

    const rawDate = row.transaction_date ?? row.thoi_gian ?? row.date ?? row.created_at;

    valid.push({
      transaction_date: normalizeTransactionDate(rawDate),
      amount,
      type,
      category: rawCategory,
      note: rawNote.trim(),
    });
  }

  return { valid, skipped };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Xuất danh sách giao dịch ra file CSV (kèm UTF-8 BOM để Excel hiển thị đúng tiếng Việt).
 */
export function exportTransactionsToCsv(transactions: Transaction[]): void {
  const headers = ['Thời gian', 'Loại', 'Danh mục', 'Số tiền (VND)', 'Ghi chú'];

  const rows = transactions.map((tx) => [
    formatVNDateTime(tx.transaction_date),
    tx.type === 'income' ? 'Thu nhập' : 'Chi tiêu',
    tx.category,
    tx.amount,
    tx.note || '',
  ]);

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  // Thêm UTF-8 BOM (\uFEFF) để Microsoft Excel nhận diện đúng bảng mã tiếng Việt
  const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const today = getVNDateParts().dateStr;
  const link = document.createElement('a');
  link.href = url;
  link.download = `chi-tieu-${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
