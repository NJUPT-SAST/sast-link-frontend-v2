import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { AdminOAuthClient } from "@/lib/api/types";
import { OAuthClientForm } from "./oauth-client-form";

const client: AdminOAuthClient = {
  id: 1,
  client_id: "abc123",
  client_name: "Evento",
  client_type: "third_party",
  redirect_uris: ["https://evento.example.com/callback"],
  grant_types: ["authorization_code"],
  scopes: ["openid", "profile"],
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("OAuthClientForm edit-mode partial updates", () => {
  // The backend rejects a request that mixes redirect_uris rewrites with
  // capability scopes, so only genuinely changed fields may be sent.
  it("submits only the changed field when the name changes", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(<OAuthClientForm mode="edit" client={client} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText("应用名称"), {
      target: { value: "Evento 2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ client_name: "Evento 2" });
  });

  it("submits only redirect_uris when only that field changes", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(<OAuthClientForm mode="edit" client={client} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByPlaceholderText("https://app.example.com/callback"), {
      target: { value: "https://evento.example.com/new-callback" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      redirect_uris: ["https://evento.example.com/new-callback"],
    });
  });

  it("submits nothing when the form is untouched", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(<OAuthClientForm mode="edit" client={client} onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({});
  });
});

describe("OAuthClientForm client_id", () => {
  it("keeps the application name as the first field, with client_id below it", () => {
    render(<OAuthClientForm mode="edit" client={client} onSubmit={jest.fn()} />);
    const [first, second] = screen.getAllByRole("textbox");
    expect(first).toHaveAccessibleName("应用名称");
    expect(second).toHaveAccessibleName("Client ID");
  });

  it("shows client_id as a read-only field in edit mode", () => {
    render(<OAuthClientForm mode="edit" client={client} onSubmit={jest.fn()} />);
    const field = screen.getByLabelText("Client ID");
    expect(field).toHaveValue("abc123");
    expect(field).toHaveAttribute("readonly");
  });

  it("does not render a client_id field before the client exists", () => {
    render(<OAuthClientForm mode="create" onSubmit={jest.fn()} />);
    expect(screen.queryByLabelText("Client ID")).not.toBeInTheDocument();
  });
});

describe("OAuthClientForm client_type", () => {
  it("shows the registered type as a read-only value in edit mode, not a select", () => {
    render(<OAuthClientForm mode="edit" client={client} onSubmit={jest.fn()} />);
    const field = screen.getByLabelText("客户端类型");
    expect(field).toHaveValue("第三方应用（third_party）");
    expect(field).toHaveAttribute("readonly");
    expect(screen.queryByRole("combobox", { name: "客户端类型" })).not.toBeInTheDocument();
  });

  it("keeps the type selectable on registration", () => {
    render(<OAuthClientForm mode="create" onSubmit={jest.fn()} />);
    expect(screen.getByRole("combobox", { name: "客户端类型" })).toBeEnabled();
  });
});
