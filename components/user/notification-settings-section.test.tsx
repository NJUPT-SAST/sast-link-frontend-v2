import { fireEvent, render, screen, waitFor } from "@testing-library/react";

let mockSettings: unknown = undefined;
let mockIsLoading = false;
let mockError: Error | undefined;
const mockMutate = jest.fn();
jest.mock("@/hooks/use-notification-settings", () => ({
  useNotificationSettings: () => ({ settings: mockSettings, isLoading: mockIsLoading, error: mockError, isValidating: false, mutate: () => mockMutate() }),
}));

const mockUpdate = jest.fn();
jest.mock("@/lib/api/notification-settings", () => ({
  updateNotificationSettings: (...args: unknown[]) => mockUpdate(...args),
}));

jest.mock("@/lib/message", () => ({
  message: { success: jest.fn(), error: jest.fn() },
}));

import { message } from "@/lib/message";
import { NotificationSettingsSection } from "./notification-settings-section";

const off = { ticket_created: false, email: "", eligible_emails: ["admin@njupt.edu.cn", "ops@qq.com"] };
const on = { ticket_created: true, email: "ops@qq.com", eligible_emails: ["admin@njupt.edu.cn", "ops@qq.com"] };

beforeEach(() => {
  mockSettings = off;
  mockIsLoading = false;
  mockError = undefined;
  mockUpdate.mockReset();
  mockMutate.mockReset();
  mockMutate.mockResolvedValue(undefined);
  (message.success as jest.Mock).mockClear();
  (message.error as jest.Mock).mockClear();
});

it("renders the switch off with the mailbox list and nothing to save", () => {
  render(<NotificationSettingsSection />);
  expect(screen.getByRole("switch", { name: "新工单邮件通知" })).not.toBeChecked();
  const select = screen.getByRole("combobox", { name: "接收邮箱" });
  expect(select).toBeDisabled();
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["admin@njupt.edu.cn", "ops@qq.com"]);
  expect(screen.getByRole("button", { name: "保存" })).toBeDisabled();
});

it("turning the notice on saves the chosen mailbox, and off saves without one", async () => {
  render(<NotificationSettingsSection />);
  fireEvent.click(screen.getByRole("switch", { name: "新工单邮件通知" }));
  fireEvent.change(screen.getByRole("combobox", { name: "接收邮箱" }), { target: { value: "ops@qq.com" } });
  mockUpdate.mockResolvedValueOnce({ data: { data: on } });
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ ticket_created: true, email: "ops@qq.com" }));
  await waitFor(() => expect(mockMutate).toHaveBeenCalled());
  expect(message.success).toHaveBeenCalledWith("新工单将通知到 ops@qq.com");
});

it("saving with the notice off sends no mailbox", async () => {
  mockSettings = on;
  render(<NotificationSettingsSection />);
  fireEvent.click(screen.getByRole("switch", { name: "新工单邮件通知" }));
  mockUpdate.mockResolvedValueOnce({ data: { data: off } });
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ ticket_created: false }));
});

it("surfaces the backend's refusal verbatim and keeps the draft", async () => {
  render(<NotificationSettingsSection />);
  fireEvent.click(screen.getByRole("switch", { name: "新工单邮件通知" }));
  mockUpdate.mockRejectedValueOnce(new Error("接收邮箱必须是本账号的登录邮箱或已绑定的邮箱"));
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(message.error).toHaveBeenCalledWith("接收邮箱必须是本账号的登录邮箱或已绑定的邮箱"));
  expect(screen.getByRole("switch", { name: "新工单邮件通知" })).toBeChecked();
  expect(screen.getByRole("button", { name: "保存" })).toBeEnabled();
});

it("offers nothing to turn on when the account has no mailbox to receive at", () => {
  mockSettings = { ticket_created: false, email: "", eligible_emails: [] };
  render(<NotificationSettingsSection />);
  expect(screen.getByRole("switch", { name: "新工单邮件通知" })).toBeDisabled();
  expect(screen.getByRole("combobox", { name: "接收邮箱" })).toBeDisabled();
  expect(screen.getByRole("option")).toHaveTextContent("无可用的已验证邮箱");
});

it("keeps the controls locked while a save is in flight", async () => {
  mockSettings = on;
  let release: (value: unknown) => void = () => {};
  mockUpdate.mockReturnValueOnce(new Promise((resolve) => { release = resolve; }));
  render(<NotificationSettingsSection />);
  fireEvent.click(screen.getByRole("switch", { name: "新工单邮件通知" }));
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
  expect(screen.getByRole("switch", { name: "新工单邮件通知" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "保存" })).toHaveAttribute("aria-busy", "true");
  release({ data: { data: off } });
  await waitFor(() => expect(screen.getByRole("button", { name: "保存" })).toBeDisabled());
  expect(screen.getByRole("switch", { name: "新工单邮件通知" })).toBeEnabled();
});

it("shows the load failure with a retry", () => {
  mockSettings = undefined;
  mockError = new Error("boom");
  render(<NotificationSettingsSection />);
  expect(screen.getByText("通知设置加载失败")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /重试/ }));
  expect(mockMutate).toHaveBeenCalled();
});
