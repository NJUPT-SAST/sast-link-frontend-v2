import { http, HttpResponse } from "msw";

import { API_BASE_URL } from "@/lib/config/public";
import type {
  AdminOAuthClient,
  OAuthClientRequest,
  OwnedOAuthClientUpdateRequest,
} from "@/lib/api/types";
import { adminMockOAuthClients } from "../data/admin";
import { mockClientRequests, ownedMockClients, unclaimedClientIds } from "../data/client-requests";
import { findUserByAccessToken } from "../data/users";
import { okEnvelope } from "./respond";
import { generateClientId, generateClientSecret } from "./random";

function ok<T>(data: T, status = 200) { return okEnvelope(data, status); }
function fail(status: number, code: number, message: string) {
  return HttpResponse.json({ code, message, data: null }, { status, headers: { "Access-Control-Allow-Origin": "*" } });
}
function me(request: Request) {
  const value = request.headers.get("Authorization");
  return value?.startsWith("Bearer ") ? findUserByAccessToken(value.slice(7)) : undefined;
}
/** The owner roles the backend enforces on both surfaces. */
function owner(user: ReturnType<typeof me>) {
  if (!user) return fail(401, 40100, "未登录");
  if (!["lecturer", "manager", "admin"].includes(user.profile.role)) return fail(403, 40300, "无权限");
  return null;
}
// Mirrors the backend's checkOwnerSurface: only an admin scope locks a client
// down to its name for its owner; user:* reach only the consenting user's record.
const hasAdminScope = (c: AdminOAuthClient) => c.scopes.some((s) => s.startsWith("admin:"));
const everyClient = () => [...adminMockOAuthClients, ...ownedMockClients];
const now = () => new Date().toISOString();
let nextClientPk = 100;

/** Dev switch for the empty owner state: `localStorage.setItem("mock:owner-empty", "1")`
 *  in the page console, then reload; remove the key to get the seeded clients
 *  back. Handlers run in the page, so the key is readable here. */
export const ownerEmpty = () => typeof localStorage !== "undefined" && localStorage.getItem("mock:owner-empty") === "1";

export const ownedClientHandlers = [
  http.get(`${API_BASE_URL}/user/oauth-clients`, ({ request }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    return ok({ clients: ownerEmpty() ? [] : everyClient().filter((c) => c.owner_user_id === user!.profile.id) });
  }),
  http.get(`${API_BASE_URL}/user/oauth-clients/:id`, ({ request, params }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    const client = everyClient().find((c) => c.id === Number(params.id) && c.owner_user_id === user!.profile.id);
    return client ? ok(client) : fail(404, 40402, "OAuth 客户端不存在");
  }),
  http.put(`${API_BASE_URL}/user/oauth-clients/:id`, async ({ request, params }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    const client = everyClient().find((c) => c.id === Number(params.id) && c.owner_user_id === user!.profile.id);
    if (!client) return fail(404, 40402, "OAuth 客户端不存在");
    const body = (await request.json()) as OwnedOAuthClientUpdateRequest & Record<string, unknown>;
    if (body.scopes !== undefined || body.owner_user_id !== undefined) return fail(400, 40000, "请求参数错误");
    const touchesBeyondName = body.redirect_uris !== undefined || body.is_active !== undefined || body.grant_types !== undefined;
    if (hasAdminScope(client) && touchesBeyondName) return fail(403, 40300, "持有 admin:* 的客户端只能由控制台维护，所有者仅可改名");
    if (body.is_active === true && client.client_type === "third_party" && unclaimedClientIds.has(client.id)) {
      return fail(403, 40300, "该客户端尚未生成密钥，激活前请先由申请人领取");
    }
    if (body.client_name !== undefined) client.client_name = body.client_name;
    if (body.redirect_uris !== undefined) client.redirect_uris = body.redirect_uris;
    if (body.grant_types !== undefined) client.grant_types = body.grant_types;
    if (body.is_active !== undefined) client.is_active = body.is_active;
    client.updated_at = now();
    return ok({ message: body.is_active === false ? "客户端信息更新成功，已撤销该客户端的全部 Token" : "客户端信息更新成功" });
  }),
  http.post(`${API_BASE_URL}/user/oauth-clients/:id/rotate-secret`, ({ request, params }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    const client = everyClient().find((c) => c.id === Number(params.id) && c.owner_user_id === user!.profile.id);
    if (!client) return fail(404, 40402, "OAuth 客户端不存在");
    if (client.client_type !== "third_party") return fail(400, 40000, "该客户端是公开客户端，没有 client_secret 可轮换");
    if (unclaimedClientIds.has(client.id)) return fail(400, 40000, "该客户端尚未生成密钥，请先由申请人领取");
    return ok({ id: client.id, client_secret: generateClientSecret() });
  }),
  http.delete(`${API_BASE_URL}/user/oauth-clients/:id`, ({ request, params }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    const index = ownedMockClients.findIndex((c) => c.id === Number(params.id) && c.owner_user_id === user!.profile.id);
    if (index < 0) return fail(404, 40402, "OAuth 客户端不存在");
    ownedMockClients.splice(index, 1);
    return ok({ message: "客户端已删除，已撤销该客户端的全部 Token" });
  }),
];

