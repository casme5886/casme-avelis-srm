import { NewTenantForm } from '@/components/superadmin/new-tenant-form';
import { BASE_DOMAIN } from '@/lib/tenant/server';

export default function NewTenantPage() {
  return <NewTenantForm baseDomain={BASE_DOMAIN} />;
}
