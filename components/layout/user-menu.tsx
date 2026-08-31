'use client';

import { useRouter } from 'next/navigation';
import { LogOut, User as UserIcon, Settings, UserCog } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Dropdown } from '@/components/ui/dropdown';
import { useTranslation } from '@/lib/i18n/language-context';
import type { UserRole } from '@/lib/auth/get-current-user';

const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  menejer: 'Menejer',
  omborchi: 'Omborchi',
  kassir: 'Kassir',
  operator: 'Operator',
};

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function UserMenu({ fullName, role }: { fullName: string; role: UserRole }) {
  const router = useRouter();
  const { t } = useTranslation();

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <Dropdown
      align="right"
      trigger={
        <span className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 transition-colors hover:bg-ink/5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose text-xs font-semibold text-white">
            {getInitials(fullName)}
          </span>
          <span className="hidden text-left sm:block">
            <span className="block text-sm font-medium leading-tight text-ink">{fullName}</span>
            <span className="block text-xs leading-tight text-warm-gray">{ROLE_LABEL[role]}</span>
          </span>
        </span>
      }
      items={[
        { label: t('profile'), icon: <UserIcon size={15} />, onClick: () => router.push('/profile') },
        ...(role === 'admin'
          ? [
              { label: t('nav_employees'), icon: <UserCog size={15} />, onClick: () => router.push('/employees') },
              { label: t('nav_settings'), icon: <Settings size={15} />, onClick: () => router.push('/settings') },
            ]
          : []),
        { label: t('logout'), icon: <LogOut size={15} />, onClick: handleLogout, tone: 'danger' as const },
      ]}
    />
  );
}
