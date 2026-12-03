"use client";

import type { OAuthClientRequest } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface OAuthClientRequestListProps {
  requests: OAuthClientRequest[];
  /** Applicant names by user id, resolved in one batch read by the page. */
  requesterNames: Record<number, string>;
  busy?: boolean;
  onReview: (request: OAuthClientRequest) => void;
}

const STATUS_LABELS: Record<OAuthClientRequest["status"], string> = {
  pending: "待审批",
  approved: "已批准",
  rejected: "已驳回",
};

/** A request carrying a user scope is a capability grant in waiting, so it is
 *  marked for the reviewer's eye. */
function hasUserScope(request: OAuthClientRequest): boolean {
  return request.scopes.some((s) => s.startsWith("user:"));
}

/** One row per registration request: who asked, for what, in which state. The
 *  registration fields the reviewer is about to create sit on the row, not
 *  behind the dialog, so an obviously wrong callback is visible at a glance. */
export function OAuthClientRequestList({ requests, requesterNames, busy = false, onReview }: OAuthClientRequestListProps) {
  if (requests.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center border-t border-hairline text-sm text-tertiary">
        没有符合条件的申请
      </div>
    );
  }
  return (
    <ul className="border-t border-hairline" aria-label="应用申请">
      {requests.map((request) => (
        <li key={request.id} className="border-b border-hairline py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded px-2 py-0.5 text-xs",
                request.status === "pending" && "bg-warning/10 text-warning",
                request.status === "approved" && "bg-success/10 text-success",
                request.status === "rejected" && "bg-destructive/10 text-destructive",
              )}
            >
              {STATUS_LABELS[request.status]}
            </span>
            <span className="font-medium">{request.client_name}</span>
            <span className="text-xs text-tertiary">
              #{request.id} · {request.client_type === "third_party" ? "机密客户端" : "公开客户端"}
            </span>
            {hasUserScope(request) && request.status === "pending" && (
              <span className="rounded border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs text-warning">
                含 user:* 权限
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-tertiary">
            申请人：{requesterNames[request.requester_user_id] ?? `用户 #${request.requester_user_id}`}
            {request.description ? ` · 用途：${request.description}` : ""}
          </div>
          <div className="mt-1 break-all text-xs text-tertiary">
            回调：{request.redirect_uris.join("、")} · Scope：{request.scopes.join(" ")}
          </div>
          {request.status === "rejected" && request.reject_reason && (
            <div className="mt-1 text-xs text-destructive">驳回原因：{request.reject_reason}</div>
          )}
          {request.status === "approved" && (
            <div className="mt-1 text-xs text-tertiary">
              {request.client_id ? (
                <>
                  已注册：<code className="font-mono">{request.client_id}</code>
                  {request.secret_pending && " · 待生成密钥"}
                </>
              ) : (
                "客户端已删除"
              )}
            </div>
          )}
          {request.status === "pending" && (
            <div className="mt-2 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => onReview(request)} disabled={busy}>
                审核
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
