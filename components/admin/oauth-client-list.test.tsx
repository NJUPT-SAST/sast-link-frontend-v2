import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { AdminOAuthClient, Scope } from "@/lib/api/types";
import { OAuthClientList } from "./oauth-client-list";

const thirdPartyClient: AdminOAuthClient = {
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

const internalClient: AdminOAuthClient = {
  id: 2,
  client_id: "sast-link-web",
  client_name: "SAST Link Web",
  client_type: "first_party",
  redirect_uris: ["https://link.sast.fun/oauth/callback"],
  grant_types: ["authorization_code", "refresh_token"],
  scopes: ["openid", "profile", "email"],
  is_active: true,
  owner_user_id: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

function noop() {}

function renderList(clients: AdminOAuthClient[], onDelete: (client: AdminOAuthClient) => void = noop) {
  return render(
    <OAuthClientList
      clients={clients}
      onEdit={noop}
      onToggleActive={noop}
      onDelete={onDelete}
    />,
  );
}

describe("OAuthClientList client_id", () => {
  it("shows the client_id under the name, not only the numeric row id", () => {
    renderList([thirdPartyClient]);
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("abc123")).toBeInTheDocument();
  });

  it("copies the row's own client_id to the clipboard", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    renderList([thirdPartyClient, internalClient]);
    fireEvent.click(screen.getByRole("button", { name: "复制 Evento 的 Client ID" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("abc123"));
  });
});

describe("OAuthClientList deletion", () => {
  it("renders an enabled delete button for a deletable client", () => {
    renderList([thirdPartyClient]);
    const deleteButton = screen.getByRole("button", { name: "删除" });
    expect(deleteButton).toBeEnabled();
  });

  it("disables delete for the built-in client", () => {
    renderList([internalClient]);
    expect(screen.getByRole("button", { name: "删除" })).toBeDisabled();
  });

  it("invokes onDelete with the target client", () => {
    const onDelete = jest.fn();
    renderList([thirdPartyClient], onDelete);
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    expect(onDelete).toHaveBeenCalledWith(thirdPartyClient);
  });
});

describe("OAuthClientList owners", () => {
  it("names the owner under the registration, or marks it unclaimed", () => {
    const owned = { ...thirdPartyClient, owner_user_id: 7 };
    render(
      <OAuthClientList
        clients={[owned, internalClient]}
        ownerNames={{ 7: "刘华强" }}
        onEdit={noop}
        onToggleActive={noop}
        onDelete={noop}
      />,
    );
    expect(screen.getAllByText(/所有者：刘华强/)).toHaveLength(1);
    expect(screen.getAllByText(/所有者：未认领/)).toHaveLength(1);
  });

  it("falls back to the user id when the name is unresolved and omits the line on the owner panel", () => {
    const owned = { ...thirdPartyClient, owner_user_id: 9 };
    render(
      <OAuthClientList clients={[owned]} ownerNames={{}} onEdit={noop} onToggleActive={noop} onDelete={noop} />,
    );
    expect(screen.getByText(/所有者：用户 #9/)).toBeInTheDocument();
    cleanup();
    renderList([owned]);
    expect(screen.queryByText(/所有者/)).not.toBeInTheDocument();
  });

});

it("locks the active toggle on an admin-scoped client when the owner surface asks", () => {
  const adminScoped: AdminOAuthClient = { ...thirdPartyClient, scopes: ["openid", "admin:read"] as Scope[] };
  const userScoped: AdminOAuthClient = { ...thirdPartyClient, scopes: ["openid", "user:read"] as Scope[] };
  render(
    <OAuthClientList
      clients={[adminScoped, userScoped, thirdPartyClient]}
      lockAdminScopeToggle
      onEdit={noop}
      onToggleActive={noop}
      onDelete={noop}
    />,
  );
  const toggles = screen.getAllByRole("button", { name: "停用" });
  expect(toggles[0]).toBeDisabled();
  expect(toggles[0]).toHaveAttribute("title", "含 admin:* 权限的客户端只能由管理员启停");
  // user:* is the owner's to maintain: the backend refuses nothing on it.
  expect(toggles[1]).not.toBeDisabled();
  expect(toggles[2]).not.toBeDisabled();
});
