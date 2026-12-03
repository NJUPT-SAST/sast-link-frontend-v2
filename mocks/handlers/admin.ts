import { http, HttpResponse } from "msw";

import { API_BASE_URL } from "@/lib/config/public";
import type {
  AdminAuditLog,
  AdminAuditLogListParams,
  AdminCreateOAuthClientRequest,
  AdminOAuthClient,
  AdminUpdateOAuthClientRequest,
  AdminUpdateUserRequest,
  AdminUserListParams,
  Department,
  UserProfileData,
  UserRole,
  UserState,
} from "@/lib/api/types";
import { adminMockAuditLogs, adminMockOAuthClients } from "../data/admin";
import { findUserByAccessToken, identity, mockUsers } from "../data/users";
import { failEnvelope, okEnvelope } from "./respond";

function ok<T>(data: T, status = 200) {
  return okEnvelope(data, status);
}

function fail(status: number, code: number, message: string) {
  return failEnvelope(status, code, message);
}

interface AuthResult {
  user?: ReturnType<typeof findUserByAccessToken>;
  response?: ReturnType<typeof fail>;
}

/** Console role gates, mirroring backend PR #98's three-tier split:
 *  - "admin" — technical surfaces (OAuth clients, audit log): admin only.
 *  - "write" — member management (user writes, overview stats): admin +
 *    manager. A manager stays bounded in the handlers below: it cannot write
 *    an admin's account nor grant the admin role (403, mirroring the
 *    service-layer boundary).
 *  - "read" — the user directory: admin + manager + lecturer. */
type AdminGate = "admin" | "write" | "read";

function authenticatedAdmin(request: Request, gate: AdminGate = "admin"): AuthResult {
  const value = request.headers.get("Authorization");
  const user = value?.startsWith("Bearer ") ? findUserByAccessToken(value.slice(7)) : undefined;
  if (!user) return { response: fail(401, 40100, "未登录") };
  const role = user.profile.role;
  const allowed =
    gate === "admin"
      ? role === "admin"
      : gate === "write"
        ? role === "admin" || role === "manager"
        : role === "admin" || role === "manager" || role === "lecturer";
  if (!allowed) return { response: fail(403, 40300, "无权限") };
  return { user };
}

/** The manager boundary: a manager may not write an admin's account
 *  (target) nor set the admin role (next). Null when the caller may pass. */
function managerBoundary(
  auth: AuthResult,
  targetRole: string | undefined,
  nextRole?: string | undefined,
): ReturnType<typeof fail> | null {
  if (auth.user?.profile.role !== "manager") return null;
  if (targetRole === "admin" || nextRole === "admin") {
    return fail(403, 40300, "无权限");
  }
  return null;
}

function paginate<T>(items: T[], page: number, pageSize: number) {
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page,
    page_size: pageSize,
  };
}

function parseSearchParams(request: Request): Record<string, string> {
  const url = new URL(request.url);
  return Object.fromEntries(url.searchParams.entries());
}

// Mirrors the backend's web.ParsePaging so the mock cannot silently accept a
// request the real API rejects: absent → endpoint default, present-but-invalid
// or ≤0 → 400, page_size above validate.MaxPageSize → 400 (refuse, not clamp —
// clamping here once let the audit export's page_size=500 work only in mocks).
// Defaults differ per endpoint (20 users / 50 audit), so callers pass theirs.
const MAX_PAGE_SIZE = 100;
const MAX_PAGE_NUMBER = 2 ** 30;

function parsePaging(
  params: Record<string, string>,
  defaultPageSize: number,
): { page: number; pageSize: number; response?: ReturnType<typeof fail> } {
  // undefined = absent (fall back to the default), null = present but
  // unparsable or ≤0 — the backend's parseOptionalPositiveInt rejects both
  // with 400, so an explicit page_size=0 must not masquerade as "absent".
  const readPagingInt = (raw: string | undefined): number | null | undefined => {
    const trimmed = raw?.trim();
    if (trimmed === undefined || trimmed === "") return undefined;
    if (!/^\d+$/.test(trimmed)) return null;
    const value = Number(trimmed);
    return value > 0 ? value : null;
  };

  const page = readPagingInt(params.page);
  const pageSize = readPagingInt(params.page_size);
  if (
    page === null ||
    pageSize === null ||
    (page !== undefined && page > MAX_PAGE_NUMBER) ||
    (pageSize !== undefined && pageSize > MAX_PAGE_SIZE)
  ) {
    return { page: 0, pageSize: 0, response: fail(400, 40000, "请求参数错误") };
  }
  return { page: page ?? 1, pageSize: pageSize ?? defaultPageSize };
}

