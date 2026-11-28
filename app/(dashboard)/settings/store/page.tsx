import { getAccountSummaryAction } from '@/lib/actions/account';
import { StoreSwitchView } from '@/components/account/store-switch-view';

export default async function StoreSwitchPage() {
  const account = await getAccountSummaryAction();
  return <StoreSwitchView account={account} />;
}
