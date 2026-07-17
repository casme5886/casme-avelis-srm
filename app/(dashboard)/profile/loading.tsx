import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

export default function ProfileLoading() {
  return (
    <div className="max-w-xl space-y-6">
      <Skeleton className="h-7 w-32" />
      <Card className="p-5">
        <Skeleton className="h-14 w-14 rounded-full" />
      </Card>
      <Card className="p-4">
        <Skeleton className="h-24 w-full" />
      </Card>
    </div>
  );
}
