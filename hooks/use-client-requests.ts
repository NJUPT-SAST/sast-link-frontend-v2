"use client";

import { useCallback, useState } from "react";
import useSWR from "swr";
import { useSWRConfig } from "swr";

import {
  approveAdminOAuthClientRequest,
  claimOAuthClientRequest,
  getAdminOAuthClientRequests,
  getMyOAuthClientRequests,
  rejectAdminOAuthClientRequest,
  resendAdminOAuthClientRequestNotification,
  submitOAuthClientRequest,
} from "@/lib/api/client-requests";
import type { AdminOAuthClientRequestListParams, OAuthClientRequestSubmit } from "@/lib/api/types";
import { toApiError, type ApiError } from "@/lib/api/errors";
import { CODE_REQUEST_REVIEWED } from "@/lib/api/error-codes";
import { PENDING_REQUESTS_KEY } from "@/hooks/use-pending-request-counts";

export const MY_CLIENT_REQUESTS_KEY = "my-oauth-client-requests";

export function buildAdminClientRequestsKey(params: AdminOAuthClientRequestListParams) {
  const search = new URLSearchParams();
  if (params.status) search.set("status", params.status);
  search.set("page", String(params.page ?? 1));
  search.set("page_size", String(params.page_size ?? 20));
  // Part of the key: without it, switching the delivery filter would re-render
  // the same cached page instead of fetching the other set.
  if (params.notified !== undefined) search.set("notified", String(params.notified));
  return `admin-oauth-client-requests?${search.toString()}`;
}

/** The applicant's requests plus the two applicant mutations. A failed mutation
 *  is thrown as an ApiError so the caller can show the backend's reason. */
export function useMyClientRequests() {
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState(false);
  const { data, isLoading, error } = useSWR(MY_CLIENT_REQUESTS_KEY, async () => {
    const response = await getMyOAuthClientRequests();
    return response.data.data.requests;
  });
  const refresh = useCallback(() => {
    void mutate(MY_CLIENT_REQUESTS_KEY);
    // A fresh approval / claim changes the owned-client list too.
    void mutate("owned-oauth-clients");
  }, [mutate]);

  const submit = useCallback(
    async (data: OAuthClientRequestSubmit) => {
      setBusy(true);
      try {
        const response = await submitOAuthClientRequest(data);
        refresh();
        return response.data.data;
      } catch (caught) {
        throw toApiError(caught);
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const claim = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const response = await claimOAuthClientRequest(id);
        refresh();
        return response.data.data;
      } catch (caught) {
        throw toApiError(caught);
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  return { requests: data ?? [], isLoading, error, refresh, busy, submit, claim };
}

/** The reviewer's queue plus approve / reject. */
export function useAdminClientRequests(params: AdminOAuthClientRequestListParams) {
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState(false);
  const { data, isLoading, error } = useSWR(
    () => buildAdminClientRequestsKey(params),
    async () => (await getAdminOAuthClientRequests(params)).data.data,
    { revalidateOnFocus: false },
  );
  const refresh = useCallback(() => {
    void mutate(buildAdminClientRequestsKey(params));
    // A verdict moves a ticket out of pending, so the nav and switch dots go with it.
    void mutate(PENDING_REQUESTS_KEY);
  }, [mutate, params]);

  const approve = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const response = await approveAdminOAuthClientRequest(id);
        refresh();
        return response.data.data;
      } catch (caught) {
        throw refreshIfReviewed(caught, refresh);
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const reject = useCallback(
    async (id: number, reason: string) => {
      setBusy(true);
      try {
        const response = await rejectAdminOAuthClientRequest(id, reason);
        refresh();
        return response.data.data;
      } catch (caught) {
        throw refreshIfReviewed(caught, refresh);
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const resend = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const response = await resendAdminOAuthClientRequestNotification(id);
        refresh();
        return response.data.data;
      } catch (caught) {
        throw refreshIfReviewed(caught, refresh);
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  return { page: data, isLoading, error, refresh, busy, approve, reject, resend };
}

/** Someone else ruled on the ticket first: the queue is stale, so it is
 *  revalidated before the error reaches the dialog that closes on this code. */
function refreshIfReviewed(caught: unknown, refresh: () => void): ApiError {
  const apiError = toApiError(caught);
  if (apiError.code === CODE_REQUEST_REVIEWED) refresh();
  return apiError;
}
