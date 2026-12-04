import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { ProfileBody } from '@/components/profile/profile-body';
import { getMyProfileAction } from '@/lib/actions/profile';

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await getMyProfileAction();
  return <ProfileBody profile={profile} />;
}
