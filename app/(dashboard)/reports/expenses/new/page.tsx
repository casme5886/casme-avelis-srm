import { listExpenseCategoriesAction } from '@/lib/actions/commerce';
import { ExpenseCreateForm } from '@/components/reports/expense-create-form';
import { NewExpenseHeader } from '@/components/reports/new-expense-header';

export default async function NewExpensePage() {
  const categories = await listExpenseCategoriesAction();

  return (
    <div className="space-y-6 animate-fade-in">
      <NewExpenseHeader />
      <ExpenseCreateForm categories={categories} />
    </div>
  );
}
