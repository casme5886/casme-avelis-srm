'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { archiveSupplierAction } from '@/lib/actions/suppliers';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

export function SupplierArchiveButton({ supplierId, name }: { supplierId: string; name: string }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleArchive() {
    if (!await confirmDialog(t('confirm_archive').replace('{name}', name))) return;
    setIsPending(true);
    try {
      await archiveSupplierAction(supplierId);
      router.push('/suppliers');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
      setIsPending(false);
    }
  }

  return (
    <div>
      {error && <p className="mb-2 text-sm text-red-700">{error}</p>}
      <Button variant="danger" size="sm" onClick={handleArchive} disabled={isPending}>
        {t('archive')}
      </Button>
    </div>
  );
}
