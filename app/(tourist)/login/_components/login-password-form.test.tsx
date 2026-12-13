import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { passwordLogin } from "@/lib/api/auth";
import LoginPasswordForm from "./login-password-form";

jest.mock("@/lib/api/auth", () => ({ passwordLogin: jest.fn() }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn() }) }));

const authData = { data: { data: { access_token: "access", refresh_token: "refresh", expires_in: 3600, token_type: "Bearer", user: { id: 1, login_email: "alice@njupt.edu.cn", name: "Alice", role: "member", state: "on_sast", email_type: "njupt_email", created_at: "2026-01-01T00:00:00Z" } } } };

describe("LoginPasswordForm", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("logs in with email and password", async () => {
    (passwordLogin as jest.Mock).mockResolvedValue(authData);
    render(<LoginPasswordForm loginEmail="alice@njupt.edu.cn" onBack={jest.fn()} />);
    await userEvent.type(screen.getByLabelText("密码"), "Password123");
    await userEvent.click(screen.getByRole("button", { name: "登录 SAST Link" }));
    await waitFor(() => expect(passwordLogin).toHaveBeenCalledWith("alice@njupt.edu.cn", "Password123"));
  });

  it("shows the migration notice with a reset-password link that never carries the account in the URL", () => {
    render(<LoginPasswordForm loginEmail="alice@njupt.edu.cn" onBack={jest.fn()} />);
    expect(screen.getByText(/由于信息迁移/)).toBeInTheDocument();
    // The email must not appear in the query string (URLs leak into history,
    // Referer headers and server logs), so the link is a bare /reset.
    const resetLink = screen.getByRole("link", { name: "重置密码" });
    expect(resetLink.getAttribute("href")).toBe("/reset");
    expect(resetLink.getAttribute("href")).not.toContain("alice@");
  });

  it("hands the typed account to /reset via sessionStorage when reset is clicked", async () => {
    render(<LoginPasswordForm loginEmail="alice@njupt.edu.cn" onBack={jest.fn()} />);
    await userEvent.click(screen.getByRole("link", { name: "重置密码" }));
    // The email travels via storage, never a URL, so the reset form can
    // pre-fill it.
    expect(sessionStorage.getItem("sast:reset-account")).toBe("alice@njupt.edu.cn");
  });

  it("links to registration for an unknown identifier", async () => {
    (passwordLogin as jest.Mock).mockRejectedValueOnce({ response: { status: 401, data: { code: 40106, message: "unknown" } } });
    render(<LoginPasswordForm loginEmail="b23000001@njupt.edu.cn" onBack={jest.fn()} />);
    await userEvent.type(screen.getByLabelText("密码"), "WrongPass123");
    await userEvent.click(screen.getByRole("button", { name: "登录 SAST Link" }));
    expect(await screen.findByText("该邮箱尚未注册")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去注册" })).toHaveAttribute("href", "/register");
  });

  it("maps code 40105 to the password field", async () => {
    (passwordLogin as jest.Mock).mockRejectedValueOnce({
      response: { status: 401, data: { code: 40105, message: "密码错误" } },
    });
    render(<LoginPasswordForm loginEmail="alice@njupt.edu.cn" onBack={jest.fn()} />);
    await userEvent.type(screen.getByLabelText("密码"), "WrongPass123");
    await userEvent.click(screen.getByRole("button", { name: "登录 SAST Link" }));

    await waitFor(() => expect(screen.getByText("密码错误")).toBeInTheDocument());
    // A field-level error marks the input invalid; a root error must not.
    expect(screen.getByLabelText("密码")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows non-40105 failures at form level, not as a wrong password", async () => {
    (passwordLogin as jest.Mock).mockRejectedValueOnce({
      response: { status: 429, data: { code: 42900, message: "请求过于频繁" } },
    });
    render(<LoginPasswordForm loginEmail="alice@njupt.edu.cn" onBack={jest.fn()} />);
    await userEvent.type(screen.getByLabelText("密码"), "Password123");
    await userEvent.click(screen.getByRole("button", { name: "登录 SAST Link" }));

    await waitFor(() => expect(screen.getByText("请求过于频繁")).toBeInTheDocument());
    expect(screen.getAllByText("请求过于频繁")).toHaveLength(1);
    expect(screen.getByLabelText("密码")).toHaveAttribute("aria-invalid", "false");
  });
});
