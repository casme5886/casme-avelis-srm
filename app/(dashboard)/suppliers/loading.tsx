import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

export default function SuppliersLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-7 w-56" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
      <Card className="overflow-hidden">
        <TableSkeleton rows={8} columns={4} />
      </Card>
    </div>
  );
}
