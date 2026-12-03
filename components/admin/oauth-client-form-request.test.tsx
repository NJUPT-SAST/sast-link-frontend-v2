import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { OAuthClientForm } from "./oauth-client-form";

it("request mode sends the description and no owner, and never offers the admin scopes", async () => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  render(<OAuthClientForm mode="request" onSubmit={onSubmit} />);
  expect(screen.queryByLabelText("所有者（讲师及以上）")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("应用名称"), { target: { value: "活动页" } });
  fireEvent.change(screen.getByPlaceholderText("用途说明，审批时可见"), { target: { value: "  部门活动报名 " } });
  fireEvent.change(screen.getByPlaceholderText("https://app.example.com/callback"), { target: { value: "https://events.test/cb" } });
  fireEvent.click(screen.getByRole("button", { name: "选择权限范围" }));
  expect(screen.queryByText(/管理权限 — 仅 third_party/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  fireEvent.click(screen.getByRole("button", { name: "提交申请" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit).toHaveBeenCalledWith({
    client_name: "活动页",
    description: "部门活动报名",
    client_type: "third_party",
    redirect_uris: ["https://events.test/cb"],
    grant_types: ["authorization_code"],
    scopes: ["openid"],
  });
});

it("console create never carries a description", async () => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  render(<OAuthClientForm mode="create" onSubmit={onSubmit} />);
  expect(screen.queryByPlaceholderText(/这个接入用来做什么/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("应用名称"), { target: { value: "Portal" } });
  fireEvent.change(screen.getByPlaceholderText("https://app.example.com/callback"), { target: { value: "https://portal.test/cb" } });
  fireEvent.click(screen.getByRole("button", { name: "注册" }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("description");
  expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("owner_user_id");
});
