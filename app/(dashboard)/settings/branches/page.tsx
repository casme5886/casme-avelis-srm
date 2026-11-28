import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { listAllBranchesAction, listAllTillsAction } from '@/lib/actions/employees';
import { AdminOnlyCard } from '@/components/settings/admin-only-card';
import { BranchesPanel } from '@/components/settings/branches-panel';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';

export default async function BranchSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' || user.branchId) return <AdminOnlyCard />;
  const [branches, tills] = await Promise.all([listAllBranchesAction(), listAllTillsAction()]);
  return (
    <SettingsSectionPage titleKey="set_stores">
      <SectionCard>
        <BranchesPanel branches={branches} tills={tills} />
      </SectionCard>
    </SettingsSectionPage>
  );
}
