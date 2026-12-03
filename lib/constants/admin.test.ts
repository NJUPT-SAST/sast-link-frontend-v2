import { ADMIN_NAV_ITEMS, AUDIT_ACTION_LABELS, AUDIT_RESOURCE_LABELS } from "./admin";

// 从 sast-link-backend-v2 全部审计写入点（internal/service 下各服务 audit / buildAuditEntry /
// auditParams 调用）系统化核对得到的 action 全集。oauth_consent / oauth_grants_* 等
// checkLimit 限流 key 不是审计写入值，已排除。
const BACKEND_AUDIT_ACTIONS = [
  "login",
  "logout",
  "register",
  "register_send_code",
  "register_verify_code",
  "bind_email_send_code",
  "forgot_password_send_code",
  "reset_password",
  "change_password",
  "refresh",
  "logout_device",
  "evict_device",
  "update_profile",
  "upload_avatar",
  "oauth_bind",
  "oauth_unbind",
  "oauth_login",
  "oauth_login_exchange",
  "oauth_authorize",
  "oauth_token",
  "oauth_revoke",
  "oauth_grant_revoke",
  "admin_oauth_client_create",
  "admin_oauth_client_update",
  "admin_oauth_client_rotate_secret",
  "admin_oauth_client_delete",
  "admin_user_create",
  "admin_user_update",
  "admin_user_delete",
  "admin_user_restore",
  // 校友建号工单。alumni_request_submit 写入时
  // user_id 为 NULL（提交人未登录），approve 伴随一条 admin_user_create。
  "alumni_request_submit",
  "alumni_request_approve",
  "alumni_request_reject",
  // OAuth 客户端申请工单。申请人的两个动作无 admin_ 前缀（与其他 /user 动作一致），
  // approve 伴随一条 admin_oauth_client_create。
  "oauth_client_request_submit",
  "oauth_client_request_claim",
  "admin_oauth_client_request_approve",
  "admin_oauth_client_request_reject",
];

const BACKEND_AUDIT_RESOURCES = [
  "user",
  "oauth_client",
  "identity",
  "session",
  "verification_code",
  "oauth",
  "alumni_request",
  "oauth_client_request",
];

// 前端字典的键必须与后端审计写入值严格一一对应（缺失或多余都会失败）。
// Backend PR #98: the console splits three ways. The nav table is the single
// source the layout guard and the top-bar entry derive from, so pin the exact
// role matrix here.
describe("admin nav role matrix", () => {
  const rolesFor = (href: string) =>
    ADMIN_NAV_ITEMS.find((item) => item.href === href)!.roles;

  it("admits manager to the overview and user management only", () => {
    expect(rolesFor("/admin")).toEqual(["admin", "manager"]);
    expect(rolesFor("/admin/users")).toEqual(["admin", "manager", "lecturer"]);
  });

  it("keeps the technical surfaces admin-only, except the registry's owner half", () => {
    expect(rolesFor("/admin/requests")).toEqual(["admin"]);
    expect(rolesFor("/admin/audit-logs")).toEqual(["admin"]);
    // The registry page is also the owner surface for every role that may hold a client.
    expect(rolesFor("/admin/oauth-clients")).toEqual(["admin", "manager", "lecturer"]);
  });
});

describe("audit log enum coverage", () => {
  it("action keys exactly match the backend audit actions", () => {
    expect(Object.keys(AUDIT_ACTION_LABELS).sort()).toEqual(
      [...BACKEND_AUDIT_ACTIONS].sort(),
    );
  });

  it("resource keys exactly match the backend audit resources", () => {
    expect(Object.keys(AUDIT_RESOURCE_LABELS).sort()).toEqual(
      [...BACKEND_AUDIT_RESOURCES].sort(),
    );
  });
});