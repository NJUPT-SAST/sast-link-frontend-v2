"use client";

import useSWR from "swr";

import { getAlumniRequests } from "@/lib/api/alumni";
import { getAdminOAuthClientRequests } from "@/lib/api/client-requests";
import { getSession } from "@/lib/token";

export const PENDING_REQUESTS_KEY = "admin-pending-requests";

export interface PendingRequestCounts {
  alumni: number;
  oauthClients: number;
}

/** Whether any kind has an open ticket — the 工单 nav entry lights for both. */
export function hasPendingRequests(counts?: PendingRequestCounts): boolean {
  return (counts?.alumni ?? 0) + (counts?.oauthClients ?? 0) > 0;
}

/** Open tickets per kind, for the 工单 nav entry and the kind switch. Each list
 *  endpoint already carries the count in `total`; page_size 1 keeps the read to
 *  the aggregate plus one row. A verdict revalidates this key alongside the
 *  queue's own list, so the dot leaves with the ticket it belonged to. A failed
 *  read leaves `data` undefined — no dot, never a wrong one. */
export function usePendingRequestCounts(enabled: boolean) {
  return useSWR(
    () => (enabled && getSession() ? PENDING_REQUESTS_KEY : null),
    async (): Promise<PendingRequestCounts> => {
      const [alumni, oauthClients] = await Promise.all([
        getAlumniRequests({ status: "pending", page: 1, page_size: 1 }),
        getAdminOAuthClientRequests({ status: "pending", page: 1, page_size: 1 }),
      ]);
      return { alumni: alumni.data.data.total, oauthClients: oauthClients.data.data.total };
    },
  );
}
