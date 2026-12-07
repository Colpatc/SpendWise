/**
 * Phân tích chuỗi nhập nhanh số tiền sang số nguyên VNĐ.
 * Hỗ trợ:
 *  - "50k", "50K", "50 k" -> 50000
 *  - "1.5m", "1,5m", "1.5tr", "1,5 tr" -> 1500000
 *  - "50000", "50.000", "50,000" -> 50000
 */
export function parseQuickAmount(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!cleaned) return null;

  // Khớp hậu tố m / tr / trieu / k
  const suffixMatch = cleaned.match(/^([\d.,]+)(k|m|tr|trieu|triệu)$/);
  if (suffixMatch) {
    const numPart = suffixMatch[1].replace(',', '.');
    const unit = suffixMatch[2];
    const value = parseFloat(numPart);
    if (Number.isNaN(value) || value <= 0) return null;

    if (unit === 'k') {
      return Math.round(value * 1000);
    }
    return Math.round(value * 1_000_000);
  }

  // Số nguyên thuần (có thể có dấu . hoặc , ngăn cách hàng nghìn)
  const digitsOnly = cleaned.replace(/[.,]/g, '');
  if (!/^\d+$/.test(digitsOnly)) return null;
  const parsed = parseInt(digitsOnly, 10);
  return parsed > 0 ? parsed : null;
}

/**
 * Định dạng tiền tệ đầy đủ: 1.244.000 đ
 */
export function formatVND(amount: number): string {
  const safe = Math.round(amount || 0);
  return `${new Intl.NumberFormat('vi-VN').format(safe)} đ`;
}

/**
 * Định dạng số gọn cho nhãn biểu đồ: 800k, 1.4M, 54k (không bị dính chữ)
 */
export function formatCompactVND(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs === 0) return '0';
  if (abs >= 1_000_000) {
    const millions = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${sign}${millions}M`;
  }
  if (abs >= 1_000) {
    const thousands = Math.round(abs / 1_000);
    return `${sign}${thousands}k`;
  }
  return `${sign}${Math.round(abs)}đ`;
}
