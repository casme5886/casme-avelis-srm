import {
  listEmployeesAction,
  getEmployeeMonthSalesMapAction,
  getLastPayrollCalculationMapAction,
} from '@/lib/actions/employees';
import { EmployeesPageBody } from '@/components/employees/employees-page-body';

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; page?: string; sortBy?: string; sortDir?: string }>;
}) {
  const { q, role, page, sortBy, sortDir } = await searchParams;
  const [{ data: employees, pagination }, { data: allForKpi }, monthSalesMap, lastCalculatedMap] = await Promise.all([
    listEmployeesAction({
      searchTerm: q,
      role: (role || undefined) as any,
      page: Number(page) || 1,
      sortBy: sortBy as any,
      sortDir: sortDir as any,
    }),
    listEmployeesAction({ pageSize: 100 }),
    getEmployeeMonthSalesMapAction().catch(() => ({})),
    getLastPayrollCalculationMapAction().catch(() => ({})),
  ]);

  const activeCount = allForKpi.filter((e: any) => e.is_active).length;
  const inactiveCount = allForKpi.length - activeCount;

  return (
    <EmployeesPageBody
      employees={employees}
      pagination={pagination}
      activeCount={activeCount}
      inactiveCount={inactiveCount}
      searchTerm={q}
      roleFilter={role}
      monthSalesMap={monthSalesMap}
      lastCalculatedMap={lastCalculatedMap}
      sortBy={sortBy}
      sortDir={sortDir}
    />
  );
}
