'use client';

import { useState } from 'react';
import { Bell, BellOff, Clock, Send, X, CheckCircle2, AlertCircle } from 'lucide-react';
import type { ReminderConfig } from '@/lib/notifications';
import { triggerExpenseReminderNotification } from '@/lib/notifications';

interface ReminderModalProps {
  open: boolean;
  config: ReminderConfig;
  onChangeConfig: (next: ReminderConfig) => void;
  onClose: () => void;
  onDeepLink: () => void;
}

export function ReminderModal({
  open,
  config,
  onChangeConfig,
  onClose,
  onDeepLink,
}: ReminderModalProps) {
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  if (!open) return null;

  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const permission = supported ? Notification.permission : 'denied';

  const handleToggleEnable = async () => {
    setStatusMsg(null);
    if (!supported) {
      setStatusMsg({ type: 'err', text: 'Trình duyệt này không hỗ trợ Web Notification.' });
      return;
    }

    if (!config.enabled) {
      let perm = Notification.permission;
      if (perm === 'default') {
        perm = await Notification.requestPermission();
      }
      if (perm !== 'granted') {
        setStatusMsg({
          type: 'err',
          text: 'Bạn cần cho phép Thông báo (Notification) trong trình duyệt để bật nhắc nhở.',
        });
        return;
      }
      onChangeConfig({ ...config, enabled: true });
      setStatusMsg({
        type: 'ok',
        text: `Đã bật nhắc nhở lúc ${config.time} hằng ngày (nếu hôm đó chưa có chi tiêu).`,
      });
    } else {
      onChangeConfig({ ...config, enabled: false });
    }
  };

  const handleTestNotification = async () => {
    setStatusMsg(null);
    if (!supported) {
      setStatusMsg({ type: 'err', text: 'Trình duyệt không hỗ trợ thông báo.' });
      return;
    }
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    if (Notification.permission !== 'granted') {
      setStatusMsg({
        type: 'err',
        text: 'Quyền thông báo đang bị chặn. Hãy bật lại trong cài đặt trang web.',
      });
      return;
    }
    const sent = await triggerExpenseReminderNotification(onDeepLink);
    if (sent) {
      setStatusMsg({
        type: 'ok',
        text: 'Đã gửi thông báo thử! Hãy bấm vào thông báo để kiểm tra mở nhanh form nhập.',
      });
    } else {
      setStatusMsg({ type: 'err', text: 'Không thể gửi thông báo.' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Nhắc nhở ghi chi tiêu
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Nếu đến giờ hẹn mà hôm đó bạn chưa ghi khoản chi tiêu nào, app sẽ hiện thông báo pop-up. Bấm vào thông báo sẽ mở thẳng ô nhập số tiền.
        </p>

        {/* Bật / Tắt nhắc nhở */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            {config.enabled ? (
              <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <BellOff className="w-4 h-4 text-slate-400" />
            )}
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {config.enabled ? 'Đang bật nhắc nhở' : 'Đang tắt nhắc nhở'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Quyền trình duyệt:{' '}
                {permission === 'granted'
                  ? 'Đã cấp quyền'
                  : permission === 'denied'
                    ? 'Đang bị chặn'
                    : 'Chưa hỏi'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleEnable}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              config.enabled
                ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 hover:bg-rose-200'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {config.enabled ? 'Tắt' : 'Bật ngay'}
          </button>
        </div>

        {/* Tùy chỉnh giờ nhắc */}
        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            Giờ nhắc hằng ngày (Giờ VN)
          </label>
          <input
            type="time"
            value={config.time}
            onChange={(e) => {
              if (e.target.value) {
                onChangeConfig({ ...config, time: e.target.value });
              }
            }}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {statusMsg && (
          <div
            className={`flex items-start gap-2 p-2.5 rounded-xl text-xs ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
            }`}
          >
            {statusMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleTestNotification}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gửi thông báo thử</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}
