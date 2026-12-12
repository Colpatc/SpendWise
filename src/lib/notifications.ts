export interface ReminderConfig {
  enabled: boolean;
  time: string; // HH:mm
}

export const REMINDER_STORAGE_KEY = 'spendwise_reminder_config';
export const REMINDER_LAST_DATE_KEY = 'spendwise_reminder_last_date';

export const DEFAULT_REMINDER_CONFIG: ReminderConfig = {
  enabled: false,
  time: '21:00',
};

export function loadReminderConfig(): ReminderConfig {
  if (typeof window === 'undefined') return DEFAULT_REMINDER_CONFIG;
  try {
    const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
    if (!raw) return DEFAULT_REMINDER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ReminderConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      time:
        typeof parsed.time === 'string' && /^\d{2}:\d{2}$/.test(parsed.time)
          ? parsed.time
          : '21:00',
    };
  } catch {
    return DEFAULT_REMINDER_CONFIG;
  }
}

export function saveReminderConfig(config: ReminderConfig): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(config));
}

export async function triggerExpenseReminderNotification(
  onDeepLink?: () => void
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const title = 'Quên ghi chi tiêu hôm nay?';
  const options: NotificationOptions = {
    body: 'Hôm nay bạn chưa ghi khoản chi nào. Bấm để mở nhanh form nhập chi tiêu!',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: 'spendwise-daily-reminder',
    data: { url: '/?action=add#transaction-form' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, options);
      return true;
    }
  } catch {
    // Fallback bên dưới nếu Service Worker chưa sẵn sàng
  }

  const notif = new Notification(title, options);
  notif.onclick = () => {
    window.focus();
    if (onDeepLink) {
      onDeepLink();
    } else {
      window.location.href = '/?action=add#transaction-form';
    }
    notif.close();
  };
  return true;
}
