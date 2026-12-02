import {
  listEmployeesAction,
  getEmployeeMonthSalesMapAction,
  getLastPayrollCalculationMapAction,
} from '@/lib/actions/employees';
import { EmployeesPageBody } from '@/components/employees/employees-page-body';

export default async function EmployeesPage() {
  // Barcha xodimlar bitta ro'yxatda — qidiruv va filtrlar darhol (sahifani qayta yuklamasdan) ishlaydi.
  const [{ data: employees }, monthSalesMap, lastCalculatedMap] = await Promise.all([
    listEmployeesAction({ pageSize: 100 }),
    getEmployeeMonthSalesMapAction().catch(() => ({})),
    getLastPayrollCalculationMapAction().catch(() => ({})),
  ]);

  return (
    <EmployeesPageBody employees={employees ?? []} monthSalesMap={monthSalesMap} lastCalculatedMap={lastCalculatedMap} />
  );
}
