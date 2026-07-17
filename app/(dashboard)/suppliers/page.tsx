import {
  listSuppliersAction,
  getSupplierProductCountsAction,
  getSupplierPerformanceMapAction,
} from '@/lib/actions/suppliers';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { SuppliersHeader } from '@/components/suppliers/suppliers-header';
import { SuppliersTable } from '@/components/suppliers/suppliers-table';

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; archived?: string; sortBy?: string; sortDir?: string }>;
}) {
  const { q, page, archived, sortBy, sortDir } = await searchParams;
  const showArchived = archived === '1';

  const [{ data: suppliers, pagination }, { data: allForKpi }] = await Promise.all([
    listSuppliersAction({
      searchTerm: q,
      page: Number(page) || 1,
      includeArchived: showArchived,
      sortBy: sortBy as any,
      sortDir: sortDir as any,
    }),
    listSuppliersAction({ pageSize: 100 }),
  ]);

  const totalDebt = allForKpi.reduce((s: number, sup: any) => s + Number(sup.total_debt), 0);
  const supplierIds = suppliers.map((s: any) => s.id);

  const [productCounts, performanceMap] = await Promise.all([
    getSupplierProductCountsAction(supplierIds),
    getSupplierPerformanceMapAction(supplierIds),
  ]);

  return (
    <div className="space-y-6 animate-fade-in">
      <SuppliersHeader
        totalSuppliers={pagination.total}
        totalDebt={totalDebt}
        searchTerm={q}
        showArchived={showArchived}
      />

      <Card className="overflow-hidden">
        <SuppliersTable
          suppliers={suppliers}
          productCounts={productCounts}
          performanceMap={performanceMap}
          showArchived={showArchived}
          sortBy={sortBy}
          sortDir={sortDir}
        />
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
