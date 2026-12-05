import type { AdminOAuthClient, OAuthClientRequest } from "@/lib/api/types";

const now = "2026-12-03T08:00:00Z";

/** Registrations the lecturer (mock user 3) holds besides the seeded Evento, so
 *  the owner panel has a public client, a capability-scoped one and an approved
 *  confidential client that has not claimed its secret yet. */
export const ownedMockClients: AdminOAuthClient[] = [
  {
    id: 3,
    client_id: "c1a0d3f9e8b74e2ab6d1f0c3",
    client_name: "People 门户",
    client_type: "first_party",
    redirect_uris: ["https://people.sast.fun/oauth/callback"],
    grant_types: ["authorization_code", "refresh_token"],
    scopes: ["openid", "profile", "email"],
    is_active: true,
    owner_user_id: 3,
    created_at: now,
    updated_at: now,
  },
  {
    id: 4,
    client_name: "签到小程序",
    client_id: "d2b9e4f7a6c14e3f9a8b0d5e",
    client_type: "third_party",
    redirect_uris: ["https://checkin.sast.fun/cb"],
    grant_types: ["authorization_code"],
    scopes: ["openid", "profile", "user:read"],
    is_active: false,
    owner_user_id: 3,
    created_at: now,
    updated_at: now,
  },
  {
    id: 5,
    client_name: "部门资料同步",
    client_id: "e3c8f5a2b9d04c2e8f7a1c6d",
    client_type: "third_party",
    redirect_uris: ["https://sync.sast.fun/cb"],
    grant_types: ["authorization_code", "refresh_token"],
    scopes: ["openid", "user:read", "user:write"],
    is_active: true,
    owner_user_id: 3,
    created_at: now,
    updated_at: now,
  },
];

/** Approved third_party clients created by an approval carry no secret until the
 *  applicant claims one; the claim handler moves ids out of this set. */
export const unclaimedClientIds = new Set<number>([4]);

const request = (over: Partial<OAuthClientRequest> & Pick<OAuthClientRequest, "id" | "client_name" | "client_type" | "scopes" | "status">): OAuthClientRequest => ({
  requester_user_id: 3,
  description: "",
  redirect_uris: ["https://app.example.com/callback"],
  grant_types: ["authorization_code"],
  reject_reason: "",
  client_id: null,
  secret_pending: false,
  reviewed_at: null,
  // Verdict-email delivery state: zero attempts and no timestamp until a review
  // queues one. The reviewed seeds below vary it so the queue shows each shape.
  notify_attempts: 0,
  notified_at: null,
  created_at: now,
  updated_at: now,
  ...over,
});

export const mockClientRequests: OAuthClientRequest[] = [
  request({
    id: 1,
    client_name: "活动报名页",
    description: "部门活动报名与签到，面向全社",
    client_type: "third_party",
    redirect_uris: ["https://events.sast.fun/callback"],
    scopes: ["openid", "profile", "user:read"],
    status: "pending",
  }),
  request({
    id: 2,
    client_name: "签到小程序",
    description: "例会签到",
    client_type: "third_party",
    redirect_uris: ["https://checkin.sast.fun/cb"],
    scopes: ["openid", "profile", "user:read"],
    status: "approved",
    client_id: "d2b9e4f7a6c14e3f9a8b0d5e",
    secret_pending: true,
    reviewed_at: now,
    notified_at: now,
  }),
  request({
    id: 3,
    client_name: "旧版门户",
    description: "",
    client_type: "first_party",
    scopes: ["openid"],
    status: "rejected",
    reject_reason: "回调地址请使用 https",
    reviewed_at: now,
    // Tried once, never confirmed: the shape the console offers a resend for.
    notify_attempts: 1,
  }),
  {
    ...request({
      id: 4,
      client_name: "纳新报名系统",
      description: "纳新期间的高并发报名表单",
      client_type: "third_party",
      redirect_uris: ["https://join.sast.fun/callback"],
      scopes: ["openid", "profile"],
      status: "pending",
    }),
    requester_user_id: 4,
  },
];
