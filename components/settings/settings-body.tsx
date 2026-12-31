'use client';

import { Building2, Image as ImageIcon, Plug, Wallet, Building } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CompanyInfoForm } from '@/components/settings/company-info-form';
import { LogoUploadForm } from '@/components/settings/logo-upload-form';
import { IntegrationConfigPanel } from '@/components/settings/integration-config-panel';
import { PaymentMethodsPanel } from '@/components/settings/payment-methods-panel';
import { BranchesPanel } from '@/components/settings/branches-panel';
import { useTranslation } from '@/lib/i18n/language-context';

export function SettingsBody({
  settings,
  integrations,
  paymentMethods,
  branches,
  tills,
}: {
  settings: any;
  integrations: any[];
  paymentMethods: any[];
  branches: any[];
  tills: any[];
}) {
  const { t } = useTranslation();

  return (
    <div className="max-w-2xl space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('settings_title')}</h1>
        <p className="text-sm text-warm-gray">{t('settings_subtitle')}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon size={16} className="text-rose" />
            {t('company_logo')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <LogoUploadForm currentLogoUrl={settings.company_logo_url} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 size={16} className="text-rose" />
            {t('company_info')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <CompanyInfoForm settings={settings} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plug size={16} className="text-rose" />
            {t('integrations')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <IntegrationConfigPanel configs={integrations} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet size={16} className="text-rose" />
            {t('payment_methods_title')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PaymentMethodsPanel methods={paymentMethods} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building size={16} className="text-rose" />
            {t('branches_title')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <BranchesPanel branches={branches} tills={tills} />
        </CardContent>
      </Card>
    </div>
  );
}
