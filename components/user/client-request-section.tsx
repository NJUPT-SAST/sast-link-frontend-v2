"use client";

import { useState } from "react";

import type { OAuthClientRequest, OAuthClientRequestSubmit } from "@/lib/api/types";
import { toApiError } from "@/lib/api/errors";
import { message } from "@/lib/message";
import { useMyClientRequests } from "@/hooks/use-client-requests";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OAuthClientForm } from "@/components/admin/oauth-client-form";
import { OAuthClientSecretDialog } from "@/components/admin/oauth-client-secret-dialog";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { AccountLoadError } from "@/components/user/account-load-error";
import { DotLoading } from "@/components/ui/dot-loading";

const STATUS_LABELS: Record<OAuthClientRequest["status"], string> = {
  pending: "待审批",
  approved: "已批准",
  rejected: "已驳回",
};

const STATUS_CLASS: Record<OAuthClientRequest["status"], string> = {
  pending: "bg-warning/10 text-warning",
  approved: "bg-success/10 text-success",
  rejected: "bg-destructive/10 text-destructive",
};

/** The applicant's half of the registration-request flow: file a request,
 *  follow its verdict, and claim the confidential client's secret once. The
 *  plaintext comes back exactly once, so the claim goes through a confirm step
 *  and lands in the same one-time dialog the console uses for a rotation. */
export function ClientRequestSection() {
  const { requests, isLoading, error, refresh, busy, submit, claim } = useMyClientRequests();
  const [formOpen, setFormOpen] = useState(false);
  const [claimConfirm, setClaimConfirm] = useState<OAuthClientRequest | null>(null);
  const [secret, setSecret] = useState<{ clientId: string; name: string; value: string } | null>(null);

  const handleClaimConfirm = async () => {
    const target = claimConfirm;
    setClaimConfirm(null);
    if (!target) return;
    try {
      const claimed = await claim(target.id);
      setSecret({ clientId: claimed.client_id, name: target.client_name, value: claimed.client_secret });
    } catch (caught) {
      message.error(toApiError(caught).message);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="type-title3">应用申请</h2>
          <p className="mt-1 text-sm text-muted-foreground">申请新的 OAuth 客户端，管理员审批后生效。</p>
        </div>
        <Button onClick={() => setFormOpen(true)} disabled={busy}>
          申请新客户端
        </Button>
      </div>

      {isLoading ? (
        <div className="flex h-32 items-center justify-center">
          <DotLoading />
        </div>
      ) : error ? (
        <AccountLoadError title="申请列表加载失败" error={error} onRetry={async () => refresh()} />
      ) : requests.length === 0 ? (
        <p className="text-sm text-tertiary">还没有提交过申请。</p>
      ) : (
        <ul className="divide-y divide-hairline border-t border-hairline" aria-label="我的应用申请">
          {requests.map((request) => (
            <li key={request.id} className="flex flex-col gap-2 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("rounded px-2 py-0.5 text-xs", STATUS_CLASS[request.status])}>
                  {STATUS_LABELS[request.status]}
                </span>
                <span className="font-medium">{request.client_name}</span>
                <span className="text-xs text-tertiary">
                  #{request.id} · {request.client_type === "third_party" ? "机密客户端" : "公开客户端"} ·{" "}
                  {request.scopes.join(" ")}
                </span>
              </div>
              {request.description && (
                <p className="text-xs text-tertiary">用途：{request.description}</p>
              )}
              <p className="break-all text-xs text-tertiary">回调：{request.redirect_uris.join("、")}</p>
              {request.status === "rejected" && request.reject_reason && (
                <p className="text-xs text-destructive">驳回原因：{request.reject_reason}</p>
              )}
              {request.client_id && (
                <div className="flex items-center gap-1 text-xs text-tertiary">
                  <code className="font-mono">{request.client_id}</code>
                  <CopyButton value={request.client_id} label={`复制 ${request.client_name} 的 Client ID`} />
                </div>
              )}
              {request.secret_pending && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-warning">待生成密钥</span>
                  <Button size="sm" variant="outline" onClick={() => setClaimConfirm(request)} disabled={busy}>
                    生成密钥
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={formOpen} onOpenChange={(open) => !open && !busy && setFormOpen(false)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[560px]" showCloseButton={!busy}>
          <DialogHeader>
            <DialogTitle className="type-title3">申请新客户端</DialogTitle>
          </DialogHeader>
          <OAuthClientForm
            mode="request"
            loading={busy}
            onSubmit={async (data) => {
              try {
                await submit(data as OAuthClientRequestSubmit);
                message.success("已提交申请");
                setFormOpen(false);
              } catch (caught) {
                // The dialog stays open; the backend's reason (pending cap,
                // throttle, a refused scope) is what the applicant needs to read.
                message.error(toApiError(caught).message);
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={claimConfirm !== null}
        onOpenChange={(open) => !open && setClaimConfirm(null)}
        title="生成密钥"
        description={
          claimConfirm
            ? `为「${claimConfirm.client_name}」生成 client_secret 并启用该客户端。密钥只显示一次。`
            : ""
        }
        confirmLabel="生成"
        loading={busy}
        onConfirm={handleClaimConfirm}
      />
      <OAuthClientSecretDialog
        open={secret !== null}
        onOpenChange={(open) => !open && setSecret(null)}
        clientId={secret?.clientId ?? ""}
        clientName={secret?.name ?? ""}
        clientSecret={secret?.value ?? ""}
        mode="claim"
      />
    </div>
  );
}