let nextRequestPk = 100;

export const clientRequestHandlers = [
  http.get(`${API_BASE_URL}/user/oauth-client-requests`, ({ request }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    return ok({ requests: mockClientRequests.filter((r) => r.requester_user_id === user!.profile.id) });
  }),
  http.get(`${API_BASE_URL}/user/oauth-client-requests/:id`, ({ request, params }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    const found = mockClientRequests.find((r) => r.id === Number(params.id) && r.requester_user_id === user!.profile.id);
    return found ? ok(found) : fail(404, 40404, "申请不存在");
  }),
  http.post(`${API_BASE_URL}/user/oauth-client-requests`, async ({ request }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    const body = (await request.json()) as Omit<OAuthClientRequest, "id" | "requester_user_id" | "status" | "reject_reason" | "client_id" | "secret_pending" | "reviewed_at" | "created_at" | "updated_at">;
    if (body.scopes.some((s) => s.startsWith("admin:"))) return fail(400, 40000, "admin scope 不能通过申请授予，请在控制台直接注册");
    const pending = mockClientRequests.filter((r) => r.requester_user_id === user!.profile.id && r.status === "pending").length;
    if (pending >= 5) return fail(422, 42200, "待处理的申请数量已达上限，请等待现有申请处理后再提交");
    const created: OAuthClientRequest = {
      ...body,
      id: nextRequestPk++,
      requester_user_id: user!.profile.id,
      status: "pending",
      reject_reason: "",
      client_id: null,
      secret_pending: false,
      reviewed_at: null,
      created_at: now(),
      updated_at: now(),
    };
    mockClientRequests.unshift(created);
    return ok(created, 201);
  }),
  http.post(`${API_BASE_URL}/user/oauth-client-requests/:id/claim`, ({ request, params }) => {
    const user = me(request);
    const refused = owner(user);
    if (refused) return refused;
    const found = mockClientRequests.find((r) => r.id === Number(params.id) && r.requester_user_id === user!.profile.id);
    if (!found) return fail(404, 40404, "申请不存在");
    if (found.status !== "approved" || !found.secret_pending) return fail(422, 42204, "该申请没有可领取的密钥");
    const client = ownedMockClients.find((c) => c.client_id === found.client_id);
    if (!client) return fail(422, 42204, "该申请批准的客户端已被删除，没有可领取的密钥");
    unclaimedClientIds.delete(client.id);
    client.is_active = true;
    found.secret_pending = false;
    found.updated_at = now();
    return ok({ client_id: client.client_id, client_secret: generateClientSecret() });
  }),
  http.get(`${API_BASE_URL}/admin/oauth-client-requests`, ({ request }) => {
    const user = me(request);
    if (!user) return fail(401, 40100, "未登录");
    if (user.profile.role !== "admin") return fail(403, 40300, "无权限");
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const notified = url.searchParams.get("notified");
    if (notified !== null && notified !== "true" && notified !== "false") return fail(400, 40000, "请求参数错误");
    const page = Number(url.searchParams.get("page") ?? 1);
    const pageSize = Number(url.searchParams.get("page_size") ?? 20);
    const rows = mockClientRequests.filter((r) => (!status || r.status === status) &&
      (notified === null || (r.notified_at !== null) === (notified === "true")));
    const start = (page - 1) * pageSize;
    return ok({ requests: rows.slice(start, start + pageSize), total: rows.length, page, page_size: pageSize });
  }),
  http.get(`${API_BASE_URL}/admin/oauth-client-requests/:id`, ({ request, params }) => {
    const user = me(request);
    if (!user) return fail(401, 40100, "未登录");
    if (user.profile.role !== "admin") return fail(403, 40300, "无权限");
    const found = mockClientRequests.find((r) => r.id === Number(params.id));
    return found ? ok(found) : fail(404, 40404, "申请不存在");
  }),
  http.post(`${API_BASE_URL}/admin/oauth-client-requests/:id/approve`, async ({ request, params }) => {
    const user = me(request);
    if (!user) return fail(401, 40100, "未登录");
    if (user.profile.role !== "admin") return fail(403, 40300, "无权限");
    const found = mockClientRequests.find((r) => r.id === Number(params.id));
    if (!found) return fail(404, 40404, "申请不存在");
    if (found.status !== "pending") return fail(422, 42204, "该申请已被处理");
    if (found.scopes.some((s) => s.startsWith("admin:"))) return fail(400, 40000, "admin scope 不能通过申请授予");
    const client: AdminOAuthClient = {
      id: nextClientPk++,
      client_id: generateClientId(),
      client_name: found.client_name,
      client_type: found.client_type,
      redirect_uris: found.redirect_uris,
      grant_types: found.grant_types,
      scopes: found.scopes,
      // A confidential client waits for the applicant's claim before it can be used.
      is_active: found.client_type !== "third_party",
      owner_user_id: found.requester_user_id,
      created_at: now(),
      updated_at: now(),
    };
    if (found.client_type === "third_party") unclaimedClientIds.add(client.id);
    ownedMockClients.push(client);
    found.status = "approved";
    found.client_id = client.client_id;
    found.secret_pending = found.client_type === "third_party";
    found.reviewed_at = now();
    found.updated_at = now();
    // The mock queue always has room; the real one reports a full queue as false.
    return ok({ ...found, notify_enqueued: true }, 201);
  }),
  http.post(`${API_BASE_URL}/admin/oauth-client-requests/:id/reject`, async ({ request, params }) => {
    const user = me(request);
    if (!user) return fail(401, 40100, "未登录");
    if (user.profile.role !== "admin") return fail(403, 40300, "无权限");
    const found = mockClientRequests.find((r) => r.id === Number(params.id));
    if (!found) return fail(404, 40404, "申请不存在");
    if (found.status !== "pending") return fail(422, 42204, "该申请已被处理");
    const body = (await request.json()) as { reject_reason?: string };
    if (!body.reject_reason?.trim()) return fail(400, 40000, "reject_reason 不能为空");
    found.status = "rejected";
    found.reject_reason = body.reject_reason.trim();
    found.reviewed_at = now();
    found.updated_at = now();
    return ok({ ...found, notify_enqueued: true });
  }),

  http.post(`${API_BASE_URL}/admin/oauth-client-requests/:id/resend-notification`, ({ request, params }) => {
    const user = me(request);
    if (!user) return fail(401, 40100, "未登录");
    if (user.profile.role !== "admin") return fail(403, 40300, "无权限");
    const found = mockClientRequests.find((r) => r.id === Number(params.id));
    if (!found) return fail(404, 40404, "申请不存在");
    if (found.status === "pending") return fail(422, 42200, "该申请尚未处理");
    // Stands in for the worker: the attempt is counted and, the mock relay
    // being always up, the delivery confirmed, so the card leaves the backlog.
    found.notify_attempts += 1;
    found.notified_at = new Date().toISOString();
    found.updated_at = now();
    return ok({ notify_enqueued: true });
  }),
];
