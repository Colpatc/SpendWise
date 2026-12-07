import type { PeriodFilter } from '@/types/database';

export const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

export interface VNDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number;
  minute: number;
  second: number;
  dateStr: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
}

const vnFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: VN_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function getVNDateParts(input?: string | Date): VNDateParts {
  const date = input ? (typeof input === 'string' ? new Date(input) : input) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  const parts = vnFormatter.formatToParts(safeDate);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';

  const yearStr = get('year');
  const monthStr = get('month');
  const dayStr = get('day');
  let hourStr = get('hour');
  if (hourStr === '24') hourStr = '00';
  const minuteStr = get('minute');
  const secondStr = get('second');

  return {
    year: parseInt(yearStr, 10),
    month: parseInt(monthStr, 10),
    day: parseInt(dayStr, 10),
    hour: parseInt(hourStr, 10),
    minute: parseInt(minuteStr, 10),
    second: parseInt(secondStr, 10),
    dateStr: `${yearStr}-${monthStr}-${dayStr}`,
    monthKey: `${yearStr}-${monthStr}`,
  };
}

/**
 * Chuyển ISO timestamp sang giá trị cho <input type="datetime-local"> theo giờ VN (YYYY-MM-DDTHH:mm)
 */
export function toVNDateTimeLocalInput(iso?: string): string {
  const p = getVNDateParts(iso);
  const hh = String(p.hour).padStart(2, '0');
  const mm = String(p.minute).padStart(2, '0');
  return `${p.dateStr}T${hh}:${mm}`;
}

/**
 * Chuyển giá trị từ <input type="datetime-local"> (giờ VN) sang ISO string có offset +07:00
 */
export function fromVNDateTimeLocalInput(localValue: string): string {
  if (!localValue) {
    return new Date().toISOString();
  }
  // Đảm bảo có giây để Postgres timestamptz parse chuẩn xác với +07:00
  const normalized = localValue.length === 16 ? `${localValue}:00` : localValue;
  return new Date(`${normalized}+07:00`).toISOString();
}

/**
 * Định dạng hiển thị DD/MM/YYYY HH:mm:ss theo giờ Việt Nam
 */
export function formatVNDateTime(iso: string): string {
  const p = getVNDateParts(iso);
  const dd = String(p.day).padStart(2, '0');
  const mm = String(p.month).padStart(2, '0');
  const hh = String(p.hour).padStart(2, '0');
  const min = String(p.minute).padStart(2, '0');
  const ss = String(p.second).padStart(2, '0');
  return `${dd}/${mm}/${p.year} ${hh}:${min}:${ss}`;
}

/**
 * Định dạng ngày ngắn DD/MM/YYYY theo giờ Việt Nam
 */
export function formatVNDateShort(iso: string): string {
  const p = getVNDateParts(iso);
  const dd = String(p.day).padStart(2, '0');
  const mm = String(p.month).padStart(2, '0');
  return `${dd}/${mm}/${p.year}`;
}

/**
 * Kiểm tra giao dịch có nằm trong khoảng thời gian lọc (theo giờ VN) không
 */
export function isInPeriod(
  iso: string,
  period: PeriodFilter,
  refDate: Date = new Date()
): boolean {
  const tx = getVNDateParts(iso);
  const now = getVNDateParts(refDate);

  if (period === 'day') {
    return tx.dateStr === now.dateStr;
  }

  if (period === 'month') {
    return tx.monthKey === now.monthKey;
  }

  if (period === 'year') {
    return tx.year === now.year;
  }

  // period === 'week': Tính tuần từ Thứ 2 đến Chủ nhật theo giờ VN
  const nowMidnightUTC = Date.UTC(now.year, now.month - 1, now.day);
  const txMidnightUTC = Date.UTC(tx.year, tx.month - 1, tx.day);
  const dayOfWeek = new Date(nowMidnightUTC).getUTCDay(); // 0 = CN, 1 = T2 ... 6 = T7
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const mondayUTC = nowMidnightUTC - diffToMonday * 86_400_000;
  const sundayUTC = mondayUTC + 6 * 86_400_000;

  return txMidnightUTC >= mondayUTC && txMidnightUTC <= sundayUTC;
}

/**
 * Tính tuần thứ mấy trong tháng (Tuần 1..5)
 */
export function getWeekOfMonth(day: number): number {
  return Math.min(5, Math.floor((day - 1) / 7) + 1);
}
