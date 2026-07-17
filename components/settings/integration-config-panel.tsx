'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateIntegrationConfigAction } from '@/lib/actions/admin';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type IntegrationConfig = {
  provider: string;
  is_enabled: boolean;
  config: Record<string, unknown>;
};

export function IntegrationConfigPanel({ configs }: { configs: IntegrationConfig[] }) {
  const { t } = useTranslation();

  const PROVIDER_LABEL: Record<string, string> = {
    telegram: 'Telegram Bot',
    sms: t('sms_notification'),
    casme_webhook: 'Casme Webhook',
    avelis_webhook: 'Avelis Webhook',
  };

  return (
    <div className="space-y-3">
      {configs.map((cfg) => (
        <IntegrationRow key={cfg.provider} config={cfg} label={PROVIDER_LABEL[cfg.provider] ?? cfg.provider} />
      ))}
      <p className="text-xs text-warm-gray">{t('integrations_secret_note')}</p>
    </div>
  );
}

function IntegrationRow({ config, label }: { config: IntegrationConfig; label: string }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [isEnabled, setIsEnabled] = useState(config.is_enabled);
  const [chatId, setChatId] = useState((config.config?.chat_id as string) ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const isTelegram = config.provider === 'telegram';

  async function handleToggle() {
    setError(null);
    setIsPending(true);
    const newEnabled = !isEnabled;
    try {
      await updateIntegrationConfigAction({ provider: config.provider, isEnabled: newEnabled });
      setIsEnabled(newEnabled);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  async function handleSaveConfig() {
    setError(null);
    setIsPending(true);
    try {
      await updateIntegrationConfigAction({
        provider: config.provider,
        config: { ...config.config, chat_id: chatId },
      });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="rounded border border-ink/10 p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-medium">{label}</span>
          <Badge tone={isEnabled ? 'positive' : 'neutral'}>{isEnabled ? t('enabled') : t('disabled')}</Badge>
        </div>
        <Button size="sm" variant="secondary" onClick={handleToggle} disabled={isPending}>
          {isEnabled ? t('disable_button') : t('enable_button')}
        </Button>
      </div>

      {isTelegram && isEnabled && (
        <div className="mt-3 flex gap-2">
          <input
            type="text"
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
            placeholder="Telegram chat_id"
            className="flex-1 rounded border border-ink/10 px-2 py-1.5 text-sm font-data outline-none focus:border-rose"
          />
          <Button size="sm" variant="secondary" onClick={handleSaveConfig} disabled={isPending}>
            {t('save')}
          </Button>
        </div>
      )}

      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
