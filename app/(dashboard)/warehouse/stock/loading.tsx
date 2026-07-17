import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

export default function WarehouseStockLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-7 w-48" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
      <Card className="overflow-hidden">
        <TableSkeleton rows={8} columns={5} />
      </Card>
    </div>
  );
}
