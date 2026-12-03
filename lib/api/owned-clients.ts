import { apiClient } from "@/lib/api/client";
import type { ApiEnvelope } from "@/lib/api/types";
import type { AdminOAuthClient, OwnedOAuthClientUpdateRequest } from "@/lib/api/types";

/** The owner surface: the registrations `owner_user_id` names, and nothing else.
 *  A registration someone else owns answers 404, indistinguishable from a missing
 *  one. Every write needs the console session — a user-scoped token reads only. */

export function getOwnedOAuthClients() {
  return apiClient.get<ApiEnvelope<{ clients: AdminOAuthClient[] }>>("/user/oauth-clients");
}

export function updateOwnedOAuthClient(id: number, data: OwnedOAuthClientUpdateRequest) {
  return apiClient.put<ApiEnvelope<{ message: string }>>(`/user/oauth-clients/${id}`, data);
}

export function rotateOwnedOAuthClientSecret(id: number) {
  return apiClient.post<ApiEnvelope<{ id: number; client_secret: string }>>(
    `/user/oauth-clients/${id}/rotate-secret`,
  );
}

export function deleteOwnedOAuthClient(id: number) {
  return apiClient.delete<ApiEnvelope<{ message: string }>>(`/user/oauth-clients/${id}`);
}