function normalizeString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

const CLIENT_ID_ALPHABET = "0123456789abcdef";
const CLIENT_SECRET_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// Mock credentials are display data, but Math.random is a CodeQL finding. Draw
// from crypto.getRandomValues so the generated shapes match what the real token
// endpoint produces without relying on an insecure source.
function randomMockValue(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function generateClientId(): string {
  return randomMockValue(32, CLIENT_ID_ALPHABET);
}

function generateClientSecret(): string {
  return randomMockValue(32, CLIENT_SECRET_ALPHABET);
}

/**
 * Mirrors GET /admin/stats: aggregate counts over the mock users, plus the
 * incomplete-profile buckets the overview folds into a "未补全" donut slice (role
 * excludes lecturer/admin; state is njupter-only), matching the backend's
 * UserStats shape (internal/repository/admin_user.go).
 *
 * Soft deletion is a state bit here too, so total / by_role / by_department /
 * no_department and both incomplete buckets count live accounts only, while
 * by_state deliberately keeps every state (is_deleted included) so the console
 * can still show how many accounts were deleted.
 */
function buildUserStats() {
  const all = mockUsers.map((item) => item.profile);

  const byRole: Partial<Record<UserRole, number>> = {};
  const byState: Partial<Record<UserState, number>> = {};
  const byDepartment: Partial<Record<Department, number>> = {};
  const incompleteByRole: Partial<Record<UserRole, number>> = {};
  const incompleteByState: Partial<Record<UserState, number>> = {};
  let total = 0;
  let noDepartment = 0;

  for (const user of all) {
    // by_state spans every state, deleted accounts included.
    byState[user.state] = (byState[user.state] ?? 0) + 1;
    if (user.state === "is_deleted") continue;

    total += 1;
    byRole[user.role] = (byRole[user.role] ?? 0) + 1;

    const department = user.profile?.department;
    if (department) {
      byDepartment[department] = (byDepartment[department] ?? 0) + 1;
    } else {
      noDepartment += 1;
    }

    if (!user.profile_needs_completion) continue;
    if (user.role !== "lecturer" && user.role !== "admin") {
      incompleteByRole[user.role] = (incompleteByRole[user.role] ?? 0) + 1;
    }
    if (user.state === "njupter") {
      incompleteByState[user.state] = (incompleteByState[user.state] ?? 0) + 1;
    }
  }

  return {
    total,
    by_role: byRole,
    by_state: byState,
    by_department: byDepartment,
    no_department: noDepartment,
    incomplete_by_role: incompleteByRole,
    incomplete_by_state: incompleteByState,
  };
}

function filterUsers(params: AdminUserListParams): UserProfileData[] {
  let result = mockUsers.map((item) => item.profile);

  if (params.role) {
    result = result.filter((user) => user.role === params.role);
  }
  if (params.state) {
    result = result.filter((user) => user.state === params.state);
  }
  if (params.department) {
    result = result.filter((user) => user.profile?.department === params.department);
  }
  if (params.student_id) {
    const id = params.student_id.trim();
    result = result.filter((user) => user.student_id === id);
  }
  if (params.keyword) {
    const keyword = params.keyword.trim().toLowerCase();
    result = result.filter(
      (user) =>
        user.name.toLowerCase().includes(keyword) ||
        user.student_id.toLowerCase().includes(keyword) ||
        user.login_email.toLowerCase().includes(keyword),
    );
  }
  if (params.needs_completion !== undefined) {
    result = result.filter(
      (user) => user.profile_needs_completion === params.needs_completion,
    );
  }

  return result;
}

function filterAuditLogs(params: AdminAuditLogListParams): AdminAuditLog[] {
  let result = [...adminMockAuditLogs];

  if (params.user_id !== undefined) {
    result = result.filter((log) => log.user_id === params.user_id);
  }
  if (params.action) {
    result = result.filter((log) => log.action === params.action);
  }
  if (params.resource) {
    result = result.filter((log) => log.resource === params.resource);
  }
  if (params.success !== undefined) {
    result = result.filter((log) => log.success === params.success);
  }
  if (params.start_time) {
    const start = new Date(params.start_time).getTime();
    result = result.filter((log) => new Date(log.created_at).getTime() >= start);
  }
  if (params.end_time) {
    const end = new Date(params.end_time).getTime();
    result = result.filter((log) => new Date(log.created_at).getTime() <= end);
  }

  return result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export const adminHandlers = [
  http.get(`${API_BASE_URL}/admin/stats`, ({ request }) => {
    const auth = authenticatedAdmin(request, "write");
    if (auth.response) return auth.response;

    // Manager viewers get the users aggregate only: clients and audit are
    // technical surfaces whose keys are absent from the response entirely
    // (never null), matching the backend's "not disclosed rather than empty"
    // posture.
    if (auth.user?.profile.role !== "admin") {
      return ok({ users: buildUserStats() });
    }

    const recent = [...adminMockAuditLogs]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);

    return ok({
      users: buildUserStats(),
      clients: {
        total: adminMockOAuthClients.length,
        active: adminMockOAuthClients.filter((c) => c.is_active).length,
      },
      audit: { recent },
    });
  }),

  http.get(`${API_BASE_URL}/admin/users`, ({ request }) => {
    const auth = authenticatedAdmin(request, "read");
    if (auth.response) return auth.response;

    const params = parseSearchParams(request);
    const paging = parsePaging(params, 20);
    if (paging.response) return paging.response;
    const { page, pageSize } = paging;
    const filters: AdminUserListParams = {
      page,
      page_size: pageSize,
      role: normalizeString(params.role) as AdminUserListParams["role"],
      state: normalizeString(params.state) as AdminUserListParams["state"],
      department: normalizeString(params.department) as AdminUserListParams["department"],
      student_id: normalizeString(params.student_id),
      keyword: normalizeString(params.keyword),
      needs_completion:
        params.needs_completion === "true"
          ? true
          : params.needs_completion === "false"
            ? false
            : undefined,
    };

    const users = filterUsers(filters);
    const { items, total } = paginate(users, page, pageSize);
    // The wire shape is the backend's adminUserDTO: department rides at the top
    // level and the profile/identity halves are absent (usermapping.go).
    return ok({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- identities is dropped from the wire on purpose
      users: items.map(({ profile, identities, ...rest }) => ({
        ...rest,
        department: profile?.department ?? null,
      })),
      total,
      page,
      page_size: pageSize,
    });
  }),

  http.get(`${API_BASE_URL}/admin/users/:id`, ({ request, params }) => {
    const auth = authenticatedAdmin(request, "read");
    if (auth.response) return auth.response;

    const id = Number(params.id);
    const user = mockUsers.find((item) => item.profile.id === id);
    if (!user) return fail(404, 40401, "用户不存在");
    return ok(user.profile);
  }),

  http.put(`${API_BASE_URL}/admin/users/:id`, async ({ request, params }) => {
    const auth = authenticatedAdmin(request, "write");
    if (auth.response) return auth.response;

    const id = Number(params.id);
    const target = mockUsers.find((item) => item.profile.id === id);
    if (!target) return fail(404, 40401, "用户不存在");

    const body = (await request.json()) as AdminUpdateUserRequest;
    // Mirrors the backend's order: the request itself is validated before the
    // target row is consulted — closing via PUT is refused outright, then a
    // closed account is refused any edit until restored (both 42200).
    if (body.state === "is_deleted") {
      return fail(422, 42200, "注销用户请使用 DELETE /admin/users/:id");
    }
    if (target.profile.state === "is_deleted") {
      return fail(422, 42200, "用户已注销，请先恢复后再编辑");
    }
    // PR #104: the student-id occupancy guard folds case and whitespace
    // (lower(btrim())), excluding the target's own row — re-submitting or
    // case-normalizing its own ID is not a collision.
    if (typeof body.student_id === "string" && body.student_id.trim() !== "") {
      const folded = body.student_id.trim().toLowerCase();
      const taken = mockUsers.some(
        (item) =>
          item.profile.id !== id &&
          item.profile.student_id.trim().toLowerCase() === folded,
      );
      if (taken) return fail(409, 40902, "学号已被占用");
    }
    const blocked = managerBoundary(auth, target.profile.role, body.role);
    if (blocked) return blocked;
    // PR #104: identity assertions are admin-only, refused on field PRESENCE —
    // an unchanged login_email counts just like a rewrite.
    if (auth.user?.profile.role === "manager") {
      if (body.personal_email !== undefined) {
        return fail(403, 40300, "仅管理员可绑定 personal_email");
      }
      if (body.login_email !== undefined) {
        return fail(403, 40300, "仅管理员可修改 login_email");
      }
    }
    const allowedFields: (keyof AdminUpdateUserRequest)[] = [
      "name",
      "phone_number",
      "qq_number",
      "college",
      "major",
      "student_id",
      "login_email",
      "role",
      "state",
      "email_type",
      "personal_email",
    ];

    let hasUpdate = false;
    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        if (field === "login_email" && typeof body.login_email === "string") {
          target.profile.login_email = body.login_email;
          target.profile.email_type = body.login_email.endsWith("@sast.fun") ? "sast_email" : "njupt_email";
        } else if (field === "personal_email") {
          // Admin-vouched other_mail bind, no verification — mirrors the real
          // endpoint's single-transaction semantics. An empty string means no
          // bind requested, so it is withheld entirely.
          if (body.personal_email) {
            const already = target.profile.identities.some(
              (item) =>
                item.provider === "other_mail" &&
                item.provider_id === body.personal_email,
            );
            if (!already) {
              const maxId = Math.max(0, ...target.profile.identities.map((item) => item.id));
              target.profile.identities.push(
                identity(maxId + 1, "other_mail", body.personal_email),
              );
            }
            hasUpdate = true;
          }
        } else {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (target.profile as any)[field] = body[field];
        }
        hasUpdate = true;
      }
    }

    // Backend PR #100: department lives on the (upserted) profile row — set on
    // a key, clear-to-NULL on "", matching PUT /user/profile semantics.
    if (body.department !== undefined) {
      if (!target.profile.profile) {
        target.profile.profile = { department: body.department || null };
      } else {
        target.profile.profile.department = body.department || null;
      }
      hasUpdate = true;
    }

    if (!hasUpdate) return fail(400, 40000, "没有任何待更新字段");
    target.profile.updated_at = new Date().toISOString();
    return ok({ message: "用户信息更新成功", user: target.profile });
  }),

  http.delete(`${API_BASE_URL}/admin/users/:id`, ({ request, params }) => {
    const auth = authenticatedAdmin(request, "write");
    if (auth.response) return auth.response;

    const id = Number(params.id);
    const target = mockUsers.find((item) => item.profile.id === id);
    if (!target) return fail(404, 40401, "用户不存在");

    const blocked = managerBoundary(auth, target.profile.role);
    if (blocked) return blocked;

    target.profile.state = "is_deleted";
    target.profile.updated_at = new Date().toISOString();
    return ok({ message: "用户已注销" });
  }),

  http.put(`${API_BASE_URL}/admin/users/:id/restore`, ({ request, params }) => {
    const auth = authenticatedAdmin(request, "write");
    if (auth.response) return auth.response;

    const id = Number(params.id);
    const target = mockUsers.find((item) => item.profile.id === id);
    if (!target) return fail(404, 40401, "用户不存在");

    const blocked = managerBoundary(auth, target.profile.role);
    if (blocked) return blocked;

    target.profile.state = "njupter";
    target.profile.updated_at = new Date().toISOString();
    return ok({ message: "用户已恢复", user: target.profile });
  }),

  http.get(`${API_BASE_URL}/admin/oauth-clients`, ({ request }) => {
    const auth = authenticatedAdmin(request);
    if (auth.response) return auth.response;
    return ok({ clients: adminMockOAuthClients });
  }),

  http.post(`${API_BASE_URL}/admin/oauth-clients`, async ({ request }) => {
    const auth = authenticatedAdmin(request);
    if (auth.response) return auth.response;

    const body = (await request.json()) as AdminCreateOAuthClientRequest;
    const now = new Date().toISOString();
    const newClient: AdminOAuthClient = {
      id: Math.max(0, ...adminMockOAuthClients.map((c) => c.id)) + 1,
      client_id: generateClientId(),
      client_name: body.client_name,
      client_type: body.client_type,
      redirect_uris: body.redirect_uris,
      grant_types: body.grant_types,
      scopes: body.scopes,
      is_active: true,
      owner_user_id: body.owner_user_id ?? null,
      created_at: now,
      updated_at: now,
    };

    adminMockOAuthClients.push(newClient);
    // The backend answers with a flat DTO (client fields + client_secret for a
    // confidential client), not wrapped in a `client` key; mirror that so the
    // secret dialog and list refresh behave like production.
    const secret = body.client_type === "third_party" ? generateClientSecret() : undefined;
    return ok({ ...newClient, client_secret: secret }, 201);
  }),

  http.put(`${API_BASE_URL}/admin/oauth-clients/:id`, async ({ request, params }) => {
    const auth = authenticatedAdmin(request);
    if (auth.response) return auth.response;

    const id = Number(params.id);
    const client = adminMockOAuthClients.find((item) => item.id === id);
    if (!client) return fail(404, 40402, "OAuth 客户端不存在");

    const body = (await request.json()) as AdminUpdateOAuthClientRequest;
    const rawBody = body as Record<string, unknown>;
    if (
      rawBody.client_id !== undefined ||
      rawBody.client_type !== undefined ||
      rawBody.id !== undefined
    ) {
      return fail(400, 40000, "请求包含不可修改字段");
    }

    const isInternalClient = client.client_id === "sast-link-web";
    if (isInternalClient && body.redirect_uris !== undefined) {
      return fail(403, 40300, "不能修改内置客户端的回调地址");
    }
    if (isInternalClient && body.is_active === false) {
      return fail(403, 40300, "不能停用内置客户端");
    }

    let hasUpdate = false;
    let isDeactivation = false;
    if (body.client_name !== undefined) {
      client.client_name = body.client_name;
      hasUpdate = true;
    }
    // Mirrors the backend: null decodes as an absent field, so it never changes
    // the owner.
    if (body.owner_user_id != null) {
      client.owner_user_id = body.owner_user_id;
      hasUpdate = true;
    }
    if (body.redirect_uris !== undefined) {
      client.redirect_uris = body.redirect_uris;
      hasUpdate = true;
    }
    if (body.is_active !== undefined && body.is_active !== client.is_active) {
      client.is_active = body.is_active;
      hasUpdate = true;
      isDeactivation = !body.is_active;
    }
    if (body.grant_types !== undefined) {
      client.grant_types = body.grant_types;
      hasUpdate = true;
    }
    if (body.scopes !== undefined) {
      client.scopes = body.scopes;
      hasUpdate = true;
    }

    if (!hasUpdate) return fail(400, 40000, "没有任何待更新字段");
    client.updated_at = new Date().toISOString();

    const message = isDeactivation
      ? "客户端信息更新成功，已撤销该客户端的全部 Token"
      : "客户端信息更新成功";
    return ok({ message });
  }),

  http.post(`${API_BASE_URL}/admin/oauth-clients/:id/rotate-secret`, ({ request, params }) => {
    const auth = authenticatedAdmin(request);
    if (auth.response) return auth.response;

    const id = Number(params.id);
    const client = adminMockOAuthClients.find((item) => item.id === id);
    if (!client) return fail(404, 40402, "OAuth 客户端不存在");
    if (client.client_type === "first_party") {
      return fail(400, 40000, "该客户端是公开客户端，没有 client_secret 可轮换");
    }
    return ok({ id, client_secret: generateClientSecret() });
  }),

  http.get(`${API_BASE_URL}/admin/audit-logs`, ({ request }) => {
    const auth = authenticatedAdmin(request);
    if (auth.response) return auth.response;

    const params = parseSearchParams(request);
    // The audit list defaults to 50/page server-side (defaultAuditPageSize).
    const paging = parsePaging(params, 50);
    if (paging.response) return paging.response;
    const { page, pageSize } = paging;
    const filters: AdminAuditLogListParams = {
      page,
      page_size: pageSize,
      user_id: params.user_id ? Number(params.user_id) : undefined,
      action: normalizeString(params.action),
      resource: normalizeString(params.resource),
      success: params.success === "true" ? true : params.success === "false" ? false : undefined,
      start_time: normalizeString(params.start_time),
      end_time: normalizeString(params.end_time),
    };

    const logs = filterAuditLogs(filters);
    const { items, total } = paginate(logs, page, pageSize);
    return ok({ logs: items, total, page, page_size: pageSize });
  }),
];
