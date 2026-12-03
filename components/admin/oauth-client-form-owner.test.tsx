import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { AdminOAuthClient } from "@/lib/api/types";
import { OAuthClientForm } from "./oauth-client-form";

const mockUsers = jest.fn();
jest.mock("@/hooks/use-admin-users", () => ({
  useAdminUsers: (params?: { keyword?: string }) => (params?.keyword ? mockUsers(params) : { data: undefined, isLoading: false }),
}));

const client: AdminOAuthClient = {
  id: 1,
  client_id: "abc123",
  client_name: "Evento",
  client_type: "third_party",
  redirect_uris: ["https://evento.example.com/callback"],
  grant_types: ["authorization_code"],
  scopes: ["openid", "profile"],
  is_active: true,
  owner_user_id: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

function hit(id: number, name: string, role = "lecturer") {
  mockUsers.mockReturnValue({ data: { users: [{ id, name, student_id: `B${id}`, role }], total: 1, page: 1, page_size: 8 }, isLoading: false });
}

beforeEach(() => mockUsers.mockReset());

it("omits owner_user_id on create when none is picked, and sends the picked one", async () => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  render(<OAuthClientForm mode="create" onSubmit={onSubmit} />);
  fireEvent.change(screen.getByLabelText("应用名称"), { target: { value: "Portal" } });
  fireEvent.change(screen.getByPlaceholderText("https://app.example.com/callback"), { target: { value: "https://portal.test/cb" } });
  fireEvent.click(screen.getByRole("button", { name: "注册" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("owner_user_id");

  hit(7, "刘华强");
  fireEvent.change(screen.getByLabelText("所有者"), { target: { value: "刘" } });
  fireEvent.click(await screen.findByText("刘华强"));
  fireEvent.click(screen.getByRole("button", { name: "注册" }));
  await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ owner_user_id: 7 })));
});

it("sends owner_user_id on edit only when it changes, including null to unclaim", async () => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  render(<OAuthClientForm mode="edit" client={{ ...client, owner_user_id: 7 }} ownerNames={{ 7: "刘华强" }} onSubmit={onSubmit} />);
  expect(screen.getByText("刘华强").tagName).toBe("STRONG");
  fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({}));

  fireEvent.click(screen.getByRole("button", { name: "设为未认领" }));
  fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
  await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({ owner_user_id: null }));
});
