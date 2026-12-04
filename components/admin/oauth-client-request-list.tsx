"use client";

import type { OAuthClientRequest } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import {
  CLIENT_TYPE_LABELS,
  GRANT_TYPE_LABELS,
  formatAdminDate,
  formatScope,
} from "@/lib/constants/admin";
import { RequestStatusBadge } from "@/components/admin/request-status-badge";
import { Button } from "@/components/ui/button";

interface OAuthClientRequestListProps {
  requests: OAuthClientRequest[];
  /** Applicant names by user id, resolved in one batch read by the page. */
  requesterNames: Record<number, string>;
  busy?: boolean;
  onReview: (request: OAuthClientRequest) => void;
  onResend?: (request: OAuthClientRequest) => void;
  resendingId?: number | null;
}

const STATUS_LABELS: Record<OAuthClientRequest["status"], string> = {
  pending: "待审批",
  approved: "已批准",
  rejected: "已驳回",
};

/** A pending request carrying a user scope is a capability grant in waiting, so
 *  the card says so the way a recover ticket announces its risk: destructive
 *  border and pill. The palette has no amber; red is the one attention colour. */
function isCapabilityPending(request: OAuthClientRequest): boolean {
  return request.status === "pending" && request.scopes.some((s) => s.startsWith("user:"));
}

/** A reviewed request whose verdict email never landed. The applicant only
 *  learns the outcome through that email or by revisiting the panel, so a
 *  missing one leaves them waiting on something that already happened.
 *  `notify_attempts > 0` with no `notified_at` is a delivery that was tried
 *  and failed; zero attempts means it never left the queue. Both need a human,
 *  so both surface. Unlike alumni tickets there is no silent variant: the
 *  applicant asked in-app and the rejection reason is the answer they are
 *  waiting for. */
function isNotifyPending(request: OAuthClientRequest): boolean {
  return request.status !== "pending" && request.notified_at === null;
}

/** One request per card, in the same language as the alumni queue: what the
 *  reviewer is about to register sits on the card, not behind the dialog, so an
 *  obviously wrong callback is visible while scanning. */
export function OAuthClientRequestList({ requests, requesterNames, busy = false, onReview, onResend, resendingId = null }: OAuthClientRequestListProps) {
  if (requests.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center border-t border-hairline text-sm text-tertiary">
        没有符合条件的申请
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3 border-t border-hairline pt-3">
      {requests.map((request) => (
        <li
          key={request.id}
          className={cn(
            "flex flex-col gap-3 border bg-card p-4",
            isCapabilityPending(request) ? "border-destructive/50" : "border-hairline",
          )}
        >
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="type-headline">{request.client_name}</span>
            <RequestStatusBadge status={request.status} label={STATUS_LABELS[request.status]} />
            {isCapabilityPending(request) && (
              <span className="rounded-sm border border-destructive/50 px-1.5 py-0.5 text-xs text-destructive">
                含 user:* 权限
              </span>
            )}
            <span className="ml-auto type-tech text-xs text-tertiary">
              #{request.id} · {formatAdminDate(request.created_at)}
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            <div className="flex gap-2">
              <dt className="shrink-0 text-tertiary">申请人</dt>
              <dd className="min-w-0">
                {requesterNames[request.requester_user_id] ?? `用户 #${request.requester_user_id}`}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="shrink-0 text-tertiary">类型</dt>
              <dd>{CLIENT_TYPE_LABELS[request.client_type]}</dd>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <dt className="shrink-0 text-tertiary">回调地址</dt>
              <dd className="min-w-0 break-all">{request.redirect_uris.join("、")}</dd>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <dt className="shrink-0 text-tertiary">授权类型</dt>
              <dd>{request.grant_types.map((g) => GRANT_TYPE_LABELS[g]).join("、")}</dd>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <dt className="shrink-0 text-tertiary">权限范围</dt>
              <dd className="min-w-0 break-all">{request.scopes.map(formatScope).join("、")}</dd>
            </div>
            {request.description && (
              <div className="flex gap-2 sm:col-span-2">
                <dt className="shrink-0 text-tertiary">用途</dt>
                <dd className="min-w-0">{request.description}</dd>
              </div>
            )}
          </dl>

          {request.status === "rejected" && request.reject_reason && (
            <p className="text-sm text-muted-foreground">
              <span className="text-tertiary">驳回原因：</span>
              {request.reject_reason}
            </p>
          )}
          {request.status === "approved" && (
            <p className="text-sm text-muted-foreground">
              <span className="text-tertiary">已注册：</span>
              {request.client_id ? (
                <>
                  <code className="font-mono">{request.client_id}</code>
                  {request.secret_pending && " · 待生成密钥"}
                </>
              ) : (
                "客户端已删除"
              )}
            </p>
          )}
          {isNotifyPending(request) && (
            <p className="text-sm text-muted-foreground">
              <span className="text-tertiary">通知状态：</span>
              {request.notify_attempts > 0
                ? `已尝试 ${request.notify_attempts} 次，均未确认送达`
                : "尚未发送"}
              。申请人可能不知道审批结果，请重发或手动联系。
            </p>
          )}

          {(request.status === "pending" || (onResend && isNotifyPending(request))) && (
            <div className="flex flex-wrap justify-end gap-2">
              {onResend && isNotifyPending(request) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy || resendingId === request.id}
                  onClick={() => onResend(request)}
                >
                  {resendingId === request.id ? "重发中…" : "重发通知"}
                </Button>
              )}
              {request.status === "pending" && (
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onReview(request)}>
                  审核
                </Button>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
