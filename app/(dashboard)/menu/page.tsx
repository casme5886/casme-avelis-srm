import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { getNavModules } from "@/lib/auth/get-nav-modules";
import { getAccountSummaryAction } from "@/lib/actions/account";
import { MenuModules } from "@/components/layout/menu-modules";
import { InstallAppCard } from "@/components/pwa/install-app-card";

export default async function MenuPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [modules, account] = await Promise.all([
    getNavModules(),
    getAccountSummaryAction().catch(() => null),
  ]);

  return (
    <>
      <MenuModules
        role={user.role}
        modules={modules}
        fullName={user.fullName}
        storeName={account?.branchName ?? account?.companyName ?? null}
      />
      <InstallAppCard className="mt-4" />
    </>
  );
}
