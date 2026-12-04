import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mockOwned = jest.fn();
jest.mock("@/hooks/use-owned-oauth-clients", () => ({ useOwnedOAuthClients: () => mockOwned() }));
const mockMine = jest.fn();
jest.mock("@/hooks/use-client-requests", () => ({ useMyClientRequests: () => mockMine() }));
const mockMessageError = jest.fn();
const mockMessageSuccess = jest.fn();
jest.mock("@/lib/message", () => ({
  message: {
    error: (...args: unknown[]) => mockMessageError(...args),
    success: (...args: unknown[]) => mockMessageSuccess(...args),
    warning: jest.fn(),
  },
}));
jest.mock("@/components/admin/oauth-client-form", () => ({
  // The real form renders the rotation strip for a confidential client; the
  // mock exposes the same trigger so rotation is driven the way a user does.
  OAuthClientForm: ({ mode, onSubmit, onRotateSecret, client }: {
    mode: string;
    onSubmit: (data: Record<string, unknown>) => Promise<void>;
    onRotateSecret?: (c: { id: number }) => void;
    client?: { id: number };
  }) => (
    <div>
      form:{mode}
      <button onClick={() => void onSubmit({})}>submit-empty</button>
      <button onClick={() => void onSubmit({ client_name: "x" })}>submit-name</button>
      {onRotateSecret && <button onClick={() => onRotateSecret?.(client!)}>rotate</button>}
    </div>
  ),
}));
// The mocked ConfirmDialog renders in-tree, so while a dialog is open Radix's
// aria-hidden on the rest of the page hides it from role queries; the tests
// query it with `hidden: true`, which a real portal would not need.
jest.mock("@/components/admin/confirm-dialog", () => ({
  ConfirmDialog: ({ open, loading, onConfirm, confirmLabel }: { open: boolean; loading?: boolean; onConfirm: () => void; confirmLabel: string }) =>
    open ? <button onClick={onConfirm} disabled={loading}>{confirmLabel}</button> : null,
}));
jest.mock("@/components/admin/oauth-client-secret-dialog", () => ({
  OAuthClientSecretDialog: ({ clientId, clientSecret, mode }: { clientId: string; clientSecret: string; mode?: string }) => (
    <div>secret-dialog:{mode}:{clientId}:{clientSecret}</div>
  ),
}));
jest.mock("@/components/user/account-load-error", () => ({
  AccountLoadError: ({ title }: { title: string }) => <div>{title}</div>,
}));

import { OwnedClientsPanel } from "./owned-clients-panel";
import { INTEGRATOR_GUIDE_URL } from "@/lib/constants/admin";

const client = (overrides: Record<string, unknown> = {}) => ({
  id: 5, client_id: "c-evento", client_name: "Evento", client_type: "third_party",
  redirect_uris: ["https://evento.test/cb"], grant_types: ["authorization_code"], scopes: ["openid"],
  is_active: true, owner_user_id: 7, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-03T00:00:00Z", ...overrides,
});
const request = (overrides: Record<string, unknown> = {}) => ({
  id: 3, requester_user_id: 7, client_name: "活动页", description: "报名", client_type: "third_party",
  redirect_uris: ["https://events.test/cb"], grant_types: ["authorization_code"], scopes: ["openid"],
  status: "pending", reject_reason: "", client_id: null, secret_pending: false, reviewed_at: null,
  created_at: "2026-12-02T00:00:00Z", updated_at: "2026-12-04T00:00:00Z", ...overrides,
});

function hooks(owned: Record<string, unknown> = {}, mine: Record<string, unknown> = {}) {
  mockOwned.mockReturnValue({
    clients: [], isLoading: false, error: undefined, refresh: jest.fn(), busy: false,
    updateClient: jest.fn(), rotateSecret: jest.fn(), deleteClient: jest.fn(), ...owned,
  });
  mockMine.mockReturnValue({
    requests: [], isLoading: false, error: undefined, refresh: jest.fn(), busy: false,
    submit: jest.fn(), claim: jest.fn(), ...mine,
  });
}

