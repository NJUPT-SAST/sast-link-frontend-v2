import { renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";

// SWR's cache is module-global: a fresh provider keeps an earlier test's result
// from being deduped into a test that must see its own read.
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map() }}>{children}</SWRConfig>
);

const mockApi = { alumni: jest.fn(), clients: jest.fn() };
jest.mock("@/lib/api/alumni", () => ({
  getAlumniRequests: (...a: unknown[]) => mockApi.alumni(...a),
}));
jest.mock("@/lib/api/client-requests", () => ({
  getAdminOAuthClientRequests: (...a: unknown[]) => mockApi.clients(...a),
}));
let mockSession: string | null = null;
jest.mock("@/lib/token", () => ({ getSession: () => mockSession }));

import { hasPendingRequests, usePendingRequestCounts } from "./use-pending-request-counts";

const page = (total: number) => ({
  data: { data: { requests: [], total, page: 1, page_size: 1 } },
});

beforeEach(() => {
  mockApi.alumni.mockReset();
  mockApi.clients.mockReset();
  mockSession = null;
});

it("reads each kind's pending total with a one-row page", async () => {
  mockSession = "session";
  mockApi.alumni.mockResolvedValue(page(3));
  mockApi.clients.mockResolvedValue(page(0));
  const { result } = renderHook(() => usePendingRequestCounts(true));
  await waitFor(() => expect(result.current.data).toEqual({ alumni: 3, oauthClients: 0 }));
  expect(mockApi.alumni).toHaveBeenCalledWith({ status: "pending", page: 1, page_size: 1 });
  expect(mockApi.clients).toHaveBeenCalledWith({ status: "pending", page: 1, page_size: 1 });
});

it("reads nothing for a role without the 工单 entry, nor without a session", () => {
  mockSession = "session";
  renderHook(() => usePendingRequestCounts(false));
  mockSession = null;
  renderHook(() => usePendingRequestCounts(true));
  expect(mockApi.alumni).not.toHaveBeenCalled();
  expect(mockApi.clients).not.toHaveBeenCalled();
});

it("leaves the counts undefined when the read fails", async () => {
  mockSession = "session";
  mockApi.alumni.mockRejectedValue(new Error("boom"));
  const { result } = renderHook(() => usePendingRequestCounts(true), { wrapper });
  await waitFor(() => expect(result.current.error).toBeDefined());
  expect(result.current.data).toBeUndefined();
  expect(hasPendingRequests(result.current.data)).toBe(false);
});

it("lights the nav entry for either kind", () => {
  expect(hasPendingRequests(undefined)).toBe(false);
  expect(hasPendingRequests({ alumni: 0, oauthClients: 0 })).toBe(false);
  expect(hasPendingRequests({ alumni: 1, oauthClients: 0 })).toBe(true);
  expect(hasPendingRequests({ alumni: 0, oauthClients: 2 })).toBe(true);
});
