"use client";

import { useCallback, useState } from "react";
import useSWR from "swr";
import { useSWRConfig } from "swr";

import {
  deleteOwnedOAuthClient,
  getOwnedOAuthClients,
  rotateOwnedOAuthClientSecret,
  updateOwnedOAuthClient,
} from "@/lib/api/owned-clients";
import type { AdminOAuthClient, OwnedOAuthClientUpdateRequest } from "@/lib/api/types";
import { toApiError } from "@/lib/api/errors";
import { message } from "@/lib/message";

export const OWNED_OAUTH_CLIENTS_KEY = "owned-oauth-clients";

interface UseOwnedOAuthClientsResult {
  clients: AdminOAuthClient[];
  isLoading: boolean;
  error: unknown;
  refresh: () => void;
  /** Bounded so the list can disable every action while one is in flight. */
  busy: boolean;
  updateClient: (id: number, data: OwnedOAuthClientUpdateRequest) => Promise<void>;
  rotateSecret: (id: number) => Promise<string | null>;
  deleteClient: (id: number) => Promise<void>;
}

export function useOwnedOAuthClients(): UseOwnedOAuthClientsResult {
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState(false);
  const { data, isLoading, error } = useSWR(
    OWNED_OAUTH_CLIENTS_KEY,
    async () => (await getOwnedOAuthClients()).data.data.clients,
  );
  const refresh = useCallback(() => {
    void mutate(OWNED_OAUTH_CLIENTS_KEY);
  }, [mutate]);

  const updateClient = useCallback(
    async (id: number, data: OwnedOAuthClientUpdateRequest) => {
      setBusy(true);
      try {
        const response = await updateOwnedOAuthClient(id, data);
        message.success(response.data.data.message || "客户端信息更新成功");
        refresh();
      } catch (caught) {
        throw toApiError(caught);
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const rotateSecret = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const response = await rotateOwnedOAuthClientSecret(id);
        refresh();
        return response.data.data.client_secret;
      } catch (caught) {
        throw toApiError(caught);
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const deleteClient = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const response = await deleteOwnedOAuthClient(id);
        message.success(response.data.data.message || "客户端已删除");
        refresh();
      } catch (caught) {
        throw toApiError(caught);
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  return { clients: data ?? [], isLoading, error, refresh, busy, updateClient, rotateSecret, deleteClient };
}
