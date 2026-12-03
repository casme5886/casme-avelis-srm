import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { listSuperTeamAction } from '@/lib/actions/super-security';
import { SuperTeam } from '@/components/superadmin/super-team';
import { SUPER_PERMS } from '@/lib/superadmin/guard';

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const u = await getCurrentUser();
  if (u?.superPerms != null) notFound();
  const team = await listSuperTeamAction();
  return <SuperTeam team={team} meId={u!.id} perms={SUPER_PERMS.map((p) => ({ key: p.key, label: p.label }))} />;
}