function headings(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("li .type-headline")).map((node) => node.textContent ?? "");
}

beforeEach(() => {
  mockOwned.mockReset();
  mockMine.mockReset();
  mockMessageError.mockReset();
  mockMessageSuccess.mockReset();
});

it("shows one empty state for both lists and opens the request form from the header button", () => {
  hooks();
  render(<OwnedClientsPanel />);
  expect(screen.getByRole("heading", { level: 1, name: "OAuth 客户端" })).toBeInTheDocument();
  expect(screen.getByText("还没有名下的客户端，也没有提交过申请。")).toBeInTheDocument();
  // The integrator guide is the backend's document; the header links to it.
  const guide = screen.getByRole("link", { name: "接入指南" });
  expect(guide).toHaveAttribute("href", INTEGRATOR_GUIDE_URL);
  expect(guide).toHaveAttribute("target", "_blank");
  fireEvent.click(screen.getByRole("button", { name: "申请新客户端" }));
  expect(screen.getByText("form:request")).toBeInTheDocument();
});

it("lists registrations and requests by recency, an approved request folded into the client it produced", () => {
  hooks(
    {
      clients: [
        client(),
        client({ id: 6, client_id: "c-portal", client_name: "Portal", client_type: "first_party", updated_at: "2026-12-01T00:00:00Z" }),
      ],
    },
    {
      requests: [
        request({ id: 11, client_name: "待审页", updated_at: "2026-12-04T00:00:00Z" }),
        request({ id: 12, client_name: "被驳页", status: "rejected", reject_reason: "回调需 https", updated_at: "2026-12-02T00:00:00Z" }),
        request({ id: 13, client_name: "活动页", status: "approved", client_id: "c-evento", secret_pending: true, updated_at: "2026-12-01T12:00:00Z" }),
        request({ id: 14, client_name: "已删页", status: "approved", client_id: null, updated_at: "2026-12-05T00:00:00Z" }),
      ],
    },
  );
  const { container } = render(<OwnedClientsPanel />);
  expect(headings(container)).toEqual(["已删页", "待审页", "Evento", "被驳页", "Portal"]);
  // The folded request speaks through the client row: the pending claim is offered
  // there, and the toggle is not, since the backend keeps the client inactive
  // until the claim.
  const evento = screen.getByText("Evento").closest("li")!;
  expect(within(evento).getByText("待生成密钥")).toBeInTheDocument();
  expect(within(evento).getByRole("button", { name: "生成密钥" })).toBeInTheDocument();
  expect(within(evento).queryByRole("button", { name: "停用" })).not.toBeInTheDocument();
  // Standalone requests show their verdict; none of them is actionable here.
  expect(screen.getByText("回调需 https")).toBeInTheDocument();
  expect(screen.getByText("客户端已删除")).toBeInTheDocument();
});

it("claims a pending secret through the confirm step, keyed on the request", async () => {
  const claim = jest.fn().mockResolvedValue({ client_id: "c-evento", client_secret: "one-time" });
  hooks(
    { clients: [client()] },
    { requests: [request({ status: "approved", client_id: "c-evento", secret_pending: true })], claim },
  );
  render(<OwnedClientsPanel />);
  fireEvent.click(screen.getByRole("button", { name: "生成密钥" }));
  fireEvent.click(await screen.findByRole("button", { name: "生成", hidden: true }));
  await waitFor(() => expect(claim).toHaveBeenCalledWith(3));
  expect(await screen.findByText("secret-dialog:claim:c-evento:one-time")).toBeInTheDocument();
});

