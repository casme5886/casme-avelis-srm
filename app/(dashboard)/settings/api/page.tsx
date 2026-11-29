import { listApiKeysAction } from '@/lib/actions/api-keys';
import { ApiView } from '@/components/settings/api-view';

export const dynamic = 'force-dynamic';

export default async function ApiSettingsPage() {
  const data = await listApiKeysAction();
  return <ApiView enabled={data.enabled} keys={data.keys} />;
}
