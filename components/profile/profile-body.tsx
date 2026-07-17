'use client';

import { ShieldCheck, Send } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ChangePinForm } from '@/components/profile/change-pin-form';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';

const ROLE_KEY: Record<string, TranslationKey> = {
  admin: 'role_admin',
  menejer: 'role_menejer',
  omborchi: 'role_omborchi',
  kassir: 'role_kassir',
  operator: 'role_operator',
};

function getInitials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function ProfileBody({ fullName, role }: { fullName: string; role: string }) {
  const { t } = useTranslation();

  return (
    <div className="max-w-xl space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-medium text-ink">{t('profile_title')}</h1>
        <p className="text-sm text-warm-gray">{t('profile_subtitle')}</p>
      </div>

      <Card className="p-5">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-rose text-lg font-semibold text-white">
            {getInitials(fullName)}
          </span>
          <div>
            <p className="font-medium text-ink">{fullName}</p>
            <Badge tone="accent" className="mt-1">
              {ROLE_KEY[role] ? t(ROLE_KEY[role]) : role}
            </Badge>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-rose" />
            {t('account_security')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <ChangePinForm />
          <p className="text-xs text-warm-gray">{t('change_password_hint')}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send size={16} className="text-rose" />
            {t('telegram_notifications')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-warm-gray">
            {t('telegram_link_hint')} <code className="font-data">/start</code> {t('start_command_hint')}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
