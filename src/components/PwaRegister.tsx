'use client';

import { useEffect } from 'react';

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Bỏ qua nếu trình duyệt không hỗ trợ hoặc đang chạy ở môi trường không bảo mật
    });
  }, []);

  return null;
}
