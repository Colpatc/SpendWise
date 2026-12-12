self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Cho phép trình duyệt xử lý mạng trực tiếp để dữ liệu Supabase luôn mới nhất
});
