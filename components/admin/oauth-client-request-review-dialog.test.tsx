import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { OAuthClientRequest, OAuthClientRequestVerdict } from "@/lib/api/types";
import { OAuthClientRequestReviewDialog } from "./oauth-client-request-review-dialog";

const pending: OAuthClientRequest = {
  id: 9,
  requester_user_id: 34,
  client_name: "活动报名页",
  description: "部门活动报名与签到",
  client_type: "third_party",
  redirect_uris: ["https://events.example.test/cb"],
  grant_types: ["authorization_code"],
  scopes: ["openid", "user:read"],
  status: "pending",
  reject_reason: "",
  client_id: null,
  secret_pending: false,
  reviewed_at: null,
  notify_attempts: 0,
  notified_at: null,
  created_at: "2026-12-03T12:00:00Z",
  updated_at: "2026-12-03T12:00:00Z",
};

const approved: OAuthClientRequestVerdict = { ...pending, status: "approved", client_id: "approved-id", secret_pending: true, notify_enqueued: true };

function apiFailure(status: number, code: number, message: string) {
  return { isAxiosError: true, response: { status, data: { code, message, data: null }, headers: {} }, message };
}

function renderDialog(overrides: { onApprove?: jest.Mock; onReject?: jest.Mock; onOpenChange?: jest.Mock } = {}) {
  const onApprove = overrides.onApprove ?? jest.fn().mockResolvedValue(approved);
  const onReject = overrides.onReject ?? jest.fn().mockResolvedValue(undefined);
  const onOpenChange = overrides.onOpenChange ?? jest.fn();
  render(
    <OAuthClientRequestReviewDialog
      request={pending}
      requesterName="刘华强"
      open
      onOpenChange={onOpenChange}
      onApprove={onApprove}
      onReject={onReject}
    />,
  );
  return { onApprove, onReject, onOpenChange };
}

it("shows the registration the reviewer is about to create and flags a user scope", () => {
  renderDialog();
  expect(screen.getByText(/刘华强 申请注册「活动报名页」/)).toBeInTheDocument();
  expect(screen.getByText(/含 user:\* 权限：批准后/)).toBeInTheDocument();
  expect(screen.getByText("部门活动报名与签到")).toBeInTheDocument();
  expect(screen.getByText("https://events.example.test/cb")).toBeInTheDocument();
});

it("approves in two steps and reports the registered client without a secret", async () => {
  const { onApprove } = renderDialog();
  fireEvent.click(screen.getByRole("button", { name: "批准" }));
  expect(onApprove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "确认批准" }));
  await waitFor(() => expect(onApprove).toHaveBeenCalledWith(9));
  expect(await screen.findByText(/客户端已注册到申请人名下（approved-id）/)).toBeInTheDocument();
  expect(screen.getByText("密钥由申请人自行生成。")).toBeInTheDocument();
  expect(screen.getByText("结果邮件已进入发送队列。")).toBeInTheDocument();
  expect(screen.queryByText(/client_secret/)).not.toBeInTheDocument();
});

it("requires a reason to reject and sends it trimmed", async () => {
  const { onReject } = renderDialog();
  fireEvent.click(screen.getByRole("button", { name: "驳回" }));
  fireEvent.click(screen.getByRole("button", { name: "确认驳回" }));
  expect(screen.getByRole("alert")).toHaveTextContent("请填写驳回原因");
  expect(onReject).not.toHaveBeenCalled();
  fireEvent.change(screen.getByPlaceholderText(/说明需要修改的地方/), { target: { value: "  回调需 https " } });
  fireEvent.click(screen.getByRole("button", { name: "确认驳回" }));
  await waitFor(() => expect(onReject).toHaveBeenCalledWith(9, "回调需 https"));
});

it("closes when someone else already ruled on the request", async () => {
  const { onOpenChange } = renderDialog({ onApprove: jest.fn().mockRejectedValue(apiFailure(422, 42204, "该申请已被处理")) });
  fireEvent.click(screen.getByRole("button", { name: "批准" }));
  fireEvent.click(screen.getByRole("button", { name: "确认批准" }));
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
});

it("tells the reviewer to reject when the applicant may no longer hold a client", async () => {
  renderDialog({ onApprove: jest.fn().mockRejectedValue(apiFailure(422, 42200, "申请人已不具备申请资格，请驳回该申请")) });
  fireEvent.click(screen.getByRole("button", { name: "批准" }));
  fireEvent.click(screen.getByRole("button", { name: "确认批准" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("申请人已降级或注销");
});

it("keeps the dialog open and surfaces the reason when the snapshot no longer validates", async () => {
  renderDialog({ onApprove: jest.fn().mockRejectedValue(apiFailure(400, 40000, "admin scope 不能通过申请授予")) });
  fireEvent.click(screen.getByRole("button", { name: "批准" }));
  fireEvent.click(screen.getByRole("button", { name: "确认批准" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("，请驳回并说明需修改处。");
});

it("shows a throttle or outage as a retryable message, not as a reason to reject", async () => {
  renderDialog({ onApprove: jest.fn().mockRejectedValue(apiFailure(429, 42900, "请求过于频繁")) });
  fireEvent.click(screen.getByRole("button", { name: "批准" }));
  fireEvent.click(screen.getByRole("button", { name: "确认批准" }));
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("请求过于频繁");
  expect(alert).not.toHaveTextContent("请驳回");
});

// Whether the applicant's email made it into the queue is the reviewer's to
// see: a false is the cue to use the list's resend, not to approve again.
it("reports whether the verdict email was queued", async () => {
  renderDialog({
    onApprove: jest.fn().mockResolvedValue({ ...approved, notify_enqueued: false }),
  });
  fireEvent.click(screen.getByRole("button", { name: "批准" }));
  fireEvent.click(screen.getByRole("button", { name: "确认批准" }));
  expect(await screen.findByText("结果邮件未能入队，请在列表中重发通知。")).toBeInTheDocument();
});
