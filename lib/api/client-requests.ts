import { apiClient } from "@/lib/api/client";
import type {
  AdminOAuthClientRequestListParams,
  ApiEnvelope,
  OAuthClientRequest,
  OAuthClientRequestClaimData,
  OAuthClientRequestListData,
  OAuthClientRequestPageData,
  OAuthClientRequestSubmit,
} from "@/lib/api/types";

/** The applicant's half of the registration-request flow. Every read and write
 *  is scoped by the backend to the caller's own requests. */

export function submitOAuthClientRequest(data: OAuthClientRequestSubmit) {
  return apiClient.post<ApiEnvelope<OAuthClientRequest>>("/user/oauth-client-requests", data);
}

export function getMyOAuthClientRequests() {
  return apiClient.get<ApiEnvelope<OAuthClientRequestListData>>("/user/oauth-client-requests");
}

export function claimOAuthClientRequest(id: number) {
  return apiClient.post<ApiEnvelope<OAuthClientRequestClaimData>>(
    `/user/oauth-client-requests/${id}/claim`,
    {},
  );
}

/** The reviewer's queue. Admin-only. */

export function getAdminOAuthClientRequests(params?: AdminOAuthClientRequestListParams) {
  return apiClient.get<ApiEnvelope<OAuthClientRequestPageData>>("/admin/oauth-client-requests", { params });
}

export function approveAdminOAuthClientRequest(id: number) {
  return apiClient.post<ApiEnvelope<OAuthClientRequest>>(`/admin/oauth-client-requests/${id}/approve`, {});
}

export function rejectAdminOAuthClientRequest(id: number, rejectReason: string) {
  return apiClient.post<ApiEnvelope<OAuthClientRequest>>(`/admin/oauth-client-requests/${id}/reject`, {
    reject_reason: rejectReason,
  });
}
