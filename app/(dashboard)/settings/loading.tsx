import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

export default function SettingsLoading() {
  return (
    <div className="max-w-2xl space-y-6">
      <Skeleton className="h-7 w-32" />
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="p-4">
          <Skeleton className="h-32 w-full" />
        </Card>
      ))}
    </div>
  );
}