it("routes toggle, edit and rotation through the owner hook", async () => {
  const updateClient = jest.fn().mockResolvedValue(undefined);
  const rotateSecret = jest.fn().mockResolvedValue("fresh-secret");
  hooks({ clients: [client()], updateClient, rotateSecret });
  render(<OwnedClientsPanel />);
  fireEvent.click(screen.getByRole("button", { name: "停用" }));
  expect(updateClient).toHaveBeenCalledWith(5, { is_active: false });
  fireEvent.click(screen.getByRole("button", { name: "编辑" }));
  expect(screen.getByText("form:owner-edit")).toBeInTheDocument();
  // Rotation lives in the edit form's strip, as on the console.
  fireEvent.click(screen.getByRole("button", { name: "rotate" }));
  fireEvent.click(await screen.findByRole("button", { name: "轮换", hidden: true }));
  await waitFor(() => expect(rotateSecret).toHaveBeenCalledWith(5));
  expect(await screen.findByText("secret-dialog:rotate:c-evento:fresh-secret")).toBeInTheDocument();
});

it("deletes through the confirm step", async () => {
  const deleteClient = jest.fn().mockResolvedValue(undefined);
  hooks({ clients: [client()], deleteClient });
  render(<OwnedClientsPanel />);
  fireEvent.click(screen.getByRole("button", { name: "删除" }));
  // The card's own 删除 and the confirm's share a name; the confirm is the last.
  fireEvent.click(screen.getAllByRole("button", { name: "删除", hidden: true }).at(-1)!);
  await waitFor(() => expect(deleteClient).toHaveBeenCalledWith(5));
});

it("leaves the toggle of an admin-scoped client to the console, and says so in the open", () => {
  hooks({ clients: [client({ scopes: ["openid", "admin:read"] }), client({ id: 6, client_id: "c-portal", client_name: "Portal", is_active: false })] });
  render(<OwnedClientsPanel />);
  const toggle = screen.getByRole("button", { name: "停用" });
  expect(toggle).toBeDisabled();
  // Touch has no hover: the reason is a visible line, not a title.
  expect(screen.getByText("含 admin:* 权限的客户端只能由管理员启停。")).toBeInTheDocument();
  expect(screen.getAllByText("启用")).toHaveLength(1);
});

it("keeps the request form open and shows the backend's reason when the submit fails", async () => {
  const submit = jest.fn().mockRejectedValue(new Error("待处理的申请数量已达上限"));
  hooks({}, { submit });
  render(<OwnedClientsPanel />);
  fireEvent.click(screen.getByRole("button", { name: "申请新客户端" }));
  fireEvent.click(screen.getByRole("button", { name: "submit-name" }));
  await waitFor(() => expect(mockMessageError).toHaveBeenCalledWith("待处理的申请数量已达上限"));
  expect(mockMessageSuccess).not.toHaveBeenCalled();
  expect(screen.getByText("form:request")).toBeInTheDocument();
});

it("closes the edit dialog without a request when nothing changed, and sends only real changes", async () => {
  const updateClient = jest.fn().mockResolvedValue(undefined);
  hooks({ clients: [client()], updateClient });
  render(<OwnedClientsPanel />);
  fireEvent.click(screen.getByRole("button", { name: "编辑" }));
  fireEvent.click(screen.getByRole("button", { name: "submit-empty" }));
  await waitFor(() => expect(updateClient).not.toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: "编辑" }));
  fireEvent.click(screen.getByRole("button", { name: "submit-name" }));
  await waitFor(() => expect(updateClient).toHaveBeenCalledWith(5, { client_name: "x" }));
});

it("renders a load error for either list instead of the merged one", () => {
  hooks({ error: new Error("boom") });
  render(<OwnedClientsPanel />);
  expect(screen.getByText("客户端列表加载失败")).toBeInTheDocument();
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
});
it("renders the request list's load error when only that fetch fails", () => {
  hooks({}, { error: new Error("boom") });
  render(<OwnedClientsPanel />);
  expect(screen.getByText("申请列表加载失败")).toBeInTheDocument();
});

it("disables the header button and every card action while a mutation is in flight", () => {
  hooks({ clients: [client()], busy: true });
  render(<OwnedClientsPanel />);
  expect(screen.getByRole("button", { name: "申请新客户端" })).toBeDisabled();
  for (const name of ["停用", "编辑", "删除"]) {
    expect(screen.getByRole("button", { name })).toBeDisabled();
  }
});
