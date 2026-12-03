import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { OAuthClientRequest } from "@/lib/api/types";

const mockHook = jest.fn();
jest.mock("@/hooks/use-client-requests", () => ({ useMyClientRequests: () => mockHook() }));
const mockMessageError = jest.fn();
const mockMessageSuccess = jest.fn();
jest.mock("@/lib/message", () => ({
  message: {
    error: (...args: unknown[]) => mockMessageError(...args),
    success: (...args: unknown[]) => mockMessageSuccess(...args),
    warning: jest.fn(),
  },
}));
let mockSubmit: ((data: Record<string, unknown>) => Promise<void>) | null = null;
jest.mock("@/components/admin/oauth-client-form", () => ({
  OAuthClientForm: ({ onSubmit }: { onSubmit: (data: Record<string, unknown>) => Promise<void> }) => {
    mockSubmit = onSubmit;
    return <button onClick={() => void onSubmit({ client_name: "x" })}>submit-fixture</button>;
  },
}));
jest.mock("@/components/admin/oauth-client-secret-dialog", () => ({
  OAuthClientSecretDialog: ({ clientId, clientSecret, mode }: { clientId: string; clientSecret: string; mode?: string }) => (
    <div>secret-dialog:{mode}:{clientId}:{clientSecret}</div>
  ),
}));
jest.mock("@/components/admin/confirm-dialog", () => ({
  ConfirmDialog: ({ onConfirm, confirmLabel, loading }: { onConfirm: () => void; confirmLabel: string; loading?: boolean }) => (
    <button onClick={onConfirm} disabled={loading}>{confirmLabel}</button>
  ),
}));
jest.mock("@/components/user/account-load-error", () => ({
  AccountLoadError: ({ title }: { title: string }) => <div>{title}</div>,
}));

import { ClientRequestSection } from "./client-request-section";

const base: OAuthClientRequest = {
  id: 3, requester_user_id: 7, client_name: "活动页", description: "报名", client_type: "third_party",
  redirect_uris: ["https://events.test/cb"], grant_types: ["authorization_code"], scopes: ["openid"],
  status: "pending", reject_reason: "", client_id: null, secret_pending: false,
  reviewed_at: null, created_at: "2026-12-03T00:00:00Z", updated_at: "2026-12-03T00:00:00Z",
};

function hook(overrides: Partial<ReturnType<typeof mockHook>> = {}) {
  mockHook.mockReturnValue({ requests: [], isLoading: false, error: undefined, refresh: jest.fn(), busy: false, submit: jest.fn(), claim: jest.fn(), ...overrides });
}

beforeEach(() => { mockHook.mockReset(); mockMessageError.mockReset(); mockMessageSuccess.mockReset(); });

it("shows a failed submit's reason and keeps the form open", async () => {
  hook({ submit: jest.fn().mockRejectedValue({ isAxiosError: true, response: { status: 422, data: { code: 42200, message: "待处理的申请数量已达上限" }, headers: {} } }) });
  render(<ClientRequestSection />);
  fireEvent.click(screen.getByRole("button", { name: "申请新客户端" }));
  fireEvent.click(screen.getByRole("button", { name: "submit-fixture" }));
  await waitFor(() => expect(mockMessageError).toHaveBeenCalledWith("待处理的申请数量已达上限"));
  expect(mockMessageSuccess).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

it("renders the verdicts and claims a pending secret once through the confirm step", async () => {
  const claim = jest.fn().mockResolvedValue({ client_id: "approved-id", client_secret: "one-time" });
  hook({ requests: [
    { ...base, status: "rejected", reject_reason: "回调需 https" },
    { ...base, id: 4, status: "approved", client_id: "public-id", client_type: "first_party" },
    { ...base, id: 5, status: "approved", client_id: "approved-id", secret_pending: true },
  ], claim });
  render(<ClientRequestSection />);
  expect(screen.getByText("驳回原因：回调需 https")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "生成密钥" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "生成密钥" }));
  fireEvent.click(screen.getByRole("button", { name: "生成" }));
  await waitFor(() => expect(claim).toHaveBeenCalledWith(5));
  expect(await screen.findByText("secret-dialog:claim:approved-id:one-time")).toBeInTheDocument();
});
