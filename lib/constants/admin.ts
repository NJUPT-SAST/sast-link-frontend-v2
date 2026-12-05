import type { ClientType, Department, GrantType, Scope, UserRole } from "@/lib/api/types";

export interface AdminNavItem {
  label: string;
  href: string;
  roles: UserRole[];
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  // Manager gets the overview too, but the backend answers /admin/stats with
  // the users aggregate only (clients/audit keys absent) — the overview page
  // renders conditionally on what the response carries.
  { label: "概览", href: "/admin", roles: ["admin", "manager"] },
  { label: "用户管理", href: "/admin/users", roles: ["admin", "manager", "lecturer"] },
  // The backend gates the whole surface (listing included) on the admin role.
  // The group index, not a kind: canAccessAdminPath matches a path against the
  // entry's href by prefix, so every kind under /admin/requests/ resolves to it.
  { label: "工单", href: "/admin/requests", roles: ["admin"] },
  // Admin sees the whole registry and manages owners; lecturer and manager see
  // the registrations they own through the owner surface. One page, two halves,
  // decided by role inside the page.
  { label: "OAuth 客户端", href: "/admin/oauth-clients", roles: ["admin", "manager", "lecturer"] },
  { label: "审计日志", href: "/admin/audit-logs", roles: ["admin"] },
];

/** A client's type names its credential model, not who owns it: `first_party`
 *  is a public client (no secret, the token endpoint authenticates it by PKCE
 *  alone, which is also why it may never hold `admin:*`), `third_party` a
 *  confidential one. A SAST team's server-side app is `third_party`; an
 *  outsider's SPA is `first_party`. */
export const CLIENT_TYPE_LABELS: Record<ClientType, string> = {
  first_party: "公开客户端",
  third_party: "机密客户端",
};

/** The integrator guide lives with the backend contract (endpoints, token
 *  shapes, scope semantics); the applicant's panel links to it rather than
 *  restating it. */
export const INTEGRATOR_GUIDE_URL =
  "https://github.com/NJUPT-SAST/sast-link-backend-v2/blob/main/docs/%E6%8E%A5%E5%85%A5%E6%8C%87%E5%8D%97.md";

export const GRANT_TYPE_LABELS: Record<GrantType, string> = {
  authorization_code: "授权码模式",
  refresh_token: "刷新令牌",
};

export const SCOPE_LABELS: Record<Scope, string> = {
  openid: "OpenID",
  profile: "资料",
  email: "邮箱",
  "admin:read": "管理·只读",
  "admin:write": "管理·写入",
  "user:read": "自助·只读",
  "user:write": "自助·写入",
};

/** The verdict-email delivery filter both ticket queues share. `false` is the
 *  backlog of reviewed tickets whose email has not landed — pending tickets
 *  included, which is why each queue pairs it with a hint. */
export const REQUEST_NOTIFIED_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "全部" },
  { value: "true", label: "已送达" },
  { value: "false", label: "未送达" },
];

/** Renders a scope as `raw · label` for admin surfaces (client list, form chips),
 *  so an administrator can always see the exact scope value behind the label. */
export function formatScope(scope: Scope): string {
  return `${scope} · ${SCOPE_LABELS[scope]}`;
}

/** Static mirror of `GET /departments` (backend PR #100). Kept for offline
 *  fallback and synchronous label rendering — a key missing here falls back
 *  to the raw value at every call site. */
export const DEPARTMENT_LABELS: Record<Department, string> = {
  software: "软件研发部",
  media: "多媒体部",
  electronics: "电子部",
  office: "办公室",
  liaison: "外联部",
  publicity: "科宣部",
  competition: "赛事部",
};

