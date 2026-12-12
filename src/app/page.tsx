import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { SetupGuide } from '@/components/SetupGuide';
import { ExpenseTrackerApp } from '@/components/ExpenseTrackerApp';

async function AuthenticatedApp() {
  if (!isServerSupabaseConfigured()) {
    return <SetupGuide />;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const metaUsername =
    typeof user.user_metadata?.username === 'string' && user.user_metadata.username.trim()
      ? user.user_metadata.username.trim()
      : null;
  const fallbackName = user.email ? user.email.split('@')[0] : 'bạn';
  const displayName = metaUsername || fallbackName;

  return <ExpenseTrackerApp userId={user.id} userEmail={displayName} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
          Đang tải ứng dụng...
        </div>
      }
    >
      <AuthenticatedApp />
    </Suspense>
  );
}
