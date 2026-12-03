import { ADMIN_NAV_ITEMS } from "@/lib/constants/admin";

/** Overview is exact-only; deeper sections use their own most-specific rule. A
 *  path that is the index of a nav entry (`/admin/requests` for
 *  `/admin/requests/alumni`) inherits that entry's roles, so a group's landing
 *  page is reachable by exactly who may reach its kinds. */
export function canAccessAdminPath(pathname: string, role?: string): boolean {
  const exact = ADMIN_NAV_ITEMS.filter((item) => item.href === pathname);
  const route = (exact.length > 0 ? exact : ADMIN_NAV_ITEMS
    .filter((item) =>
      (item.href !== "/admin" && pathname.startsWith(`${item.href}/`)) ||
      (pathname !== "/admin" && item.href.startsWith(`${pathname}/`)))
    .sort((a, b) => b.href.length - a.href.length))[0];
  if (route?.roles.some((allowed) => allowed === role)) return true;
  // A path that retired under another entry resolves as that entry.
  const retired = RETIRED_ADMIN_PATHS[pathname];
  return retired !== undefined && canAccessAdminPath(retired, role);
}

/** Paths that no longer name a nav entry but still carry a page — a redirect
 *  page, kept for hosts without the server-side redirect — resolve to the entry
 *  they now live under. The layout gate runs before any page renders, so a
 *  retired path it cannot resolve would show "无权访问" instead of redirecting. */
const RETIRED_ADMIN_PATHS: Record<string, string> = {
  "/admin/alumni-requests": "/admin/requests/alumni",
};

/**
 * Whether the given role may manage (write) users. Lecturers have read-only
 * access to user management; admins and managers can edit / delete /
 * batch-modify.
 */
export function canManageUsers(role?: string): boolean {
  return role === "admin" || role === "manager";
}

/**
 * Whether `viewerRole` may write this specific user record. A manager runs
 * member management but is bounded one level down (backend PR #98): it may
 * not touch an admin's account — edit, role change, delete and restore all
 * answer 403. Mirrors the backend's transaction-time re-check client-side so
 * the UI never offers an action the API would refuse.
 */
export function canWriteTargetUser(
  viewerRole: string | undefined,
  targetRole: string | undefined,
): boolean {
  if (!canManageUsers(viewerRole)) return false;
  return viewerRole === "admin" || targetRole !== "admin";
}

/**
 * Whether the given role may own an OAuth client, and so may reach the owner
 * view of /admin/oauth-clients and the registration-request form. Mirrors the
 * backend's OwnerRoles (lecturer, manager, admin): a member who may not hold a
 * client may not reach the surface that manages one.
 */
export function canOwnOAuthClients(role?: string): boolean {
  return role === "lecturer" || role === "manager" || role === "admin";
}
