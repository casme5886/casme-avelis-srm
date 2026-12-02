import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { BillzImportView } from '@/components/settings/billz-import-view';

export const dynamic = 'force-dynamic';

export default async function BillzImportPage() {
  const user = await getCurrentUser();
  // Faqat bosh administrator (filialga bog'lanmagan admin).
  if (!user || user.role !== 'admin' || (user.branchId !== null && !user.isSuperadmin)) notFound();
  return <BillzImportView />;
}
