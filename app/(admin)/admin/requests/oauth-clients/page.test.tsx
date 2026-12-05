import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mockApi = { approve: jest.fn(), reject: jest.fn(), resend: jest.fn(), refresh: jest.fn() };
let mockParams: Record<string, unknown> = {};
let mockPage: { requests: { id: number; client_name: string }[]; page: number; page_size: number; total: number } = {
  requests: [], page: 1, page_size: 20, total: 0,
};
jest.mock("swr", () => ({ __esModule: true, default: () => ({ data: undefined }) }));
jest.mock("@/hooks/use-client-requests", () => ({
  useAdminClientRequests: (params: Record<string, unknown>) => {
    mockParams = params;
    return { page: mockPage, isLoading: false, error: undefined, refresh: mockApi.refresh, busy: false, approve: mockApi.approve, reject: mockApi.reject, resend: mockApi.resend };
  },
}));
jest.mock("@/hooks/use-pending-request-counts", () => ({
  usePendingRequestCounts: () => ({ data: undefined }),
}));
jest.mock("@/lib/api/admin", () => ({ getAdminUsersBatch: jest.fn() }));
jest.mock("@/lib/message", () => ({ message: { success: jest.fn(), warning: jest.fn(), error: jest.fn() } }));
jest.mock("@/components/admin/request-kind-tabs", () => ({ RequestKindSwitch: () => <nav>switch</nav> }));
jest.mock("@/components/admin/oauth-client-request-list", () => ({
  OAuthClientRequestList: ({ onResend }: { onResend?: (request: { id: number }) => void }) => (
    <button type="button" onClick={() => onResend?.({ id: 21 })}>resend-fixture</button>
  ),
}));
jest.mock("@/components/admin/oauth-client-request-review-dialog", () => ({
  OAuthClientRequestReviewDialog: ({ onReject }: { onReject: (id: number, reason: string) => Promise<unknown> }) => (
    <button type="button" onClick={() => void onReject(21, "改用 https")}>reject-fixture</button>
  ),
}));

import { message } from "@/lib/message";
import Page from "./page";

beforeEach(() => {
  mockParams = {};
  mockPage = { requests: [], page: 1, page_size: 20, total: 0 };
  Object.values(mockApi).forEach((fn) => fn.mockReset());
  (message.success as jest.Mock).mockClear();
  (message.warning as jest.Mock).mockClear();
});

it("maps the delivery filter onto the list parameter and resets the page", () => {
  render(<Page />);
  const select = screen.getByLabelText("通知送达");
  expect(select).toHaveValue("");
  fireEvent.change(select, { target: { value: "false" } });
  expect(mockParams).toMatchObject({ page: 1, notified: false });
  fireEvent.change(select, { target: { value: "true" } });
  expect(mockParams).toMatchObject({ page: 1, notified: true });
  fireEvent.change(select, { target: { value: "" } });
  expect(mockParams).toMatchObject({ page: 1 });
  expect(mockParams.notified).toBeUndefined();
});

// `false` is the whole un-notified backlog, pending tickets included; the hint
// says so only for that combination, as the alumni queue does.
it("explains the 未送达 filter only while it is combined with no status", () => {
  render(<Page />);
  expect(screen.queryByText(/“未送达”也包含尚未审核的申请/)).toBeNull();
  fireEvent.change(screen.getByLabelText("通知送达"), { target: { value: "false" } });
  expect(screen.getByText(/“未送达”也包含尚未审核的申请/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("状态"), { target: { value: "approved" } });
  expect(screen.queryByText(/“未送达”也包含尚未审核的申请/)).toBeNull();
});

it("toasts whether a resend made it into the queue", async () => {
  mockApi.resend.mockResolvedValueOnce({ notify_enqueued: true });
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "resend-fixture" }));
  await waitFor(() => expect(message.success).toHaveBeenCalledWith("已重新入队，稍后可刷新查看送达状态"));

  mockApi.resend.mockResolvedValueOnce({ notify_enqueued: false });
  fireEvent.click(screen.getByRole("button", { name: "resend-fixture" }));
  await waitFor(() => expect(message.warning).toHaveBeenCalledWith("未能重新入队，请稍后重试；持续失败请手动联系申请人"));
});

// The dialog closes on a rejection, so the queue caveat for the verdict email
// is the page's to give.
it("toasts the rejection's queue caveat", async () => {
  mockApi.reject.mockResolvedValueOnce({ notify_enqueued: false });
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "reject-fixture" }));
  await waitFor(() => expect(message.warning).toHaveBeenCalledWith("已驳回，但结果邮件未能入队，请在列表中重发通知"));
});
