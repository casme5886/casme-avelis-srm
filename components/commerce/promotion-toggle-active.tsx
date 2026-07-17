'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updatePromotionAction } from '@/lib/actions/commerce';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

export function PromotionToggleActive({
  promotionId,
  isActive,
}: {
  promotionId: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleToggle() {
    setError(null);
    setIsPending(true);
    try {
      await updatePromotionAction({ promotionId, isActive: !isActive });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div>
      {error && <p className="mb-2 text-sm text-red-700">{error}</p>}
      <Button variant={isActive ? 'secondary' : 'primary'} size="sm" onClick={handleToggle} disabled={isPending}>
        {isActive ? t('deactivate') : t('activate')}
      </Button>
    </div>
  );
}
