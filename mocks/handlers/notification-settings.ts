import { http, HttpResponse } from "msw";

import { API_BASE_URL } from "@/lib/config/public";
import { findUserByAccessToken, type MockUser } from "../data/users";
import { failEnvelope } from "./respond";

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, message: "ok", data });
}

function authenticated(request: Request) {
  const value = request.headers.get("Authorization");
  return value?.startsWith("Bearer ") ? findUserByAccessToken(value.slice(7)) : undefined;
}

// The preference per account. Row existence is the switch on the backend, so
// turning the notice off removes the entry — there is no "off but remembered"
// state to drift.
const preferences = new Map<number, string>();

function eligibleEmails(user: MockUser) {
  return [
    user.profile.login_email,
    ...user.profile.identities.filter((i) => i.provider === "other_mail").map((i) => i.provider_id),
  ];
}

function status(user: MockUser) {
  const email = preferences.get(user.id);
  return { ticket_created: email !== undefined, email: email ?? "", eligible_emails: eligibleEmails(user) };
}

export const notificationSettingsHandlers = [
  http.get(`${API_BASE_URL}/user/notification-settings`, ({ request }) => {
    const user = authenticated(request);
    if (!user) return failEnvelope(401, 40100, "未认证");
    if (user.profile.role !== "admin") return failEnvelope(403, 40300, "无权限");
    return ok(status(user));
  }),

  http.put(`${API_BASE_URL}/user/notification-settings`, async ({ request }) => {
    const user = authenticated(request);
    if (!user) return failEnvelope(401, 40100, "未认证");
    if (user.profile.role !== "admin") return failEnvelope(403, 40300, "无权限");
    const body = (await request.json().catch(() => null)) as { ticket_created?: unknown; email?: unknown } | null;
    if (!body || typeof body.ticket_created !== "boolean") return failEnvelope(400, 40000, "请求参数错误");
    if (!body.ticket_created) {
      preferences.delete(user.id);
      return ok(status(user));
    }
    const wanted = String(body.email ?? "").trim().toLowerCase();
    const email = eligibleEmails(user).find((candidate) => candidate.toLowerCase() === wanted);
    if (!email) return failEnvelope(400, 40000, "接收邮箱必须是本账号的登录邮箱或已绑定的邮箱");
    preferences.set(user.id, email);
    return ok(status(user));
  }),
];
