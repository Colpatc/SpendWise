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

  return (
    <ExpenseTrackerApp userId={user.id} userEmail={user.email || 'Người dùng'} />
  );
}
