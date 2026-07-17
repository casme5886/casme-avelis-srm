import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { ProfileBody } from '@/components/profile/profile-body';

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return <ProfileBody fullName={user.fullName} role={user.role} />;
}
