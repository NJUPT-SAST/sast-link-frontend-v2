import { render, screen } from "@testing-library/react";

jest.mock("swr", () => ({ useSWRConfig: () => ({ mutate: jest.fn() }) }));
jest.mock("@/hooks/use-alumni-requests", () => ({
  useAlumniRequests: () => ({ data: undefined, isLoading: false, error: undefined }),
  buildAlumniRequestsKey: () => "alumni",
}));
jest.mock("@/hooks/use-pending-request-counts", () => ({
  usePendingRequestCounts: () => ({ data: undefined }),
}));
jest.mock("@/hooks/use-admin-list-params", () => ({
  useAlumniRequestListParams: () => [{}, jest.fn()],
}));

import Page from "./page";

it("mounts the alumni queue inside the queue centre", () => {
  render(<Page />);
  expect(screen.getByRole("heading", { level: 1, name: "校友建号" })).toBeInTheDocument();
  expect(screen.getByLabelText("状态")).toBeInTheDocument();
  expect(screen.getByLabelText("通知送达")).toBeInTheDocument();
});
