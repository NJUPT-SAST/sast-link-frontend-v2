import { act, renderHook, waitFor } from "@testing-library/react";
jest.mock("@/lib/api/alumni", () => ({
  getAlumniRequests: jest.fn().mockResolvedValue({ data: { data: { requests: [], total: 0, page: 1, page_size: 1 } } }),
}));

const mockApi = { approve: jest.fn(), reject: jest.fn(), list: jest.fn() };
jest.mock("@/lib/api/client-requests", () => ({
  approveAdminOAuthClientRequest: (...a: unknown[]) => mockApi.approve(...a),
  rejectAdminOAuthClientRequest: (...a: unknown[]) => mockApi.reject(...a),
  getAdminOAuthClientRequests: (...a: unknown[]) => mockApi.list(...a),
  claimOAuthClientRequest: jest.fn(),
  getMyOAuthClientRequests: jest.fn(),
  submitOAuthClientRequest: jest.fn(),
}));

jest.mock("@/lib/token", () => ({ getSession: () => "session" }));

import { ApiError } from "@/lib/api/errors";
import { buildAdminClientRequestsKey, useAdminClientRequests } from "./use-client-requests";
import { usePendingRequestCounts } from "./use-pending-request-counts";

it("builds the queue key with defaults and omits an unset status", () => {
  expect(buildAdminClientRequestsKey({})).toBe("admin-oauth-client-requests?page=1&page_size=20");
  expect(buildAdminClientRequestsKey({ status: "pending", page: 3, page_size: 50 })).toBe(
    "admin-oauth-client-requests?status=pending&page=3&page_size=50",
  );
});

it("refreshes the queue when someone else ruled on the ticket first", async () => {
  mockApi.list.mockResolvedValue({ data: { data: { requests: [], total: 0, page: 1, page_size: 20 } } });
  mockApi.approve.mockRejectedValueOnce({ isAxiosError: true, response: { status: 422, data: { code: 42204, message: "该申请已被处理" }, headers: {} } });
  const { result } = renderHook(() => useAdminClientRequests({}));
  await result.current.approve(9).catch(() => undefined);
  await waitFor(() => expect(mockApi.list).toHaveBeenCalledTimes(2));
  mockApi.reject.mockRejectedValueOnce(new ApiError("boom", 50000));
  await expect(result.current.reject(9, "x")).rejects.toBeInstanceOf(ApiError);
  expect(mockApi.list).toHaveBeenCalledTimes(2);
  mockApi.reject.mockRejectedValueOnce({ isAxiosError: true, response: { status: 422, data: { code: 42204, message: "该申请已被处理" }, headers: {} } });
  await result.current.reject(9, "x").catch(() => undefined);
  await waitFor(() => expect(mockApi.list).toHaveBeenCalledTimes(3));
});

it("re-reads the open-ticket counts after a verdict", async () => {
  mockApi.list.mockResolvedValue({ data: { data: { requests: [], total: 0, page: 1, page_size: 20 } } });
  mockApi.approve.mockResolvedValue({ data: { data: {} } });
  const { result } = renderHook(() => ({
    queue: useAdminClientRequests({}),
    pending: usePendingRequestCounts(true),
  }));
  await waitFor(() => expect(result.current.pending.data).toEqual({ alumni: 0, oauthClients: 0 }));
  const pendingReads = () => mockApi.list.mock.calls.filter(([params]) => params?.status === "pending").length;
  expect(pendingReads()).toBe(1);
  await act(async () => {
    await result.current.queue.approve(9);
  });
  await waitFor(() => expect(pendingReads()).toBe(2));
});
