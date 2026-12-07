import { Database, FileCode2, KeyRound, RefreshCw } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export function SetupGuide() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                Chưa cấu hình kết nối Supabase
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Hoàn tất 3 bước dưới đây để kích hoạt đồng bộ dữ liệu 2 chiều.
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <FileCode2 className="w-4 h-4 text-blue-600" />
              <span>Bước 1: Tạo bảng trên Supabase</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Mở Supabase Dashboard &rarr; <strong>SQL Editor</strong> &rarr; dán toàn bộ nội dung file{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">
                supabase/schema.sql
              </code>{' '}
              và nhấn <strong>Run</strong>.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <KeyRound className="w-4 h-4 text-emerald-600" />
              <span>Bước 2: Điền biến môi trường vào .env.local</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Lấy URL và Anon Key tại <strong>Project Settings &rarr; API</strong> và dán vào file{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">
                .env.local
              </code>{' '}
              ở thư mục gốc:
            </p>
            <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key`}
            </pre>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <RefreshCw className="w-4 h-4 text-amber-600" />
              <span>Bước 3: Khởi động lại server Next.js</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Chạy lại lệnh <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">npm run dev</code> và tải lại trang.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
