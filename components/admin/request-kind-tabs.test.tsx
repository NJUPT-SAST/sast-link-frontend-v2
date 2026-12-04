import { render, screen } from "@testing-library/react";

let mockPathname = "/admin/requests/alumni";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));
let mockPending: { alumni: number; oauthClients: number } | undefined;
jest.mock("@/hooks/use-pending-request-counts", () => ({
  usePendingRequestCounts: () => ({ data: mockPending }),
}));

import { RequestKindSwitch } from "./request-kind-tabs";

beforeEach(() => {
  mockPathname = "/admin/requests/alumni";
  mockPending = undefined;
});

it("dots only the kind with open tickets, naming the count", () => {
  mockPending = { alumni: 2, oauthClients: 0 };
  render(<RequestKindSwitch />);
  expect(screen.getByRole("link", { name: "校友建号 2 个待处理" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "应用申请" })).toBeInTheDocument();
});

it("shows the dot on the other kind's tab as well, not just the open one", () => {
  mockPathname = "/admin/requests/oauth-clients";
  mockPending = { alumni: 0, oauthClients: 5 };
  render(<RequestKindSwitch />);
  expect(screen.getByRole("link", { name: "应用申请 5 个待处理" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "校友建号" })).toBeInTheDocument();
});

it("renders plain tabs with nothing pending or before the counts arrive", () => {
  const { unmount } = render(<RequestKindSwitch />);
  expect(screen.queryByRole("img")).toBeNull();
  unmount();
  mockPending = { alumni: 0, oauthClients: 0 };
  render(<RequestKindSwitch />);
  expect(screen.queryByRole("img")).toBeNull();
});
