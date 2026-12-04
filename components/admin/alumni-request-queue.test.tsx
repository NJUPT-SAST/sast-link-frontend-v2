import { fireEvent, render, screen } from "@testing-library/react";

const mockSetFilters = jest.fn();
let mockFilters: Record<string, unknown> = {};
let mockLoading = false;
let mockError: unknown;
jest.mock("swr", () => ({ useSWRConfig: () => ({ mutate: jest.fn() }) }));
jest.mock("@/hooks/use-alumni-requests", () => ({
  useAlumniRequests: () => ({ data: { requests: [], page: 1, page_size: 20, total: 0 }, isLoading: mockLoading, error: mockError }),
  buildAlumniRequestsKey: () => "alumni",
}));
jest.mock("@/hooks/use-pending-request-counts", () => ({
  usePendingRequestCounts: () => ({ data: undefined }),
}));
jest.mock("@/hooks/use-admin-list-params", () => ({
  useAlumniRequestListParams: () => [mockFilters, mockSetFilters],
}));
jest.mock("@/components/admin/alumni-request-list", () => ({
  AlumniRequestList: () => <div>list</div>,
}));
jest.mock("@/components/admin/alumni-request-review-dialog", () => ({
  AlumniRequestReviewDialog: () => <div>dialog</div>,
}));

import { AlumniRequestQueue } from "./alumni-request-queue";

beforeEach(() => {
  mockSetFilters.mockReset();
  mockFilters = {};
  mockLoading = false;
  mockError = undefined;
});

it("explains the 未送达 filter only while it is combined with no status", () => {
  mockFilters = { notified: false };
  const { unmount } = render(<AlumniRequestQueue />);
  expect(screen.getByText(/“未送达”也包含尚未审核的申请/)).toBeInTheDocument();
  unmount();
  mockFilters = { notified: false, status: "approved" };
  render(<AlumniRequestQueue />);
  expect(screen.queryByText(/“未送达”也包含尚未审核的申请/)).not.toBeInTheDocument();
});

it("maps the delivery filter onto the tri-state list parameter and resets the page", () => {
  mockFilters = { notified: false };
  render(<AlumniRequestQueue />);
  expect(screen.getByLabelText("通知送达")).toHaveValue("false");
  fireEvent.change(screen.getByLabelText("通知送达"), { target: { value: "false" } });
  expect(mockSetFilters).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, notified: false }));
  fireEvent.change(screen.getByLabelText("通知送达"), { target: { value: "true" } });
  expect(mockSetFilters).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, notified: true }));
  fireEvent.change(screen.getByLabelText("通知送达"), { target: { value: "" } });
  expect(mockSetFilters).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, notified: undefined }));
});

it("submits the keyword on Enter, trimmed, and clears it when emptied", () => {
  render(<AlumniRequestQueue />);
  const keyword = screen.getByLabelText("关键词");
  fireEvent.change(keyword, { target: { value: "  B24040525 " } });
  fireEvent.keyDown(keyword, { key: "Enter" });
  expect(mockSetFilters).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: "B24040525" }));
  fireEvent.change(keyword, { target: { value: "   " } });
  fireEvent.keyDown(keyword, { key: "Enter" });
  expect(mockSetFilters).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: undefined }));
});

// After an approval the dialog is the only surface showing the provisioned
// account; the refresh that follows must not unmount it when the list turns into
// a loading or an error state.
it("keeps the review dialog mounted while the list is loading or failed", () => {
  mockLoading = true;
  const { unmount } = render(<AlumniRequestQueue />);
  expect(screen.getByText("dialog")).toBeInTheDocument();
  expect(screen.queryByText("list")).not.toBeInTheDocument();
  unmount();
  mockLoading = false;
  mockError = new Error("boom");
  render(<AlumniRequestQueue />);
  expect(screen.getByText("dialog")).toBeInTheDocument();
  expect(screen.queryByText("list")).not.toBeInTheDocument();
});
