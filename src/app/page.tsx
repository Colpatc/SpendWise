import { redirect } from 'next/navigation';
import { createClient, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { SetupGuide } from '@/components/SetupGuide';
import { ExpenseTrackerApp } from '@/components/ExpenseTrackerApp';

export default async function HomePage() {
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

  return (
    <ExpenseTrackerApp userId={user.id} userEmail={displayName} />
  );
}
