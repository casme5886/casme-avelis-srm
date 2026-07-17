import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

export default function ProductsLoading() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-7 w-40" />
        <Skeleton className="mt-2 h-4 w-64" />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>

      <Skeleton className="h-11 w-full rounded-lg" />

      <Card className="overflow-hidden">
        <TableSkeleton rows={8} columns={7} />
      </Card>
    </div>
  );
}
