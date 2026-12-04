import { render, screen } from "@testing-library/react";

let mockRole = "admin";
jest.mock("next/navigation", () => ({ usePathname: () => "/admin/users" }));
jest.mock("@/store/use-user-profile-store", () => ({
  useUserProfileStore: (select: (state: unknown) => unknown) => select({ profile: { role: mockRole } }),
}));

let mockPending: { alumni: number; oauthClients: number } | undefined;
let mockEnabled: boolean | undefined;
jest.mock("@/hooks/use-pending-request-counts", () => ({
  ...jest.requireActual("@/hooks/use-pending-request-counts"),
  usePendingRequestCounts: (enabled: boolean) => {
    mockEnabled = enabled;
    return { data: enabled ? mockPending : undefined };
  },
}));

import { AdminNav } from "./admin-nav";

beforeEach(() => {
  mockRole = "admin";
  mockPending = undefined;
  mockEnabled = undefined;
});

it("marks the 工单 entry while either kind has an open ticket, and only that entry", () => {
  mockPending = { alumni: 2, oauthClients: 0 };
  const { unmount } = render(<AdminNav />);
  expect(mockEnabled).toBe(true);
  expect(screen.getByRole("link", { name: "工单 有待处理的工单" })).toBeInTheDocument();
  expect(screen.getAllByRole("img")).toHaveLength(1);
  unmount();

  mockPending = { alumni: 0, oauthClients: 1 };
  render(<AdminNav />);
  expect(screen.getByRole("link", { name: "工单 有待处理的工单" })).toBeInTheDocument();
});

it("shows no dot with nothing pending", () => {
  mockPending = { alumni: 0, oauthClients: 0 };
  render(<AdminNav />);
  expect(screen.getByRole("link", { name: "工单" })).toBeInTheDocument();
  expect(screen.queryByRole("img")).toBeNull();
});

it("does not read the counts for a role that has no 工单 entry", () => {
  mockRole = "manager";
  render(<AdminNav />);
  expect(screen.queryByRole("link", { name: /工单/ })).toBeNull();
  expect(mockEnabled).toBe(false);
});
