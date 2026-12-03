import { apiClient } from "@/lib/api/client";
import {
  approveAdminOAuthClientRequest,
  claimOAuthClientRequest,
  getAdminOAuthClientRequests,
  getMyOAuthClientRequests,
  rejectAdminOAuthClientRequest,
  submitOAuthClientRequest,
} from "./client-requests";

jest.mock("@/lib/api/client", () => ({
  apiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

const submit = { client_name: "x", description: "d", client_type: "third_party" as const, redirect_uris: ["https://a.test/cb"], grant_types: ["authorization_code" as const], scopes: ["openid" as const] };

it("pins the request flow's endpoints", () => {
  submitOAuthClientRequest(submit);
  getMyOAuthClientRequests();
  claimOAuthClientRequest(5);
  getAdminOAuthClientRequests({ status: "pending", page: 2 });
  approveAdminOAuthClientRequest(5);
  rejectAdminOAuthClientRequest(5, "改用 https");
  expect(apiClient.post).toHaveBeenCalledWith("/user/oauth-client-requests", submit);
  expect(apiClient.get).toHaveBeenCalledWith("/user/oauth-client-requests");
  expect(apiClient.post).toHaveBeenCalledWith("/user/oauth-client-requests/5/claim", {});
  expect(apiClient.get).toHaveBeenLastCalledWith("/admin/oauth-client-requests", { params: { status: "pending", page: 2 } });
  expect(apiClient.post).toHaveBeenCalledWith("/admin/oauth-client-requests/5/approve", {});
  expect(apiClient.post).toHaveBeenCalledWith("/admin/oauth-client-requests/5/reject", { reject_reason: "改用 https" });
});
