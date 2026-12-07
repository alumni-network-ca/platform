import "server-only";
import { requireAccess } from "@/lib/auth/account";
import { isStaff } from "@/lib/auth/home";
import { rolePermissions } from "@/lib/auth/permissions";
import { schoolConfig } from "@/lib/tenant/config";

/**
 * Every messages page and action starts here (ADR 0026): a signed-in active member of this school, and whether the
 * school has messages on. The database checks the same things again on every call; this only picks the screen.
 */
export async function requireMessages(path: string) {
  const account = await requireAccess(path);
  const { school, state } = account;
  const [config, permissions] = await Promise.all([
    schoolConfig(school.id),
    isStaff(state) ? rolePermissions(school.id, state.membership!.role) : Promise.resolve([]),
  ]);
  const granted = new Set(permissions);
  return {
    ...account,
    on: !!config.messages?.enabled,
    alumniOn: !!config.messages?.enabled && !!config.messages?.alumni,
    can: (permission: string) => granted.has(permission),
    alumnus: state.membership?.role === "alumni",
  };
}