/**
 * 审计日志 action 值 → 中文标签。
 *
 * 键必须与后端写入 audit_logs.action 的字符串一致；列表展示用
 * `AUDIT_ACTION_LABELS[log.action] ?? log.action` 回退原始值，
 * 筛选下拉用 Object.entries(...) 生成选项，因此新增后端动作时必须同步补这里。
 * 已按 sast-link-backend-v2 各服务审计写入点（internal/service/... audit 调用）核对。
 */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  // 会话/账号
  login: "登录",
  logout: "登出",
  register: "注册",
  register_send_code: "发送注册验证码",
  register_verify_code: "校验注册验证码",
  bind_email_send_code: "发送绑定邮箱验证码",
  forgot_password_send_code: "发送找回密码验证码",
  reset_password: "重置密码",
  change_password: "修改密码",
  refresh: "会话续期",
  // 设备会话
  logout_device: "登出设备",
  evict_device: "吊销设备",
  // 资料与第三方身份
  update_profile: "更新资料",
  upload_avatar: "上传头像",
  oauth_bind: "绑定第三方账号",
  oauth_unbind: "解绑第三方账号",
  oauth_login: "第三方登录",
  oauth_login_exchange: "第三方登录码交换",
  // 徽标共享
  badge_enable: "开启徽标共享",
  badge_disable: "暂停徽标共享",
  // 通知偏好（管理员，/user/notification-settings；resource 为 user_notification_setting）
  update_notification_settings: "更新通知偏好",
  // 账号清除（retention worker，user_id / actor_client_id 均为 NULL）
  user_purge: "物理清除注销账号",
  // OAuth 授权流程
  oauth_authorize: "发起授权",
  oauth_token: "兑换令牌",
  oauth_revoke: "撤销令牌",
  oauth_grant_revoke: "撤销授权",
  // 管理操作（后端以具体动作写入，不使用聚合值）
  admin_oauth_client_create: "创建 OAuth 客户端",
  admin_oauth_client_update: "更新 OAuth 客户端",
  admin_oauth_client_rotate_secret: "轮换客户端密钥",
  admin_oauth_client_delete: "删除 OAuth 客户端",
  admin_user_create: "创建用户（管理）",
  admin_user_update: "更新用户（管理）",
  admin_user_delete: "删除用户（管理）",
  admin_user_restore: "恢复用户（管理）",
  // 所有者面（/user/oauth-clients，后端无 admin_ 前缀）
  oauth_client_update: "更新名下客户端",
  oauth_client_rotate_secret: "轮换名下客户端密钥",
  oauth_client_delete: "删除名下客户端",
  // 校友建号工单
  alumni_request_submit: "提交建号申请",
  alumni_request_approve: "通过建号申请",
  alumni_request_reject: "驳回建号申请",
  alumni_request_resend_notification: "重发建号通知",
  // OAuth 客户端申请工单
  oauth_client_request_resend_notification: "重发应用申请通知",
  oauth_client_request_submit: "提交应用申请",
  oauth_client_request_claim: "生成应用密钥",
  admin_oauth_client_request_approve: "通过应用申请",
  admin_oauth_client_request_reject: "驳回应用申请",
};

/**
 * 审计日志 resource 值 → 中文标签。键需与后端写入 audit_logs.resource 一致。
 */
export const AUDIT_RESOURCE_LABELS: Record<string, string> = {
  user: "用户",
  oauth_client: "OAuth 客户端",
  identity: "第三方身份",
  session: "会话",
  verification_code: "验证码",
  oauth: "OAuth",
  alumni_request: "建号申请",
  badge: "徽标",
  user_notification_setting: "通知偏好",
  oauth_client_request: "应用申请",
};

/** 建号申请状态 → 中文标签。键与后端 alumni_request_status_enum 一致。 */
export const ALUMNI_REQUEST_STATUS_LABELS: Record<string, string> = {
  pending: "待审核",
  approved: "已通过",
  rejected: "已驳回",
};

export function formatAdminDate(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Plain-language labels shared by admin forms, filters, lists and details. */
export const ADMIN_ROLE_LABELS: Record<string, string> = {
  freshman: "新生", member: "成员", lecturer: "讲师", manager: "部长", admin: "管理员",
};
export const ADMIN_STATE_LABELS: Record<string, string> = {
  njupter: "在校学生", on_sast: "SAST 成员", retired_sast: "已退休", is_deleted: "已注销",
};
