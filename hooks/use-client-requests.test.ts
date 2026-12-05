import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { SWRConfig } from "swr";

// SWR's cache is module-global: a fresh provider keeps an earlier test's read
// from being deduped into a test that must see its own.
const freshCache = ({ children }: { children: ReactNode }) =>
  createElement(SWRConfig, { value: { provider: () => new Map() } }, children);
jest.mock("@/lib/api/alumni", () => ({
  getAlumniRequests: jest.fn().mockResolvedValue({ data: { data: { requests: [], total: 0, page: 1, page_size: 1 } } }),
}));

const mockApi = { approve: jest.fn(), reject: jest.fn(), resend: jest.fn(), list: jest.fn() };
jest.mock("@/lib/api/client-requests", () => ({
  approveAdminOAuthClientRequest: (...a: unknown[]) => mockApi.approve(...a),
  rejectAdminOAuthClientRequest: (...a: unknown[]) => mockApi.reject(...a),
  resendAdminOAuthClientRequestNotification: (...a: unknown[]) => mockApi.resend(...a),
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
  // The delivery filter is part of the key: without it, switching the filter
  // would re-render the same cached page instead of fetching the other set.
  expect(buildAdminClientRequestsKey({ notified: false })).toBe(
    "admin-oauth-client-requests?page=1&page_size=20&notified=false",
  );
  expect(buildAdminClientRequestsKey({ notified: true })).not.toBe(buildAdminClientRequestsKey({}));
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
  }), { wrapper: freshCache });
  await waitFor(() => expect(result.current.pending.data).toEqual({ alumni: 0, oauthClients: 0 }));
  const pendingReads = () => mockApi.list.mock.calls.filter(([params]) => params?.status === "pending").length;
  expect(pendingReads()).toBe(1);
  await act(async () => {
    await result.current.queue.approve(9);
  });
  await waitFor(() => expect(pendingReads()).toBe(2));
});

it("resend re-queues the verdict email and refreshes the queue and the counts", async () => {
  mockApi.list.mockResolvedValue({ data: { data: { requests: [], total: 0, page: 1, page_size: 20 } } });
  mockApi.resend = jest.fn().mockResolvedValue({ data: { data: { notify_enqueued: true } } });
  const { result } = renderHook(() => ({
    queue: useAdminClientRequests({}),
    pending: usePendingRequestCounts(true),
  }), { wrapper: freshCache });
  await waitFor(() => expect(result.current.pending.data).toEqual({ alumni: 0, oauthClients: 0 }));
  const pendingReads = () => mockApi.list.mock.calls.filter(([params]) => params?.status === "pending").length;
  expect(pendingReads()).toBe(1);
  await act(async () => {
    await expect(result.current.queue.resend(9)).resolves.toEqual({ notify_enqueued: true });
  });
  expect(mockApi.resend).toHaveBeenCalledWith(9);
  await waitFor(() => expect(pendingReads()).toBe(2));
});
