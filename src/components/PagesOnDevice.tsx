import "server-only";
import { serverEnv } from "@/config/env/server";
import { getAccount } from "@/lib/auth/account";
import { drawnAt, keepsPages, keptKey } from "@/lib/pwa/kept-pages";
import { schoolConfig } from "@/lib/tenant/config";
import { hasFeature } from "@/lib/tenant/features";
import { getSchool } from "@/lib/tenant/server";
import { KeptPages } from "./KeptPages";

/** Whose last-seen tabs this phone may keep, if anyone's (ADR 0027). Read on the server, like the nav bar. */
export async function PagesOnDevice() {
  const school = await getSchool();
  let storeKey: string | null = null;
  if (school) {
    const [account, config] = await Promise.all([getAccount(), schoolConfig(school.id)]);
    if (account.user && keepsPages(account.state, hasFeature(config, "pages_on_device")))
      storeKey = keptKey(account.user.id, serverEnv.deploymentId);
  }
  return <KeptPages storeKey={storeKey} renderedAt={drawnAt()} />;
}
