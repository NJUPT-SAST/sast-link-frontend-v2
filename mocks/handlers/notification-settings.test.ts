import { API_BASE_URL } from "@/lib/config/public";

import { notificationSettingsState } from "./notification-settings";

/**
 * Contract tests for the notification-settings mock handlers: same envelopes,
 * status codes and gates as the real backend (PR #131), so the mock-mode
 * settings page behaves like production. The component tests mock the hook and
 * the page test mocks the component, so this is the only place the handler's
 * own rules — the admin gate, the eligible-mailbox check, the row-existence
 * switch — are exercised.
 */
const admin = { Authorization: "Bearer access-2-0" };
const member = { Authorization: "Bearer access-1-0" };
const url = `${API_BASE_URL}/user/notification-settings`;

async function put(body: unknown, headers: Record<string, string> = admin) {
  return fetch(url, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("mock notification-settings contract", () => {
  afterEach(() => {
    notificationSettingsState.clear();
  });

  it("answers an opted-out administrator with the login email as the first eligible mailbox", async () => {
    const response = await fetch(url, { headers: admin });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.code).toBe(0);
    expect(body.data.ticket_created).toBe(false);
    expect(body.data.email).toBe("");
    expect(body.data.eligible_emails[0]).toBe("admin@njupt.edu.cn");
  });

  it("gates both verbs behind the admin role", async () => {
    for (const init of [{ headers: member }, { method: "PUT", headers: { ...member, "Content-Type": "application/json" }, body: "{}" }]) {
      const response = await fetch(url, init as RequestInit);
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toMatchObject({ code: 40300, message: "无权限" });
    }
    expect((await fetch(url)).status).toBe(401);
  });

  it("turns the notice on at an eligible mailbox, matching case-insensitively, and off again", async () => {
    const on = await put({ ticket_created: true, email: "  ADMIN@njupt.edu.cn " });
    expect(on.status).toBe(200);
    // Stored in the listed form, as the backend does.
    await expect(on.json()).resolves.toMatchObject({ data: { ticket_created: true, email: "admin@njupt.edu.cn" } });

    const off = await put({ ticket_created: false, email: "ignored@x" });
    expect(off.status).toBe(200);
    await expect(off.json()).resolves.toMatchObject({ data: { ticket_created: false, email: "" } });
    expect(notificationSettingsState.size).toBe(0);
  });

  it("refuses a mailbox the account has not proved it reads, and a body without the switch", async () => {
    const foreign = await put({ ticket_created: true, email: "someone-else@x" });
    expect(foreign.status).toBe(400);
    await expect(foreign.json()).resolves.toMatchObject({ code: 40000, message: "接收邮箱必须是本账号的登录邮箱或已绑定的邮箱" });
    expect(notificationSettingsState.size).toBe(0);

    const missing = await put({ email: "admin@njupt.edu.cn" });
    expect(missing.status).toBe(400);
    await expect(missing.json()).resolves.toMatchObject({ code: 40000 });
  });
});
