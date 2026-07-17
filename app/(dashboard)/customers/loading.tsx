import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

export default function CustomersLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-7 w-40" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-11 w-full max-w-sm rounded-lg" />
      <Card className="overflow-hidden">
        <TableSkeleton rows={8} columns={6} />
      </Card>
    </div>
  );
}
