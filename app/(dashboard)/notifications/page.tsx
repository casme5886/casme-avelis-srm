import { listNotificationsAction } from '@/lib/actions/operations';
import { Card } from '@/components/ui/card';
import { NotificationsHeader } from '@/components/notifications/notifications-header';
import { NotificationsList } from '@/components/notifications/notifications-list';

export default async function NotificationsPage() {
  const notifications = await listNotificationsAction();
  const unreadCount = notifications.filter((n: any) => !n.is_read_by_me).length;

  return (
    <div className="space-y-6 animate-fade-in">
      <NotificationsHeader total={notifications.length} unreadCount={unreadCount} />

      <Card className="p-4">
        <NotificationsList notifications={notifications as any} />
      </Card>
    </div>
  );
}
