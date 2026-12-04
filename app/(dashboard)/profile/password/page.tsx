import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { ChangePasswordPage } from '@/components/profile/change-password-page';

export default async function PasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return <ChangePasswordPage />;
}
