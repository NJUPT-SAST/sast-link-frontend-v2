import { renderHook, waitFor } from "@testing-library/react";

const mockBatch = jest.fn();
jest.mock("@/lib/api/admin", () => ({
  getAdminOAuthClients: jest.fn(),
  getAdminUsersBatch: (...args: unknown[]) => mockBatch(...args),
}));
jest.mock("@/lib/token", () => ({ getSession: () => null }));

import { useAdminOwnerNames } from "./use-admin-oauth-clients";

it("resolves the distinct owner ids in one batch read and skips the read when none", async () => {
  mockBatch.mockResolvedValue({ data: { data: { users: [{ id: 7, name: "刘华强" }, { id: 9, name: "" }] } } });
  const clients = [
    { id: 1, owner_user_id: 7 },
    { id: 2, owner_user_id: 7 },
    { id: 3, owner_user_id: 9 },
    { id: 4, owner_user_id: null },
  ] as never[];
  const { result } = renderHook(() => useAdminOwnerNames(clients));
  await waitFor(() => expect(result.current).toEqual({ 7: "刘华强", 9: "用户 #9" }));
  expect(mockBatch).toHaveBeenCalledWith([7, 9]);
  mockBatch.mockClear();
  renderHook(() => useAdminOwnerNames([{ id: 1, owner_user_id: null }] as never[]));
  expect(mockBatch).not.toHaveBeenCalled();
});
