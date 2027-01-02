import { listCustomersAction, getCustomerPurchaseStatsAction } from '@/lib/actions/customers';
import { getCustomerDebtReportAction } from '@/lib/actions/reports';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { CustomersHeader } from '@/components/customers/customers-header';
import { CustomersTable } from '@/components/customers/customers-table';

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; source?: string; page?: string; sortBy?: string; sortDir?: string }>;
}) {
  const { q, source, page, sortBy, sortDir } = await searchParams;
  const currentPage = Number(page) || 1;
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const [{ data: customers, pagination }, debtReport] = await Promise.all([
    listCustomersAction({
      searchTerm: q,
      source: (source || undefined) as any,
      page: currentPage,
      pageSize: 20,
      sortBy: sortBy as any,
      sortDir: sortDir as any,
    }),
    getCustomerDebtReportAction({ pageSize: 200 }).catch(() => ({ data: [], totalDebt: 0 })),
  ]);

  const isManager = user?.role === 'admin' || user?.role === 'menejer';
  const purchaseStats = await getCustomerPurchaseStatsAction(customers.map((c: any) => c.id));

  return (
    <div className="space-y-6 animate-fade-in">
      <CustomersHeader
        totalCustomers={pagination.total}
        isManager={isManager}
        debtorsCount={debtReport.data.length}
        totalDebt={debtReport.totalDebt}
        searchTerm={q}
        sourceFilter={source}
      />

      <Card className="overflow-hidden">
        <CustomersTable customers={customers} purchaseStats={purchaseStats} sortBy={sortBy} sortDir={sortDir} />
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
