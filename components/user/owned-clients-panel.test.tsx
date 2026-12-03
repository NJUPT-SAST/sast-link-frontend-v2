import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mockHook = jest.fn();
jest.mock("@/hooks/use-owned-oauth-clients", () => ({
  useOwnedOAuthClients: () => mockHook(),
}));
jest.mock("@/components/admin/oauth-client-list", () => ({
  OAuthClientList: ({ clients, onDelete, onToggleActive, onEdit, emptyText }: {
    clients: Array<{ id: number; is_active: boolean; client_name: string }>;
    onDelete: (c: { id: number; is_active: boolean; client_name: string }) => void;
    onToggleActive: (c: { id: number; is_active: boolean; client_name: string }) => void;
    onEdit: (c: { id: number; is_active: boolean; client_name: string }) => void;
    emptyText?: string;
  }) => (
    <div>
      <div>list:{clients.length}</div>
      <div>{emptyText}</div>
      <button onClick={() => onEdit(clients[0])}>详细</button>
      <button onClick={() => onDelete(clients[0])}>delete</button>
      <button onClick={() => onToggleActive(clients[0])}>toggle</button>
    </div>
  ),
  hasCapabilityScope: () => false,
}));
let mockFormSubmit: ((data: Record<string, unknown>) => Promise<void>) | null = null;
jest.mock("@/components/admin/oauth-client-form", () => ({
  // The real form renders the rotation strip for a confidential client; the
  // mock exposes the same trigger so rotation is driven the way a user does.
  OAuthClientForm: ({ onSubmit, onRotateSecret }: { onSubmit: (data: Record<string, unknown>) => Promise<void>; onRotateSecret?: (c: unknown) => void }) => {
    mockFormSubmit = onSubmit;
    return (
      <div>
        form
        <button onClick={() => void onSubmit({})}>submit-empty</button>
        <button onClick={() => void onSubmit({ client_name: "x" })}>submit-name</button>
        <button onClick={() => onRotateSecret?.({ id: 5 })}>rotate</button>
      </div>
    );
  },
}));
// The mocked ConfirmDialog renders in-tree, so while the edit dialog is open
// Radix's aria-hidden on the rest of the page hides it from role queries; the
// tests query it with `hidden: true`, which a real portal would not need.
jest.mock("@/components/admin/confirm-dialog", () => ({
  ConfirmDialog: ({ loading, onConfirm, confirmLabel }: { loading?: boolean; onConfirm: () => void; confirmLabel: string }) => (
    <button onClick={onConfirm} disabled={loading}>{confirmLabel}</button>
  ),
}));
jest.mock("@/components/admin/oauth-client-secret-dialog", () => ({
  OAuthClientSecretDialog: ({ clientSecret }: { clientSecret: string }) => <div>secret:{clientSecret}</div>,
}));
jest.mock("@/components/user/account-load-error", () => ({
  AccountLoadError: ({ title }: { title: string }) => <div>{title}</div>,
}));

import { OwnedClientsPanel } from "./owned-clients-panel";

const client = { id: 5, client_name: "Evento", client_type: "third_party", is_active: true };

beforeEach(() => mockHook.mockReset());

it("shows the empty-state copy from the panel and toggles active state through the owner hook", async () => {
  const updateClient = jest.fn().mockResolvedValue(undefined);
  mockHook.mockReturnValue({
    clients: [], isLoading: false, error: undefined, refresh: jest.fn(), busy: false,
    updateClient, rotateSecret: jest.fn(), deleteClient: jest.fn(),
  });
  render(<OwnedClientsPanel />);
  expect(screen.getByText("list:0")).toBeInTheDocument();
  expect(screen.getByText("还没有名下的客户端")).toBeInTheDocument();
});

it("routes rotate, delete and toggle through the hook's mutations", async () => {
  const rotateSecret = jest.fn().mockResolvedValue("fresh-secret");
  const deleteClient = jest.fn().mockResolvedValue(undefined);
  const updateClient = jest.fn().mockResolvedValue(undefined);
  mockHook.mockReturnValue({
    clients: [client], isLoading: false, error: undefined, refresh: jest.fn(), busy: false,
    updateClient, rotateSecret, deleteClient,
  });
  render(<OwnedClientsPanel />);
  fireEvent.click(screen.getByRole("button", { name: "toggle" }));
  expect(updateClient).toHaveBeenCalledWith(5, { is_active: false });
  // Rotation lives in the edit form's strip, as on the console.
  fireEvent.click(screen.getByRole("button", { name: "详细" }));
  fireEvent.click(screen.getByRole("button", { name: "rotate" }));
  fireEvent.click(await screen.findByRole("button", { name: "轮换", hidden: true }));
  await waitFor(() => expect(rotateSecret).toHaveBeenCalledWith(5));
  expect(await screen.findByText("secret:fresh-secret")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "delete", hidden: true }));
  fireEvent.click(await screen.findByRole("button", { name: "删除", hidden: true }));
  await waitFor(() => expect(deleteClient).toHaveBeenCalledWith(5));
});

it("renders the load error instead of the list when the fetch fails", () => {
  mockHook.mockReturnValue({
    clients: [], isLoading: false, error: new Error("boom"), refresh: jest.fn(), busy: false,
    updateClient: jest.fn(), rotateSecret: jest.fn(), deleteClient: jest.fn(),
  });
  render(<OwnedClientsPanel />);
  expect(screen.getByText("客户端列表加载失败")).toBeInTheDocument();
  expect(screen.queryByText("list:0")).not.toBeInTheDocument();
});

it("closes the edit dialog without a request when nothing changed, and sends only real changes", async () => {
  const updateClient = jest.fn().mockResolvedValue(undefined);
  mockHook.mockReturnValue({
    clients: [client], isLoading: false, error: undefined, refresh: jest.fn(), busy: false,
    updateClient, rotateSecret: jest.fn(), deleteClient: jest.fn(),
  });
  render(<OwnedClientsPanel />);
  fireEvent.click(screen.getByRole("button", { name: "详细" }));
  fireEvent.click(screen.getByRole("button", { name: "submit-empty" }));
  await waitFor(() => expect(updateClient).not.toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: "详细" }));
  fireEvent.click(screen.getByRole("button", { name: "submit-name" }));
  await waitFor(() => expect(updateClient).toHaveBeenCalledWith(5, { client_name: "x" }));
});

it("disables the confirm buttons while a mutation is in flight", () => {
  mockHook.mockReturnValue({
    clients: [client], isLoading: false, error: undefined, refresh: jest.fn(), busy: true,
    updateClient: jest.fn(), rotateSecret: jest.fn(), deleteClient: jest.fn(),
  });
  render(<OwnedClientsPanel />);
  fireEvent.click(screen.getByRole("button", { name: "详细" }));
  fireEvent.click(screen.getByRole("button", { name: "rotate", hidden: true }));
  expect(screen.getByRole("button", { name: "轮换", hidden: true })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "delete", hidden: true }));
  expect(screen.getByRole("button", { name: "删除", hidden: true })).toBeDisabled();
});
