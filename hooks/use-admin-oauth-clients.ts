"use client";

import useSWR from "swr";

import { getAdminOAuthClients, getAdminUsersBatch } from "@/lib/api/admin";
import type { AdminOAuthClient } from "@/lib/api/types";
import { getSession } from "@/lib/token";

export const ADMIN_OAUTH_CLIENTS_KEY = "admin-oauth-clients";

export function useAdminOAuthClients() {
  return useSWR(
    () => (getSession() ? ADMIN_OAUTH_CLIENTS_KEY : null),
    async () => {
      const response = await getAdminOAuthClients();
      return response.data.data.clients;
    },
    { revalidateOnFocus: false },
  );
}

/** Resolves owner ids on the registry to names for the console's owner column.
 *  One batch read for every distinct owner on the page; unclaimed rows add
 *  nothing to the key. */
export function useAdminOwnerNames(clients: AdminOAuthClient[] | undefined): Record<number, string> {
  const ids = Array.from(new Set((clients ?? []).map((c) => c.owner_user_id).filter((id): id is number => id !== null))).sort((a, b) => a - b);
  const { data } = useSWR(
    () => (ids.length ? `admin-owner-names:${ids.join(",")}` : null),
    async () => (await getAdminUsersBatch(ids)).data.data.users,
    { revalidateOnFocus: false },
  );
  const names: Record<number, string> = {};
  for (const user of data ?? []) names[user.id] = user.name || `用户 #${user.id}`;
  return names;
}
